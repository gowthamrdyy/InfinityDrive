'use client';

/* eslint-disable @next/next/no-img-element -- Google Drive returns per-file thumbnail URLs that should load directly in the browser. */

import {
  Archive,
  AudioLines,
  File,
  FileCode2,
  FileText,
  Folder,
  Image as ImageIcon,
  Presentation,
  Sheet,
  Video,
} from 'lucide-react';
import { formatBytes, formatDate, isFolder } from '@/lib/utils';
import type { DriveFile } from '@/types';

interface FileCardProps {
  file: DriveFile;
  selected: boolean;
  canTransfer: boolean;
  onToggleSelect: (selected: boolean) => void;
  onOpen: () => void;
  index: number;
}

function FileTypeIcon({ mimeType }: { mimeType: string }) {
  const size = 24;
  const props = { size, strokeWidth: 1.75 };
  if (isFolder(mimeType)) return <Folder {...props} />;
  if (mimeType.startsWith('image/')) return <ImageIcon {...props} />;
  if (mimeType.startsWith('video/')) return <Video {...props} />;
  if (mimeType.startsWith('audio/')) return <AudioLines {...props} />;
  if (mimeType.includes('spreadsheet')) return <Sheet {...props} />;
  if (mimeType.includes('presentation')) return <Presentation {...props} />;
  if (mimeType.includes('pdf') || mimeType.includes('document')) return <FileText {...props} />;
  if (mimeType.includes('zip') || mimeType.includes('compressed')) return <Archive {...props} />;
  if (mimeType.includes('text') || mimeType.includes('json')) return <FileCode2 {...props} />;
  return <File {...props} />;
}

export function FileCard({ file, selected, canTransfer, onToggleSelect, onOpen, index }: FileCardProps) {
  const folder = isFolder(file.mimeType);
  const accountLabel = file.accountEmail || file.ownerEmail || 'Connected drive';
  const details = folder
    ? 'Folder'
    : [file.mimeType.split('/').pop()?.replaceAll('-', ' '), formatBytes(file.size)]
      .filter(Boolean)
      .join(' · ');

  return (
    <article
      className={`file-card${selected ? ' selected' : ''}`}
      style={{ animationDelay: `${Math.min(index * 35, 280)}ms` }}
    >
      <div className="file-card-top">
        <button
          type="button"
          className="file-thumb"
          onClick={onOpen}
          aria-label={folder ? `Open folder ${file.name}` : `Open ${file.name} in Google Drive`}
        >
          {file.thumbnailLink && !folder ? (
            <img src={file.thumbnailLink} alt="" referrerPolicy="no-referrer" />
          ) : (
            <FileTypeIcon mimeType={file.mimeType} />
          )}
        </button>
        <input
          type="checkbox"
          className="file-check"
          checked={selected}
          disabled={!canTransfer || folder}
          onChange={(event) => onToggleSelect(event.target.checked)}
          aria-label={folder
            ? `Open ${file.name} to browse its contents; folders cannot be moved yet`
            : canTransfer ? `Select ${file.name} to move` : `${file.name} cannot be moved from this account`}
          title={folder
            ? 'Open this folder and select the files inside it to move them.'
            : !canTransfer ? 'Only files owned by a connected drive can be moved.' : undefined}
        />
      </div>

      <button type="button" className="file-info" onClick={onOpen}>
        <span className="file-name" title={file.name}>{file.name}</span>
        <span className="file-sub" title={details}>{details}</span>
      </button>

      <div className="file-foot">
        <span className={`account-chip${accountLabel === file.ownerEmail ? '' : ' personal'}`} title={accountLabel}>
          <span className="account-chip-dot" />
          <span className="account-chip-name">{accountLabel}</span>
        </span>
        <span className="file-size" title={file.modifiedTime || undefined}>
          {formatDate(file.modifiedTime)}
        </span>
      </div>
    </article>
  );
}
