import Link from 'next/link';

export default function PrivacyPolicy() {
  return (
    <div className="legal-page">
      <div className="max-w-3xl w-full glass-panel rounded-3xl p-10 relative">
        <Link 
          href="/" 
          className="absolute top-8 left-8 text-text-secondary hover:text-accent transition-colors text-sm font-medium"
        >
          &larr; Back to Home
        </Link>
        <h1 className="text-3xl font-bold text-text-primary mb-2 mt-8">Privacy Policy</h1>
        <p className="text-text-secondary mb-8 text-sm">Last updated: December 2026</p>

        <div className="space-y-6 text-text-secondary text-[15px] leading-relaxed">
          <section>
            <h2 className="text-xl font-bold text-text-primary mb-3">1. Information We Collect</h2>
            <p>
              When you use InfinityDrive, we collect information that you voluntarily provide to us, 
              including your Google Account email address and basic profile information. InfinityDrive uses an encrypted,
              HTTP-only sign-in session for your primary account and stores linked-account refresh tokens in encrypted form
              so it can access the drives you choose to connect.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-text-primary mb-3">2. How We Use Your Information</h2>
            <p>
              InfinityDrive uses Google Drive APIs to show file names, metadata, thumbnails, and storage totals, and to
              copy items between accounts when you request a move. File content is transferred through Google Drive APIs;
              InfinityDrive does not provide a separate file storage service.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-text-primary mb-3">3. Data Security and Encryption</h2>
            <p>
              Refresh tokens for linked accounts are encrypted with AES-256-GCM before they are stored in the app database.
              The primary account token is kept in the encrypted, HTTP-only authentication session. Google receives API
              requests needed to provide the features you use and handles that information under its own policies.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-text-primary mb-3">4. Google API Services User Data Policy</h2>
            <p>
              InfinityDrive&apos;s use and transfer to any other app of information received from Google APIs will adhere to
              <a href="https://developers.google.com/terms/api-services-user-data-policy" className="text-accent hover:underline ml-1" target="_blank" rel="noreferrer">
                Google API Services User Data Policy
              </a>, including the Limited Use requirements.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-text-primary mb-3">5. Your Rights</h2>
            <p>
              You have the right to revoke InfinityDrive&apos;s access to your Google accounts at any time by visiting your
              Google Account security settings. You can disconnect a linked account in the InfinityDrive dashboard; this removes its saved connection from the app.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
