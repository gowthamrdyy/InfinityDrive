// Starts and completes the OAuth flow for a secondary Google Drive account.

import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { OAuth2Client } from 'google-auth-library';
import { auth } from '@/lib/auth';
import { db } from '@/lib/firebase';
import { encrypt } from '@/lib/encryption';
import { google } from 'googleapis';

const STATE_COOKIE = 'infinitydrive-link-state';
const SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/drive',
];

type LinkResult = 'linked' | 'same_account' | 'cancelled' | 'failed';

function getOAuth2Client(redirectUri: string): OAuth2Client {
  return new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    redirectUri
  );
}

function popupResponse(request: NextRequest, result: LinkResult) {
  const messages: Record<LinkResult, string> = {
    linked: 'Google Drive connected. This window will close.',
    same_account: 'That is already your primary account. This window will close.',
    cancelled: 'Account connection was cancelled. This window will close.',
    failed: 'Could not connect that account. Close this window and try again.',
  };
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>InfinityDrive account connection</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#f1efff;color:#202020;font-family:Arial,sans-serif">
<main style="margin:24px;padding:28px;background:#fff;border:1px solid #eeeeee;border-radius:15px;max-width:360px;text-align:center">
<h1 style="font-size:20px;font-weight:400;margin:0 0 8px">InfinityDrive</h1>
<p style="font-size:14px;color:#777;margin:0">${messages[result]}</p>
</main>
<script>
if (window.opener) {
  window.opener.postMessage({ type: 'infinitydrive:account-link', result: ${JSON.stringify(result)} }, window.location.origin);
  window.close();
}
</script>
</body></html>`;
  const response = new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
  response.cookies.set(STATE_COOKIE, '', {
    httpOnly: true,
    secure: request.nextUrl.protocol === 'https:',
    sameSite: 'lax',
    path: '/api/accounts/link',
    maxAge: 0,
  });
  return response;
}

export async function GET(request: NextRequest) {
  const session = await auth();
  const primaryEmail = session?.user?.email;
  if (!primaryEmail) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const oauthError = searchParams.get('error');
  const redirectUri = `${request.nextUrl.origin}/api/accounts/link`;

  if (!code && !oauthError) {
    const state = randomBytes(32).toString('base64url');
    const oauth2Client = getOAuth2Client(redirectUri);
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: SCOPES,
      prompt: 'consent select_account',
      state,
    });

    const response = NextResponse.json({ authUrl });
    response.cookies.set(STATE_COOKIE, state, {
      httpOnly: true,
      secure: request.nextUrl.protocol === 'https:',
      sameSite: 'lax',
      path: '/api/accounts/link',
      maxAge: 600,
    });
    return response;
  }

  const returnedState = searchParams.get('state');
  const storedState = request.cookies.get(STATE_COOKIE)?.value;
  if (!returnedState || !storedState || returnedState !== storedState) {
    return popupResponse(request, 'failed');
  }
  if (oauthError) {
    return popupResponse(request, oauthError === 'access_denied' ? 'cancelled' : 'failed');
  }

  try {
    const oauth2Client = getOAuth2Client(redirectUri);
    if (!code) return popupResponse(request, 'failed');
    const tokenResponse = await oauth2Client.getToken(code);
    const tokens = tokenResponse.tokens;
    if (!tokens.refresh_token) return popupResponse(request, 'failed');

    oauth2Client.setCredentials(tokens);
    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const userInfo = await oauth2.userinfo.get();
    const secondaryEmail = userInfo.data.email?.toLowerCase();
    if (!secondaryEmail) return popupResponse(request, 'failed');

    if (secondaryEmail === primaryEmail.toLowerCase()) {
      return popupResponse(request, 'same_account');
    }

    const linkedAccountRef = db.collection('users').doc(primaryEmail)
      .collection('linkedAccounts').doc(secondaryEmail);
    const existing = await linkedAccountRef.get();
    const linkedAt = existing.data()?.linkedAt || new Date().toISOString();

    await linkedAccountRef.set({
      id: secondaryEmail,
      email: secondaryEmail,
      encryptedRefreshToken: encrypt(tokens.refresh_token),
      status: 'ACTIVE',
      linkedAt,
      updatedAt: new Date().toISOString(),
    }, { merge: true });

    return popupResponse(request, 'linked');
  } catch (error) {
    console.error('[API] Account linking failed:', error);
    return popupResponse(request, 'failed');
  }
}
