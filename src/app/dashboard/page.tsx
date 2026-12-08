// ============================================
// InfinityDrive — Dashboard Page (Server Component)
// ============================================
// Checks authentication then renders the client-side dashboard.

import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { DashboardClient } from './DashboardClient';

export default async function DashboardPage() {
  const session = await auth();

  if (!session?.user?.email) {
    redirect('/');
  }

  return (
    <DashboardClient
      primaryAccount={{
        email: session.user.email,
        name: session.user.name || 'My Drive',
      }}
    />
  );
}
