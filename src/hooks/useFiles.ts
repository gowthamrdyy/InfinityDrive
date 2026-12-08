'use client';

import useSWR from 'swr';
import { useCallback, useState } from 'react';
import type { BreadcrumbItem, DriveFile, DriveFilesPage } from '@/types';

const fetcher = async (url: string): Promise<DriveFilesPage> => {
  const response = await fetch(url);
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error || 'Could not load files. Try refreshing.');
  }
  return body as DriveFilesPage;
};

interface ExtraPageState {
  url: string;
  files: DriveFile[];
  nextCursor?: string;
  partialErrors: string[];
}

type FileViewMode = 'folders' | 'all' | 'recent' | 'shared' | 'profile' | 'linked';

export function useFiles(searchTerm = '') {
  const [currentFolderId, setCurrentFolderId] = useState<string | undefined>();
  const [viewMode, setViewMode] = useState<FileViewMode>('all');
  const [linkedAccountId, setLinkedAccountId] = useState<string | undefined>();
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([
    { id: 'all', name: 'All files' },
  ]);
  const [extraPage, setExtraPage] = useState<ExtraPageState>({
    url: '',
    files: [],
    partialErrors: [],
  });
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  let url: string | null = '/api/drive/files';
  const params = new URLSearchParams();

  if (viewMode === 'profile') {
    url = null;
  } else if (viewMode === 'all') {
    params.set('folderId', 'all');
    params.set('combine', 'true');
  } else if (viewMode === 'recent') {
    params.set('folderId', 'all');
    params.set('combine', 'true');
    params.set('recent', 'true');
  } else if (viewMode === 'shared') {
    params.set('folderId', 'shared');
    params.set('combine', 'true');
  } else {
    if (currentFolderId) params.set('folderId', currentFolderId);
    if (linkedAccountId) params.set('linkedAccountId', linkedAccountId);
  }

  if (searchTerm.trim()) params.set('search', searchTerm.trim());

  if (url) url = `${url}?${params.toString()}`;

  const { data, error, isLoading, mutate } = useSWR<DriveFilesPage>(url, fetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 5000,
  });

  const extra = extraPage.url === url ? extraPage : null;
  const filesById = new Map<string, DriveFile>();
  for (const file of [...(data?.files || []), ...(extra?.files || [])]) {
    const existing = filesById.get(file.id);
    if (!existing || (!existing.ownerEmail && file.ownerEmail)) {
      filesById.set(file.id, file);
    }
  }

  const files = Array.from(filesById.values());
  if (viewMode === 'recent') {
    files.sort((a, b) => Date.parse(b.modifiedTime || '') - Date.parse(a.modifiedTime || ''));
  }

  const nextCursor = extra ? extra.nextCursor : data?.nextCursor;
  const partialErrors = Array.from(new Set([
    ...(data?.partialErrors || []),
    ...(extra?.partialErrors || []),
  ]));

  const navigateToFolder = useCallback((folderId: string, folderName: string) => {
    setViewMode(linkedAccountId ? 'linked' : 'folders');
    setCurrentFolderId(folderId);
    setBreadcrumbs((previous) => [...previous, { id: folderId, name: folderName }]);
  }, [linkedAccountId]);

  const openFolder = useCallback((
    folderId: string,
    folderName: string,
    accountEmail: string,
    primaryEmail: string
  ) => {
    const linkedId = accountEmail.toLowerCase() !== primaryEmail.toLowerCase() ? accountEmail : undefined;
    setLinkedAccountId(linkedId);
    setViewMode(linkedId ? 'linked' : 'folders');
    setCurrentFolderId(folderId);
    setBreadcrumbs([
      { id: 'root', name: linkedId ? accountEmail : 'My Drive' },
      { id: folderId, name: folderName },
    ]);
    setExtraPage({ url: '', files: [], partialErrors: [] });
  }, []);

  const navigateToBreadcrumb = useCallback((index: number) => {
    setViewMode(linkedAccountId ? 'linked' : 'folders');
    const target = breadcrumbs[index];
    if (!target) return;
    setCurrentFolderId(target.id === 'root' ? undefined : target.id);
    setBreadcrumbs(breadcrumbs.slice(0, index + 1));
  }, [breadcrumbs, linkedAccountId]);

  const goBack = useCallback(() => {
    if (viewMode === 'profile') {
      setViewMode('all');
      return;
    }
    if (breadcrumbs.length <= 1) return;
    const newBreadcrumbs = breadcrumbs.slice(0, -1);
    const parent = newBreadcrumbs[newBreadcrumbs.length - 1];
    setBreadcrumbs(newBreadcrumbs);
    setCurrentFolderId(parent.id === 'root' ? undefined : parent.id);
    setViewMode(linkedAccountId ? 'linked' : 'folders');
  }, [breadcrumbs, linkedAccountId, viewMode]);

  const clearNavigation = useCallback(() => {
    setCurrentFolderId(undefined);
    setLinkedAccountId(undefined);
    setExtraPage({ url: '', files: [], partialErrors: [] });
    setLoadMoreError(null);
  }, []);

  const showAllFiles = useCallback(() => {
    clearNavigation();
    setViewMode('all');
    setBreadcrumbs([{ id: 'all', name: 'All files' }]);
  }, [clearNavigation]);

  const showHome = useCallback(() => {
    clearNavigation();
    setViewMode('folders');
    setBreadcrumbs([{ id: 'root', name: 'My Drive' }]);
  }, [clearNavigation]);

  const showRecentFiles = useCallback(() => {
    clearNavigation();
    setViewMode('recent');
    setBreadcrumbs([{ id: 'recent', name: 'Recent' }]);
  }, [clearNavigation]);

  const showSharedFiles = useCallback(() => {
    clearNavigation();
    setViewMode('shared');
    setBreadcrumbs([{ id: 'shared', name: 'Shared with me' }]);
  }, [clearNavigation]);

  const showProfile = useCallback(() => {
    clearNavigation();
    setViewMode('profile');
    setBreadcrumbs([{ id: 'profile', name: 'Account settings' }]);
  }, [clearNavigation]);

  const viewLinkedAccount = useCallback((email: string) => {
    clearNavigation();
    setViewMode('linked');
    setLinkedAccountId(email);
    setBreadcrumbs([{ id: 'root', name: email }]);
  }, [clearNavigation]);

  const loadMore = useCallback(async () => {
    if (!url || !nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    setLoadMoreError(null);
    try {
      const pageUrl = new URL(url, window.location.origin);
      pageUrl.searchParams.set('cursor', nextCursor);
      const nextPage = await fetcher(`${pageUrl.pathname}${pageUrl.search}`);
      setExtraPage((previous) => ({
        url,
        files: [...(previous.url === url ? previous.files : []), ...nextPage.files],
        nextCursor: nextPage.nextCursor,
        partialErrors: Array.from(new Set([
          ...(previous.url === url ? previous.partialErrors : []),
          ...(nextPage.partialErrors || []),
        ])),
      }));
    } catch (loadError) {
      setLoadMoreError(loadError instanceof Error ? loadError.message : 'Could not load more files.');
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, nextCursor, url]);

  const refresh = useCallback(async () => {
    setExtraPage({ url: '', files: [], partialErrors: [] });
    setLoadMoreError(null);
    await mutate();
  }, [mutate]);

  return {
    files,
    isLoading,
    error,
    breadcrumbs,
    viewMode,
    navigateToFolder,
    openFolder,
    navigateToBreadcrumb,
    goBack,
    showAllFiles,
    showHome,
    showRecentFiles,
    showSharedFiles,
    showProfile,
    viewLinkedAccount,
    linkedAccountId,
    partialErrors,
    hasMore: Boolean(nextCursor),
    isLoadingMore,
    loadMoreError,
    loadMore,
    refresh,
  };
}
