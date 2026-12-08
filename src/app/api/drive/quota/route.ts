// ============================================
// InfinityDrive — Drive Quota API Route
// ============================================
// GET /api/drive/quota
// Returns storage quota and user info from the primary account.

import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { auth } from '@/lib/auth';
import { createDriveClient, createDriveClientFromRefreshToken, getStorageQuota } from '@/lib/google-drive';

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const token = await getToken({
      req: request,
      secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
      secureCookie: request.nextUrl.protocol === 'https:',
    }) as { accessToken?: string; refreshToken?: string } | null;
    if (!token?.accessToken && !token?.refreshToken) {
      return NextResponse.json(
        { error: 'Your Google session expired. Sign in again to continue.' },
        { status: 401 }
      );
    }

    const drive = token.refreshToken
      ? createDriveClientFromRefreshToken(token.refreshToken)
      : createDriveClient(token.accessToken!);
    const { quota, user } = await getStorageQuota(drive);

    return NextResponse.json({ quota, user });
  } catch (error) {
    console.error('[API] Failed to get quota:', error);
    return NextResponse.json(
      { error: 'Failed to get storage quota' },
      { status: 500 }
    );
  }
}
