'use client';

import useSWR from 'swr';
import { useCallback, useState } from 'react';
import type { LinkedAccountInfo } from '@/types';

const fetcher = async (url: string) => {
  const response = await fetch(url);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Could not load connected accounts.');
  return body;
};

export function useLinkedAccounts() {
  const { data, error, isLoading, mutate } = useSWR<{
    accounts: LinkedAccountInfo[];
  }>('/api/accounts', fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 10000,
  });
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkNotice, setLinkNotice] = useState<string | null>(null);

  const linkNewAccount = useCallback(async () => {
    setLinkError(null);
    setLinkNotice(null);

    // Open the window directly from the user's click so browser popup blockers allow it.
    const popup = window.open('about:blank', 'infinitydrive-link-account', 'width=520,height=680,popup=yes');
    if (!popup) {
      setLinkError('Allow pop-ups for this site, then choose Link Google Drive again.');
      return;
    }

    const timerRef: { current?: ReturnType<typeof setInterval> } = {};
    const cleanup = () => {
      if (timerRef.current) clearInterval(timerRef.current);
      window.removeEventListener('message', handleMessage);
    };

    const handleMessage = (event: MessageEvent) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== popup ||
        event.data?.type !== 'infinitydrive:account-link'
      ) return;

      cleanup();
      void mutate();
      if (event.data.result === 'linked') {
        setLinkNotice('Google Drive connected. Your combined storage and file list are updating.');
      } else if (event.data.result === 'same_account') {
        setLinkError('That Google account is already your primary drive. Choose another account.');
      } else if (event.data.result === 'cancelled') {
        setLinkError('Account connection was cancelled. You can try again when ready.');
      } else {
        setLinkError('We could not connect that account. Check the Google permissions and try again.');
      }
    };

    window.addEventListener('message', handleMessage);
    timerRef.current = setInterval(() => {
      if (popup.closed) {
        cleanup();
        void mutate();
      }
    }, 500);

    try {
      const response = await fetch('/api/accounts/link');
      const body = await response.json();
      if (!response.ok || typeof body.authUrl !== 'string') {
        throw new Error(body.error || 'Could not start Google sign-in.');
      }
      popup.location.href = body.authUrl;
    } catch (error) {
      cleanup();
      popup.close();
      setLinkError(error instanceof Error ? error.message : 'Could not start Google sign-in.');
    }
  }, [mutate]);

  const reverifyAccount = useCallback(async () => {
    await linkNewAccount();
  }, [linkNewAccount]);

  return {
    accounts: data?.accounts || [],
    isLoading,
    error,
    linkError,
    linkNotice,
    linkNewAccount,
    reverifyAccount,
    refresh: mutate,
    clearLinkMessage: () => {
      setLinkError(null);
      setLinkNotice(null);
    },
  };
}
