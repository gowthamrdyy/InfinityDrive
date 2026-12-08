// ============================================
// InfinityDrive — Root Layout
// ============================================
// Configures fonts, metadata, session provider, and dark theme.

import type { Metadata } from 'next';
import { Libre_Baskerville, Roboto } from 'next/font/google';
import { Providers } from '@/components/Providers';
import './globals.css';

const displayFont = Libre_Baskerville({
  weight: ['400', '700'],
  variable: '--font-display',
  subsets: ['latin'],
  display: 'swap',
});

const bodyFont = Roboto({
  weight: ['300', '400', '500'],
  variable: '--font-body',
  subsets: ['latin'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'InfinityDrive — One workspace for your drives',
  description:
    'Browse files across connected Google Drive accounts, track storage, and move files between drives.',
  keywords: ['Google Drive', 'cloud storage', 'file transfer', 'storage management'],
  icons: {
    icon: '/logo-3d.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${displayFont.variable} ${bodyFont.variable}`}>
      <body className="min-h-screen antialiased overflow-x-hidden">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
