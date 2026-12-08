// Lists files from the primary drive, a linked drive, or all connected drives.

import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import type { drive_v3 } from 'googleapis';
import { auth } from '@/lib/auth';
import { db } from '@/lib/firebase';
import { decrypt } from '@/lib/encryption';
import { createDriveClient, createDriveClientFromRefreshToken, listFilesPage } from '@/lib/google-drive';
import type { DriveFile } from '@/types';

const PAGE_SIZE = 200;

interface CursorRecord {
  [accountEmail: string]: string;
}

interface DriveSource {
  email: string;
  drive: drive_v3.Drive;
}

function decodeCursor(value: string | null): CursorRecord {
  if (!value) return {};

  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, string] =>
        typeof entry[0] === 'string' && typeof entry[1] === 'string'
      )
    );
  } catch {
    throw new Error('Invalid pagination cursor');
  }
}

function encodeCursor(cursor: CursorRecord): string | undefined {
  return Object.keys(cursor).length > 0
    ? Buffer.from(JSON.stringify(cursor)).toString('base64url')
    : undefined;
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    const primaryEmail = session?.user?.email;
    if (!primaryEmail) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const sessionTokens = await getToken({
      req: request,
      secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
      secureCookie: request.nextUrl.protocol === 'https:',
    }) as {
      accessToken?: string;
      refreshToken?: string;
    } | null;
    if (!sessionTokens?.accessToken && !sessionTokens?.refreshToken) {
      return NextResponse.json(
        { error: 'Your Google session expired. Sign in again to continue.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const folderId = searchParams.get('folderId') || undefined;
    const linkedAccountId = searchParams.get('linkedAccountId') || undefined;
    const combine = searchParams.get('combine') === 'true';
    const recent = searchParams.get('recent') === 'true';
    const search = searchParams.get('search')?.trim() || undefined;

    let cursor: CursorRecord;
    try {
      cursor = decodeCursor(searchParams.get('cursor'));
    } catch {
      return NextResponse.json({ error: 'Invalid pagination cursor' }, { status: 400 });
    }

    const primaryDrive = sessionTokens.refreshToken
      ? createDriveClientFromRefreshToken(sessionTokens.refreshToken)
      : createDriveClient(sessionTokens.accessToken!);

    const sources: DriveSource[] = [];
    const partialErrors: string[] = [];

    if (linkedAccountId) {
      const linkedRef = db.collection('users').doc(primaryEmail)
        .collection('linkedAccounts').doc(linkedAccountId);
      const linkedSnap = await linkedRef.get();
      if (!linkedSnap.exists) {
        return NextResponse.json({ error: 'Linked account not found' }, { status: 404 });
      }

      const linkedData = linkedSnap.data();
      if (!linkedData?.encryptedRefreshToken || !linkedData.email) {
        return NextResponse.json({ error: 'Linked account needs to be reconnected' }, { status: 401 });
      }

      try {
        sources.push({
          email: String(linkedData.email),
          drive: createDriveClientFromRefreshToken(decrypt(String(linkedData.encryptedRefreshToken))),
        });
      } catch {
        return NextResponse.json({ error: 'Linked account needs to be reconnected' }, { status: 401 });
      }
    } else {
      sources.push({ email: primaryEmail, drive: primaryDrive });

      if (combine) {
        const linkedSnap = await db.collection('users').doc(primaryEmail)
          .collection('linkedAccounts').get();

        for (const doc of linkedSnap.docs) {
          const linkedData = doc.data();
          if (!linkedData.encryptedRefreshToken || !linkedData.email) {
            partialErrors.push(String(linkedData.email || doc.id));
            continue;
          }

          try {
            sources.push({
              email: String(linkedData.email),
              drive: createDriveClientFromRefreshToken(decrypt(String(linkedData.encryptedRefreshToken))),
            });
          } catch {
            partialErrors.push(String(linkedData.email));
          }
        }
      }
    }

    const pages = await Promise.all(sources.map(async (source) => {
      try {
        const page = await listFilesPage(source.drive, folderId, {
          pageSize: PAGE_SIZE,
          pageToken: cursor[source.email],
          recent,
          search,
        });
        const files: DriveFile[] = page.files.map((file) => ({
          ...file,
          accountEmail: source.email,
        }));
        return { source, page, files };
      } catch (error) {
        console.error(`[API] Failed to fetch files for ${source.email}:`, error);
        partialErrors.push(source.email);
        return { source, page: null, files: [] as DriveFile[] };
      }
    }));

    const successfulPages = pages.filter((entry) => entry.page !== null);
    if (successfulPages.length === 0) {
      return NextResponse.json(
        { error: 'Could not load files from the selected drive. Refresh or reconnect the account.' },
        { status: 502 }
      );
    }

    const nextCursor: CursorRecord = {};
    for (const { source, page } of successfulPages) {
      if (page?.nextPageToken) nextCursor[source.email] = page.nextPageToken;
    }

    const uniqueFiles = new Map<string, DriveFile>();
    for (const entry of pages) {
      for (const file of entry.files) {
        const existing = uniqueFiles.get(file.id);
        const existingOwnedBySource = existing?.ownerEmail?.toLowerCase() === existing?.accountEmail?.toLowerCase();
        const fileOwnedBySource = file.ownerEmail?.toLowerCase() === file.accountEmail?.toLowerCase();
        if (!existing || (!existing.ownerEmail && file.ownerEmail) || (!existingOwnedBySource && fileOwnedBySource)) {
          uniqueFiles.set(file.id, file);
        }
      }
    }

    const files = Array.from(uniqueFiles.values());
    if (recent) {
      files.sort((a, b) => {
        const left = a.modifiedTime ? Date.parse(a.modifiedTime) : 0;
        const right = b.modifiedTime ? Date.parse(b.modifiedTime) : 0;
        return right - left;
      });
    }

    return NextResponse.json({
      files,
      nextCursor: encodeCursor(nextCursor),
      partialErrors: Array.from(new Set(partialErrors)),
    });
  } catch (error) {
    console.error('[API] Failed to list files:', error);
    return NextResponse.json(
      { error: 'Failed to list files from Google Drive' },
      { status: 500 }
    );
  }
}
