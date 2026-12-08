'use client';

import { useSearchParams } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { ArrowRight, AlertCircle } from 'lucide-react';

export function LoginScreen() {
  const searchParams = useSearchParams();
  const error = searchParams.get('error');
  const primaryEmail = searchParams.get('primary');

  return (
    <main className="login-shell">
      <section className="login-panel" aria-labelledby="login-title">
        <div className="brand login-brand">
          <span className="brand-mark" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <circle cx="9" cy="9" r="4.5" stroke="currentColor" strokeWidth="1.75" />
              <circle cx="15" cy="9" r="4.5" stroke="currentColor" strokeWidth="1.75" />
              <circle cx="9" cy="15" r="4.5" stroke="currentColor" strokeWidth="1.75" />
              <circle cx="15" cy="15" r="4.5" stroke="currentColor" strokeWidth="1.75" />
            </svg>
          </span>
          <span className="brand-name">InfinityDrive</span>
        </div>

        <p className="login-eyebrow">One workspace for your drives</p>
        <h1 className="login-title" id="login-title">Find and move files across your Google Drive accounts.</h1>
        <p className="login-description">
          Sign in with your primary Google account. Then connect the other drives you want to browse and manage.
        </p>

        {error && (
          <div className="login-alert" role="alert">
            <AlertCircle size={17} />
            <span>
              {error === 'is_linked' && primaryEmail
                ? `This Google account is already connected to ${primaryEmail}. Sign in with that primary account.`
                : error === 'auth_check_failed'
                  ? 'We could not verify this Google account right now. Please try again in a moment.'
                  : 'We could not finish sign-in. Check the Google account and try again.'}
            </span>
          </div>
        )}

        <ol className="login-steps">
          <li><span>1</span><p>Sign in to your primary Google Drive</p></li>
          <li><span>2</span><p>Connect any additional accounts</p></li>
          <li><span>3</span><p>Browse, search, and move files between them</p></li>
        </ol>

        <button type="button" className="btn-primary login-button" onClick={() => void signIn('google', { callbackUrl: '/dashboard' })}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A11.96 11.96 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
          </svg>
          Continue with Google
          <ArrowRight size={16} />
        </button>

        <p className="login-note">InfinityDrive uses Google sign-in to access the drives you connect.</p>
        <div className="login-links">
          <a href="/privacy">Privacy policy</a>
          <span aria-hidden="true">·</span>
          <a href="/terms">Terms of service</a>
        </div>
      </section>
    </main>
  );
}
