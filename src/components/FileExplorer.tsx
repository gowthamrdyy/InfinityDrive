'use client';

import { useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  Clock3,
  LayoutGrid,
  Link2,
  Search,
  Settings2,
  X,
} from 'lucide-react';
import type { BreadcrumbItem, DriveFile, LinkedAccountInfo } from '@/types';
import { formatBytes, getStorageStatus, isFolder } from '@/lib/utils';
import { FileCard } from './FileCard';

type ViewMode = 'folders' | 'all' | 'recent' | 'shared' | 'profile' | 'linked';

interface DriveDestination {
  id: string;
  email: string;
  label: string;
}

interface FileExplorerProps {
  files: DriveFile[];
  isLoading: boolean;
  error?: Error | null;
  breadcrumbs: BreadcrumbItem[];
  viewMode: ViewMode;
  linkedAccountId?: string;
  accounts: LinkedAccountInfo[];
  accountsLoading: boolean;
  accountsError: string | null;
  primaryEmail: string;
  primaryName: string;
  primaryQuota: { usage: number; limit: number } | null;
  totalQuota: { usage: number; limit: number } | null;
  selectedFileIds: Set<string>;
  selectedCount: number;
  destinationAccounts: DriveDestination[];
  hasMore: boolean;
  isLoadingMore: boolean;
  loadMoreError: string | null;
  partialErrors: string[];
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  onToggleFile: (file: DriveFile, selected: boolean) => void;
  onSetFilesSelected: (files: DriveFile[], selected: boolean) => void;
  onClearSelection: () => void;
  onNavigateToFolder: (file: DriveFile) => void;
  onNavigateToBreadcrumb: (index: number) => void;
  onGoBack: () => void;
  onShowHome: () => void;
  onShowAllFiles: () => void;
  onShowRecentFiles: () => void;
  onShowSharedFiles: () => void;
  onShowProfile: () => void;
  onViewLinkedAccount: (email: string) => void;
  onRefresh: () => void;
  onLoadMore: () => void;
  onTransfer: (destinationAccountId: string) => void;
  onLinkNewAccount: () => void;
  onReverifyAccount: () => void;
  onSignOut: () => void;
  linkError?: string | null;
  linkNotice?: string | null;
  children?: ReactNode;
}

type Category = 'all' | 'folders' | 'images' | 'documents';
type SortMode = 'name' | 'recent' | 'largest';

const categories: Array<{ id: Category; label: string }> = [
  { id: 'all', label: 'All items' },
  { id: 'folders', label: 'Folders' },
  { id: 'images', label: 'Images' },
  { id: 'documents', label: 'Documents' },
];

function shortEmail(email: string) {
  const [name, domain] = email.split('@');
  if (!domain || name.length <= 18) return email;
  return `${name.slice(0, 15)}…@${domain}`;
}

export function FileExplorer(props: FileExplorerProps) {
  const routeKey = [
    props.viewMode,
    props.linkedAccountId || '',
    props.breadcrumbs.map((item) => item.id).join('/'),
  ].join(':');

  return <FileExplorerContent key={routeKey} {...props} />;
}

