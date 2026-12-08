'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { AlertCircle, Link2, UserRound, X } from 'lucide-react';
import { useQuota } from '@/hooks/useQuota';
import { useLinkedAccounts } from '@/hooks/useLinkedAccounts';
import { formatBytes, getStorageStatus } from '@/lib/utils';

interface ProfileViewProps {
  onViewFiles?: (email: string) => void;
}

export function ProfileView({ onViewFiles }: ProfileViewProps) {
  const { data: session } = useSession();
  const { quota, isLoading: quotaLoading } = useQuota();
  const {
    accounts,
    isLoading: accountsLoading,
    linkNewAccount,
    reverifyAccount,
    refresh: refreshAccounts,
    linkError,
    linkNotice,
  } = useLinkedAccounts();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRemove = async (email: string) => {
    if (!window.confirm(`Disconnect ${email} from InfinityDrive? Files in that Google Drive will not be changed.`)) return;
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/accounts/remove?email=${encodeURIComponent(email)}`, { method: 'DELETE' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Could not disconnect the account.');
      await refreshAccounts();
      setMessage(`${email} disconnected. Its files remain in Google Drive.`);
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'Could not disconnect the account.');
    }
  };

  const status = quota && quota.limit > 0 ? getStorageStatus(quota.usage, quota.limit) : null;

  return (
    <section className="profile-content" aria-label="Account settings">
      <div className="profile-heading">
        <h2 className="view-title">Your accounts and storage</h2>
        <p className="profile-subtitle">Connect drives, check available space, and choose which account to browse.</p>
      </div>

      <section className="profile-card" aria-label="Primary Google account">
        <div className="profile-card-heading">
          <span className="drive-badge"><UserRound size={16} /></span>
          <div>
            <h3 className="profile-card-title">Primary Google account</h3>
            <p className="account-health">{session?.user?.email || 'Signed-in account'}</p>
          </div>
        </div>
        {session?.user?.name && <p className="profile-name">{session.user.name}</p>}
      </section>

      <section className="profile-card" aria-label="Combined storage">
        <div className="sidebar-section-head">
          <h3 className="profile-card-title">Combined storage</h3>
          {quotaLoading && <span className="account-health">Updating…</span>}
        </div>
        {status && quota ? (
          <>
            <div className="storage-figure">
              <span className="storage-used">{formatBytes(quota.usage)}</span>
              <span className="storage-total">of {formatBytes(quota.limit)}</span>
            </div>
            <div className="progress-track profile-progress" aria-label={`${Math.round(status.percentage)} percent used`}>
              <div className="progress-fill" style={{ width: `${status.percentage}%` }} />
            </div>
            <p className="profile-subtitle">Across connected Google accounts. Google storage can also include Gmail and Photos.</p>
          </>
        ) : (
          <p className="profile-subtitle">Storage totals are loading or unavailable for this account.</p>
        )}
      </section>

      <section className="profile-card" aria-label="Connected Google accounts">
        <div className="sidebar-section-head">
          <h3 className="profile-card-title">Connected drives</h3>
          <button type="button" className="btn-link-account profile-link-button" onClick={linkNewAccount}>
            <Link2 size={15} /> Link Google Drive
          </button>
        </div>

        {(error || linkError) && <p className="profile-message" role="alert"><AlertCircle size={15} /> {error || linkError}</p>}
        {(message || linkNotice) && <p className="profile-message" role="status">{message || linkNotice}</p>}

        {accountsLoading ? (
          <p className="profile-subtitle">Loading connected drives…</p>
        ) : accounts.length > 0 ? (
          <div className="profile-account-list">
            {accounts.map((account) => (
              <div key={account.id} className="profile-account-row">
                <span className="drive-badge"><span className="drive-letter">g</span></span>
                <div className="profile-account-info">
                  <strong className="account-name" title={account.email}>{account.email}</strong>
                  <span className={`account-health${account.status === 'EXPIRED' ? ' expired' : ''}`}>
                    {account.status === 'ACTIVE'
                      ? `${formatBytes(account.storageUsed)} used of ${formatBytes(account.storageLimit)}`
                      : 'Needs reconnect'}
                  </span>
                </div>
                <div className="profile-account-actions">
                  {account.status === 'ACTIVE' ? (
                    <button type="button" className="btn-ghost" onClick={() => onViewFiles?.(account.email)}>Browse</button>
                  ) : (
                    <button type="button" className="account-reconnect" onClick={reverifyAccount}>Reconnect</button>
                  )}
                  <button type="button" className="icon-button" onClick={() => void handleRemove(account.email)} aria-label={`Disconnect ${account.email}`} title="Disconnect drive">
                    <X size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state profile-empty-state">
            <p>No secondary drives connected yet.</p>
            <p>Link one to browse and move files between accounts.</p>
          </div>
        )}
      </section>
    </section>
  );
}
