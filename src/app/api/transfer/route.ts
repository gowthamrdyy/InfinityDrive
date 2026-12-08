// Moves selected files between accounts owned by the signed-in user.

import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import type { drive_v3 } from 'googleapis';
import type { DocumentReference } from 'firebase-admin/firestore';
import { auth } from '@/lib/auth';
import { db } from '@/lib/firebase';
import { decrypt } from '@/lib/encryption';
import { createDriveClient, createDriveClientFromRefreshToken } from '@/lib/google-drive';
import { executeTransfer } from '@/lib/transfer-engine';
import type { TransferRequest, TransferResponse, TransferResult } from '@/types';

interface SessionTokens {
  accessToken?: string;
  refreshToken?: string;
}

function primaryDriveFor(session: unknown): drive_v3.Drive {
  const tokens = session as SessionTokens;
  if (tokens.refreshToken) return createDriveClientFromRefreshToken(tokens.refreshToken);
  if (tokens.accessToken) return createDriveClient(tokens.accessToken);
  throw new Error('Primary account session expired. Sign in again to continue.');
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    const primaryEmail = session?.user?.email;
    if (!primaryEmail) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json() as Partial<TransferRequest>;
    const fileIds = Array.from(new Set(
      Array.isArray(body.fileIds)
        ? body.fileIds.filter((fileId): fileId is string => typeof fileId === 'string' && fileId.length > 0)
        : []
    ));
    const sourceAccounts = body.sourceAccounts;
    const destinationAccountId = body.destinationAccountId;

    if (fileIds.length === 0 || !sourceAccounts || !destinationAccountId) {
      return NextResponse.json(
        { error: 'Select files and choose a destination account.' },
        { status: 400 }
      );
    }

    const tokens = await getToken({
      req: request,
      secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
      secureCookie: request.nextUrl.protocol === 'https:',
    }) as SessionTokens | null;
    if (!tokens?.accessToken && !tokens?.refreshToken) {
      return NextResponse.json(
        { error: 'Your Google session expired. Sign in again to continue.' },
        { status: 401 }
      );
    }
    const primaryDrive = primaryDriveFor(tokens);
    const userRef = db.collection('users').doc(primaryEmail);
    const linkedAccountsRef = userRef.collection('linkedAccounts');
    const accountCache = new Map<string, { drive: drive_v3.Drive; email: string; status: string }>();

    accountCache.set(primaryEmail, {
      drive: primaryDrive,
      email: primaryEmail,
      status: 'ACTIVE',
    });

    const getAccount = async (email: string) => {
      const cached = accountCache.get(email);
      if (cached) return cached;

      const linkedSnap = await linkedAccountsRef.doc(email).get();
      if (!linkedSnap.exists) throw new Error('A selected file belongs to an account that is no longer connected.');
      const linked = linkedSnap.data();
      if (!linked?.encryptedRefreshToken || linked.status === 'EXPIRED') {
        throw new Error(`${email} needs to be reconnected before it can transfer files.`);
      }

      const account = {
        drive: createDriveClientFromRefreshToken(decrypt(String(linked.encryptedRefreshToken))),
        email: String(linked.email || email),
        status: String(linked.status || 'ACTIVE'),
      };
      accountCache.set(email, account);
      return account;
    };

    const destination = await getAccount(destinationAccountId);
    const groups = new Map<string, string[]>();
    for (const fileId of fileIds) {
      const sourceEmail = sourceAccounts[fileId];
      if (typeof sourceEmail !== 'string' || !sourceEmail) {
        return NextResponse.json(
          { error: 'One or more selected files have no connected source account. Refresh the file list and try again.' },
          { status: 400 }
        );
      }
      if (sourceEmail === destinationAccountId) {
        return NextResponse.json(
          { error: 'Choose a destination different from every selected file’s current account.' },
          { status: 400 }
        );
      }
      const group = groups.get(sourceEmail) || [];
      group.push(fileId);
      groups.set(sourceEmail, group);
    }

    const sources = await Promise.all(Array.from(groups.keys()).map(async (email) => ({
      email,
      account: await getAccount(email),
    })));

    const transferLogsRef = userRef.collection('transferLogs');
    const logRefs = new Map<string, DocumentReference>();
    for (const fileId of fileIds) {
      const logRef = transferLogsRef.doc();
      await logRef.set({
        sourceAccounts: sourceAccounts[fileId],
        destinationAccountId,
        fileName: fileId,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      });
      logRefs.set(fileId, logRef);
    }

    console.log(`[Transfer] Starting transfer of ${fileIds.length} file(s) to ${destination.email}`);
    const results: TransferResult[] = [];
    for (const { email, account } of sources) {
      const sourceResults = await executeTransfer({
        sourceDrive: account.drive,
        destinationDrive: destination.drive,
        destinationEmail: destination.email,
        fileIds: groups.get(email) || [],
      });
      results.push(...sourceResults);
    }

    for (const fileId of fileIds) {
      const logRef = logRefs.get(fileId);
      const result = results.find((entry) => entry.fileId === fileId);
      if (!logRef || !result) continue;
      await logRef.update({
        fileName: result.fileName,
        status: result.status,
        error: result.error || null,
        completedAt: new Date().toISOString(),
      });
    }

    const selectedResults = fileIds.map((fileId) => results.find((result) => result.fileId === fileId));
    const completedSelections = selectedResults.filter((result) => result?.status === 'SUCCESS').length;
    const failedSelections = selectedResults.filter((result) => result?.status === 'FAILED').length;
    const response: TransferResponse = {
      success: failedSelections === 0 && completedSelections === fileIds.length,
      results,
      totalTransferred: completedSelections,
      totalFailed: failedSelections + selectedResults.filter((result) => !result).length,
    };

    console.log(`[Transfer] Complete: ${response.totalTransferred} succeeded, ${response.totalFailed} failed`);
    return NextResponse.json(response);
  } catch (error) {
    console.error('[API] Transfer failed:', error);
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('invalid_grant') || message.includes('Token has been expired')) {
      return NextResponse.json(
        { error: 'A connected Google account expired. Reconnect it, then try again.' },
        { status: 401 }
      );
    }

    return NextResponse.json({ error: message || 'Transfer failed. Try again.' }, { status: 500 });
  }
}