function FileExplorerContent({
  files,
  isLoading,
  error,
  breadcrumbs,
  viewMode,
  linkedAccountId,
  accounts,
  accountsLoading,
  accountsError,
  primaryEmail,
  primaryName,
  primaryQuota,
  totalQuota,
  selectedFileIds,
  selectedCount,
  destinationAccounts,
  hasMore,
  isLoadingMore,
  loadMoreError,
  partialErrors,
  searchQuery,
  onSearchQueryChange,
  onToggleFile,
  onSetFilesSelected,
  onClearSelection,
  onNavigateToFolder,
  onNavigateToBreadcrumb,
  onGoBack,
  onShowHome,
  onShowAllFiles,
  onShowRecentFiles,
  onShowSharedFiles,
  onShowProfile,
  onViewLinkedAccount,
  onRefresh,
  onLoadMore,
  onTransfer,
  onLinkNewAccount,
  onReverifyAccount,
  onSignOut,
  linkError,
  linkNotice,
  children,
}: FileExplorerProps) {
  const [activeCategory, setActiveCategory] = useState<Category>('all');
  const [sortMode, setSortMode] = useState<SortMode>(() => viewMode === 'recent' ? 'recent' : 'name');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const isSettings = viewMode === 'profile';
  const isCombinedView = viewMode === 'all' || viewMode === 'recent';
  const isNestedFolder = breadcrumbs.length > 1;
  const ownedAccountEmails = useMemo(
    () => new Set([primaryEmail, ...accounts.filter((account) => account.status === 'ACTIVE').map((account) => account.email)].map((email) => email.toLowerCase())),
    [accounts, primaryEmail]
  );

  const effectiveDestinationId = destinationAccounts.some((account) => account.id === destinationAccountId)
    ? destinationAccountId
    : destinationAccounts[0]?.id || '';

  const selectableFiles = useMemo(() => files.filter((file) => {
    const sourceEmail = file.accountEmail;
    const isOwnedBySource = !file.ownerEmail || file.ownerEmail.toLowerCase() === sourceEmail?.toLowerCase();
    return !isFolder(file.mimeType) && Boolean(sourceEmail && ownedAccountEmails.has(sourceEmail.toLowerCase()) && isOwnedBySource);
  }), [files, ownedAccountEmails]);
  const selectableFileIds = useMemo(() => new Set(selectableFiles.map((file) => file.id)), [selectableFiles]);

  const filteredFiles = useMemo(() => {
    const filtered = files.filter((file) => {
      if (activeCategory === 'folders') return isFolder(file.mimeType);
      if (activeCategory === 'images') return file.mimeType.startsWith('image/');
      if (activeCategory === 'documents') {
        return !isFolder(file.mimeType) && !file.mimeType.startsWith('image/') &&
          !file.mimeType.startsWith('audio/') && !file.mimeType.startsWith('video/');
      }
      return true;
    });

    if (sortMode === 'recent') {
      filtered.sort((a, b) => Date.parse(b.modifiedTime || '') - Date.parse(a.modifiedTime || ''));
    } else if (sortMode === 'largest') {
      filtered.sort((a, b) => Number(b.size || 0) - Number(a.size || 0));
    } else {
      filtered.sort((a, b) => {
        const folderOrder = Number(isFolder(b.mimeType)) - Number(isFolder(a.mimeType));
        return folderOrder || a.name.localeCompare(b.name);
      });
    }
    return filtered;
  }, [activeCategory, files, sortMode]);

  const visibleSelectableFiles = filteredFiles.filter((file) => selectableFileIds.has(file.id));
  const allVisibleSelected = visibleSelectableFiles.length > 0 &&
    visibleSelectableFiles.every((file) => selectedFileIds.has(file.id));

  const title = isNestedFolder
    ? breadcrumbs[breadcrumbs.length - 1].name
    : viewMode === 'all'
      ? 'All files'
      : viewMode === 'recent'
        ? 'Recent'
        : viewMode === 'shared'
          ? 'Shared with me'
          : viewMode === 'profile'
            ? 'Account settings'
            : linkedAccountId
              ? shortEmail(linkedAccountId)
              : 'My Drive';

  const accountCount = (email: string) => files.filter((file) => (file.accountEmail || file.ownerEmail)?.toLowerCase() === email.toLowerCase()).length;
  const totalStorageStatus = totalQuota && totalQuota.limit > 0
    ? getStorageStatus(totalQuota.usage, totalQuota.limit)
    : null;

  const openFile = (file: DriveFile) => {
    if (isFolder(file.mimeType)) {
      onNavigateToFolder(file);
      return;
    }
    const url = file.webViewLink || `https://drive.google.com/open?id=${encodeURIComponent(file.id)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const renderAccount = (
    id: string,
    email: string,
    label: string,
    active: boolean,
    quota: { usage: number | null; limit: number | null } | null,
    status: 'ACTIVE' | 'EXPIRED' = 'ACTIVE'
  ) => {
    const usage = quota?.usage ?? null;
    const limit = quota?.limit ?? null;
    const percentage = usage != null && limit != null && limit > 0
      ? Math.min((usage / limit) * 100, 100)
      : 0;
    const count = accountCount(email);

    return (
      <div key={id} className={`account-item${active ? ' active' : ''}`}>
        <button
          type="button"
          className="account-select"
          onClick={() => email === primaryEmail ? onShowHome() : onViewLinkedAccount(email)}
          aria-current={active ? 'page' : undefined}
          title={email}
        >
          <span className="account-row">
            <span className="account-id">
              <span className="drive-badge">
                <span className="drive-letter">g</span>
              </span>
              <span className="account-name">{label}</span>
            </span>
            <span className="account-count">{count}{hasMore && count > 0 ? '+' : ''}</span>
          </span>
          <span className={`account-health${status === 'EXPIRED' ? ' expired' : ''}`}>
            {status === 'EXPIRED' ? 'Reconnect required' : email}
          </span>
        </button>
        {usage != null && limit != null && (
          <div className="account-meter" aria-label={`${formatBytes(usage)} used of ${formatBytes(limit)}`}>
            <div className="progress-track"><div className="progress-fill" style={{ width: `${percentage}%` }} /></div>
            <span className="account-usage">{formatBytes(usage)} / {formatBytes(limit)}</span>
          </div>
        )}
        {status === 'EXPIRED' && (
          <button type="button" className="account-reconnect" onClick={onReverifyAccount}>
            Reconnect drive
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="app-shell">
      <div className="app-frame">
        <aside className="sidebar" aria-label="Accounts and storage">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <circle cx="9" cy="9" r="4.5" stroke="currentColor" strokeWidth="1.75" />
                <circle cx="15" cy="9" r="4.5" stroke="currentColor" strokeWidth="1.75" />
                <circle cx="9" cy="15" r="4.5" stroke="currentColor" strokeWidth="1.75" />
                <circle cx="15" cy="15" r="4.5" stroke="currentColor" strokeWidth="1.75" />
              </svg>
            </span>
            <span className="brand-name">InfinityDrive</span>
          </div>

          <section className="storage-card" aria-label="Combined storage">
            <div className="storage-label">Combined storage</div>
            {totalStorageStatus && totalQuota ? (
              <>
                <div className="storage-figure">
                  <span className="storage-used">{formatBytes(totalQuota.usage)}</span>
                  <span className="storage-total">of {formatBytes(totalQuota.limit)}</span>
                </div>
                <div className="storage-avail">{formatBytes(Math.max(0, totalQuota.limit - totalQuota.usage))} available</div>
                <div className="progress-track" aria-label={`${Math.round(totalStorageStatus.percentage)} percent used`}>
                  <div className="progress-fill" style={{ width: `${totalStorageStatus.percentage}%` }} />
                </div>
              </>
            ) : (
              <div className="storage-avail">Storage totals are loading or unavailable</div>
            )}
          </section>

          <section aria-label="Connected drives">
            <div className="sidebar-section-head">
              <span className="sidebar-section-title">Connected drives</span>
              <span className="account-count">{accounts.length + 1}</span>
            </div>
            <div className="account-list">
              <button
                type="button"
                className={`account-item${viewMode === 'all' || viewMode === 'recent' || viewMode === 'shared' ? ' active' : ''}`}
                onClick={onShowAllFiles}
              >
                <span className="account-row">
                  <span className="account-id">
                    <span className="drive-badge"><LayoutGrid size={14} strokeWidth={1.75} /></span>
                    <span className="account-name">All drives</span>
                  </span>
                  <span className="account-count">{files.length}{hasMore ? '+' : ''}</span>
                </span>
              </button>
              {renderAccount(
                primaryEmail,
                primaryEmail,
                primaryName || 'My Drive',
                viewMode === 'folders' && !linkedAccountId,
                primaryQuota,
              )}
              {accounts.map((account) => renderAccount(
                account.id,
                account.email,
                shortEmail(account.email),
                linkedAccountId === account.email && viewMode === 'linked',
                { usage: account.storageUsed, limit: account.storageLimit },
                account.status,
              ))}
            </div>
            {accountsError && <p className="sidebar-message" role="alert">{accountsError}</p>}
            {accountsLoading && <p className="sidebar-message" role="status">Updating connected drives…</p>}
            <button type="button" className="btn-link-account" onClick={onLinkNewAccount}>
              <Link2 size={15} strokeWidth={1.75} />
              Link Google Drive
            </button>
            {(linkError || linkNotice) && (
              <p className="sidebar-message" role={linkError ? 'alert' : 'status'}>
                {linkError || linkNotice}
              </p>
            )}
          </section>

          <nav className="sidebar-footer" aria-label="Views">
            <button type="button" className={`nav-link${viewMode === 'all' ? ' active' : ''}`} onClick={onShowAllFiles}>
              <LayoutGrid size={16} strokeWidth={1.75} /> All files
            </button>
            <button type="button" className={`nav-link${viewMode === 'recent' ? ' active' : ''}`} onClick={onShowRecentFiles}>
              <Clock3 size={16} strokeWidth={1.75} /> Recent
            </button>
            <button type="button" className={`nav-link${viewMode === 'shared' ? ' active' : ''}`} onClick={onShowSharedFiles}>
              <Link2 size={16} strokeWidth={1.75} /> Shared with me
            </button>
            <button type="button" className={`nav-link${viewMode === 'profile' ? ' active' : ''}`} onClick={onShowProfile}>
              <Settings2 size={16} strokeWidth={1.75} /> Account settings
            </button>
            <button type="button" className="nav-link" onClick={onSignOut}>
              <X size={16} strokeWidth={1.75} /> Sign out
            </button>
          </nav>
        </aside>

        <main className="workspace">
          <header className="topbar">
            <div className="topbar-left">
              {isNestedFolder && (
                <button type="button" className="back-button" onClick={onGoBack} aria-label="Go to parent folder">
                  <ArrowLeft size={18} />
                </button>
              )}
              <h1 className="view-title">{title}</h1>
              {isCombinedView && !isNestedFolder && (
                <div className="filter-pills" role="group" aria-label="Filter by drive">
                  <button
                    type="button"
                    className={`filter-pill${viewMode === 'all' ? ' active' : ''}`}
                    onClick={onShowAllFiles}
                  >All drives</button>
                  <button
                    type="button"
                    className="filter-pill"
                    title={primaryEmail}
                    onClick={onShowHome}
                  >{shortEmail(primaryEmail)}</button>
                  {accounts.map((account) => (
                    <button
                      key={account.id}
                      type="button"
                      className="filter-pill"
                      title={account.email}
                      onClick={() => onViewLinkedAccount(account.email)}
                    >{shortEmail(account.email)}</button>
                  ))}
                </div>
              )}
            </div>

            {!isSettings && (
              <div className="topbar-right">
                <label className="search-box">
                  <Search size={15} strokeWidth={1.75} />
                  <span className="sr-only">Search files across connected drives</span>
                  <input
                    type="search"
                    className="search-input"
                    placeholder={isCombinedView || viewMode === 'shared'
                      ? 'Search connected drives'
                      : 'Search this drive'}
                    value={searchQuery}
                    onChange={(event) => onSearchQueryChange(event.target.value)}
                  />
                </label>
              </div>
            )}
          </header>

          {isSettings ? children : (
            <>
              <section className={`transfer-bar${selectedCount > 0 ? '' : ' idle'}`} aria-label="Transfer selected files">
                <div className="transfer-status">
                  <span className="transfer-status-dot" />
                  <span>{selectedCount > 0
                    ? `${selectedCount} file${selectedCount === 1 ? '' : 's'} selected`
                    : 'Select files below to move them between drives'}</span>
                </div>
                <div className="transfer-controls">
                  <select
                    className="dest-select"
                    aria-label="Destination account"
                    value={effectiveDestinationId}
                    onChange={(event) => setDestinationAccountId(event.target.value)}
                    disabled={selectedCount === 0 || destinationAccounts.length === 0}
                  >
                    {destinationAccounts.length > 0 ? destinationAccounts.map((account) => (
                      <option key={account.id} value={account.id}>Move to {account.label}</option>
                    )) : (
                      <option value="">Select files to choose a destination</option>
                    )}
                  </select>
                  <button
                    type="button"
                    className="btn-transfer"
                    disabled={selectedCount === 0 || !effectiveDestinationId}
                    onClick={() => onTransfer(effectiveDestinationId)}
                  >
                    <Link2 size={14} strokeWidth={1.75} />
                    Review move
                  </button>
                  {selectedCount > 0 && (
                    <button type="button" className="btn-ghost" onClick={onClearSelection}>
                      Clear
                    </button>
                  )}
                </div>
                {selectedCount > 0 && destinationAccounts.length === 0 && (
                  <span className="transfer-help">Connect another drive or select files from a different account.</span>
                )}
              </section>

              {isNestedFolder && breadcrumbs.length > 1 && (
                <nav className="breadcrumb-row" aria-label="Folder path">
                  {breadcrumbs.map((item, index) => (
                    <span key={`${item.id}-${index}`} className="breadcrumb-item">
                      {index > 0 && <span aria-hidden="true">/</span>}
                      <button type="button" className="breadcrumb-button" onClick={() => onNavigateToBreadcrumb(index)}>
                        {item.name}
                      </button>
                    </span>
                  ))}
                </nav>
              )}

              <section className="files-area" aria-label="Files">
                {partialErrors.length > 0 && (
                  <div className="partial-warning" role="status">
                    <span>Some drives could not be reached: {partialErrors.join(', ')}</span>
                    <button type="button" className="btn-ghost" onClick={onRefresh}>Retry</button>
                  </div>
                )}

                <div className="files-meta-row">
                  <span>
                    {filteredFiles.length} of {files.length} item{files.length === 1 ? '' : 's'} loaded
                    {hasMore ? ' · more available' : ''}
                  </span>
                  <div className="files-meta-actions">
                    <div className="category-pills" role="group" aria-label="Filter files by type">
                      {categories.map((category) => (
                        <button
                          key={category.id}
                          type="button"
                          className={`filter-pill${activeCategory === category.id ? ' active' : ''}`}
                          onClick={() => setActiveCategory(category.id)}
                        >{category.label}</button>
                      ))}
                    </div>
                    <select
                      className="dest-select sort-select"
                      value={sortMode}
                      onChange={(event) => setSortMode(event.target.value as SortMode)}
                      aria-label="Sort files"
                    >
                      <option value="name">Name</option>
                      <option value="recent">Recently modified</option>
                      <option value="largest">Largest first</option>
                    </select>
                    <button
                      type="button"
                      className="select-all-btn"
                      onClick={() => onSetFilesSelected(visibleSelectableFiles, !allVisibleSelected)}
                      disabled={visibleSelectableFiles.length === 0}
                    >
                      {allVisibleSelected ? 'Clear visible selection' : 'Select all visible'}
                    </button>
                  </div>
                </div>

                {isLoading ? (
                  <div className="empty-state" role="status">Loading files from your connected drives…</div>
                ) : error ? (
                  <div className="empty-state" role="alert">
                    <p>{error.message}</p>
                    <button type="button" className="btn-primary" onClick={onRefresh}>Refresh files</button>
                  </div>
                ) : filteredFiles.length > 0 ? (
                  <>
                    <div className="file-grid">
                      {filteredFiles.map((file, index) => {
                        const sourceEmail = file.accountEmail;
                        const canTransfer = Boolean(
                          sourceEmail && ownedAccountEmails.has(sourceEmail.toLowerCase()) &&
                          (!file.ownerEmail || file.ownerEmail.toLowerCase() === sourceEmail.toLowerCase())
                        );
                        return (
                          <FileCard
                            key={file.id}
                            file={file}
                            index={index}
                            selected={selectedFileIds.has(file.id)}
                            canTransfer={canTransfer}
                            onToggleSelect={(selected) => onToggleFile(file, selected)}
                            onOpen={() => openFile(file)}
                          />
                        );
                      })}
                    </div>
                    {hasMore && (
                      <div className="load-more-wrap">
                        {loadMoreError && <p className="account-health expired" role="alert">{loadMoreError}</p>}
                        <button type="button" className="btn-ghost load-more-button" onClick={onLoadMore} disabled={isLoadingMore}>
                          {isLoadingMore ? 'Loading more files…' : 'Load more files'}
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="empty-state">
                    {searchQuery.trim()
                      ? 'No files match that search. Try a different name or clear your search.'
                      : activeCategory !== 'all'
                        ? `No ${activeCategory} in this view.`
                        : viewMode === 'shared'
                          ? 'Files shared with your connected drives will appear here.'
                          : 'No files in this view yet.'}
                    {hasMore && (
                      <button type="button" className="btn-ghost load-more-button" onClick={onLoadMore} disabled={isLoadingMore}>
                        {isLoadingMore ? 'Loading more files…' : 'Load more files'}
                      </button>
                    )}
                  </div>
                )}

              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
