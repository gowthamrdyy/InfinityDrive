'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { signOut } from 'next-auth/react';
import { FileExplorer } from '@/components/FileExplorer';
import { ProfileView } from '@/components/ProfileView';
import { TransferModal } from '@/components/TransferModal';
import { useFiles } from '@/hooks/useFiles';
import { useLinkedAccounts } from '@/hooks/useLinkedAccounts';
import { useQuota } from '@/hooks/useQuota';
import { useTransfer } from '@/hooks/useTransfer';
import type { DriveFile } from '@/types';

interface DashboardClientProps {
  primaryAccount: {
    email: string;
    name: string;
  };
}

export function DashboardClient({ primaryAccount }: DashboardClientProps) {
  const primaryEmail = primaryAccount.email;
  const primaryName = primaryAccount.name || 'My Drive';
  const [searchQuery, setSearchQuery] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<Map<string, DriveFile>>(new Map());
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [transferFiles, setTransferFiles] = useState<DriveFile[]>([]);
  const [transferDestinationId, setTransferDestinationId] = useState('');

  const {
    files,
    isLoading: filesLoading,
    error: filesError,
    breadcrumbs,
    viewMode,
    linkedAccountId,
    openFolder,
    navigateToBreadcrumb,
    goBack,
    showAllFiles,
    showHome,
    showRecentFiles,
    showSharedFiles,
    showProfile,
    viewLinkedAccount,
    partialErrors,
    hasMore,
    isLoadingMore,
    loadMoreError,
    loadMore,
    refresh: refreshFiles,
  } = useFiles(searchTerm);

  const {
    accounts,
    isLoading: accountsLoading,
    error: accountsError,
    linkNewAccount,
    reverifyAccount,
    refresh: refreshAccounts,
    linkError,
    linkNotice,
  } = useLinkedAccounts();

  const { quota, primaryQuota } = useQuota();
  const {
    state: transferState,
    results: transferResults,
    error: transferError,
    startTransfer,
    reset: resetTransfer,
  } = useTransfer();

  useEffect(() => {
    const timeout = window.setTimeout(() => setSearchTerm(searchQuery.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [searchQuery]);

  useEffect(() => {
    if (linkNotice) void refreshFiles();
  }, [linkNotice, refreshFiles]);

  const clearSelection = useCallback(() => setSelectedFiles(new Map()), []);

  const resetWorkspace = useCallback(() => {
    clearSelection();
    setSearchQuery('');
    setSearchTerm('');
  }, [clearSelection]);

  const availableDestinations = useMemo(() => {
    if (selectedFiles.size === 0 || !primaryEmail) return [];
    const sourceEmails = new Set(Array.from(selectedFiles.values()).map(
      (file) => (file.accountEmail || file.ownerEmail || primaryEmail).toLowerCase()
    ));
    const candidates = [
      { id: primaryEmail, email: primaryEmail, label: 'My Drive' },
      ...accounts
        .filter((account) => account.status === 'ACTIVE')
        .map((account) => ({ id: account.id, email: account.email, label: account.email })),
    ];
    return candidates.filter((candidate) => !sourceEmails.has(candidate.email.toLowerCase()));
  }, [accounts, primaryEmail, selectedFiles]);

  const handleToggleFile = useCallback((file: DriveFile, selected: boolean) => {
    setSelectedFiles((previous) => {
      const next = new Map(previous);
      if (selected) next.set(file.id, file);
      else next.delete(file.id);
      return next;
    });
  }, []);

  const handleSetFilesSelected = useCallback((filesToSet: DriveFile[], selected: boolean) => {
    setSelectedFiles((previous) => {
      const next = new Map(previous);
      for (const file of filesToSet) {
        if (selected) next.set(file.id, file);
        else next.delete(file.id);
      }
      return next;
    });
  }, []);

  const handleOpenFolder = useCallback((file: DriveFile) => {
    resetWorkspace();
    const accountEmail = file.accountEmail || file.ownerEmail || primaryEmail;
    openFolder(file.id, file.name, accountEmail, primaryEmail);
  }, [openFolder, primaryEmail, resetWorkspace]);

  const runWorkspaceAction = useCallback((action: () => void) => {
    resetWorkspace();
    action();
  }, [resetWorkspace]);

  const handleOpenTransfer = useCallback((destinationAccountId: string) => {
    if (!destinationAccountId || selectedFiles.size === 0) return;
    resetTransfer();
    setTransferFiles(Array.from(selectedFiles.values()));
    setTransferDestinationId(destinationAccountId);
    setIsTransferOpen(true);
  }, [resetTransfer, selectedFiles]);

  const handleConfirmTransfer = useCallback(async () => {
    const fileIds = transferFiles.map((file) => file.id);
    const sourceAccounts = Object.fromEntries(transferFiles.map((file) => [
      file.id,
      file.accountEmail || file.ownerEmail || primaryEmail,
    ]));

    const response = await startTransfer(fileIds, sourceAccounts, transferDestinationId);
    if (!response) return;

    const movedIds = new Set(response.results
      .filter((result) => result.status === 'SUCCESS')
      .map((result) => result.fileId));
    setSelectedFiles((previous) => new Map(
      Array.from(previous.entries()).filter(([fileId]) => !movedIds.has(fileId))
    ));
    await Promise.all([refreshFiles(), refreshAccounts()]);
  }, [primaryEmail, refreshAccounts, refreshFiles, startTransfer, transferDestinationId, transferFiles]);

  const handleCloseTransfer = useCallback(() => {
    setIsTransferOpen(false);
    setTransferFiles([]);
    setTransferDestinationId('');
    resetTransfer();
  }, [resetTransfer]);

  const activeDestination = availableDestinations.find((account) => account.id === transferDestinationId);

  return (
    <>
      <FileExplorer
        files={files}
        isLoading={filesLoading}
        error={filesError}
        breadcrumbs={breadcrumbs}
        viewMode={viewMode}
        accounts={accounts}
        accountsLoading={accountsLoading}
        accountsError={accountsError instanceof Error ? accountsError.message : null}
        linkedAccountId={linkedAccountId}
        primaryEmail={primaryEmail}
        primaryName={primaryName}
        primaryQuota={primaryQuota ? { usage: primaryQuota.usage, limit: primaryQuota.limit } : null}
        totalQuota={quota}
        selectedFileIds={new Set(selectedFiles.keys())}
        selectedCount={selectedFiles.size}
        destinationAccounts={availableDestinations}
        hasMore={hasMore}
        isLoadingMore={isLoadingMore}
        loadMoreError={loadMoreError}
        partialErrors={partialErrors}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        onToggleFile={handleToggleFile}
        onSetFilesSelected={handleSetFilesSelected}
        onClearSelection={clearSelection}
        onNavigateToFolder={handleOpenFolder}
        onNavigateToBreadcrumb={navigateToBreadcrumb}
        onGoBack={goBack}
        onShowHome={() => runWorkspaceAction(showHome)}
        onShowAllFiles={() => runWorkspaceAction(showAllFiles)}
        onShowRecentFiles={() => runWorkspaceAction(showRecentFiles)}
        onShowSharedFiles={() => runWorkspaceAction(showSharedFiles)}
        onShowProfile={() => runWorkspaceAction(showProfile)}
        onViewLinkedAccount={(email) => runWorkspaceAction(() => viewLinkedAccount(email))}
        onRefresh={() => void refreshFiles()}
        onLoadMore={() => void loadMore()}
        onTransfer={handleOpenTransfer}
        onLinkNewAccount={() => void linkNewAccount()}
        onReverifyAccount={() => void reverifyAccount()}
        onSignOut={() => void signOut({ callbackUrl: '/' })}
        linkError={linkError}
        linkNotice={linkNotice}
      >
        <ProfileView onViewFiles={(email) => runWorkspaceAction(() => viewLinkedAccount(email))} />
      </FileExplorer>

      <TransferModal
        isOpen={isTransferOpen}
        onClose={handleCloseTransfer}
        selectedFiles={transferFiles}
        destinationEmail={activeDestination?.email || transferDestinationId}
        transferState={transferState}
        transferResults={transferResults}
        transferError={transferError}
        onTransfer={() => void handleConfirmTransfer()}
      />
    </>
  );
}
