'use client';

import { useEffect } from 'react';
import { ArrowRight, CheckCircle2, X, XCircle } from 'lucide-react';
import type { DriveFile, TransferResponse, TransferState } from '@/types';

interface TransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedFiles: DriveFile[];
  destinationEmail: string;
  transferState: TransferState;
  transferResults: TransferResponse | null;
  transferError: string | null;
  onTransfer: () => void;
}

export function TransferModal({
  isOpen,
  onClose,
  selectedFiles,
  destinationEmail,
  transferState,
  transferResults,
  transferError,
  onTransfer,
}: TransferModalProps) {
  const isTransferring = transferState === 'transferring';
  const isComplete = transferState === 'success';
  const hasError = transferState === 'error';

  useEffect(() => {
    if (!isOpen || isTransferring) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isTransferring, onClose]);

  if (!isOpen) return null;

  const fileCount = selectedFiles.length;
  const sources = Array.from(new Set(selectedFiles.map((file) => file.accountEmail || file.ownerEmail).filter(Boolean)));
  const failures = transferResults?.results.filter((result) => result.status === 'FAILED') || [];

  return (
    <div
      className="modal-backdrop open"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isTransferring) onClose();
      }}
    >
      <section className="modal transfer-modal" role="dialog" aria-modal="true" aria-labelledby="transfer-title">
        <div className="modal-heading">
          <div>
            <h2 className="modal-title" id="transfer-title">
              {isTransferring ? 'Moving files…' : isComplete ? 'Move complete' : hasError ? 'Move needs attention' : 'Review file move'}
            </h2>
            {!isTransferring && !isComplete && !hasError && (
              <p className="modal-sub">Check the destination and what will happen to the originals.</p>
            )}
          </div>
          {!isTransferring && (
            <button type="button" className="modal-close" onClick={onClose} aria-label="Close transfer review">
              <X size={18} />
            </button>
          )}
        </div>

        {!isTransferring && !isComplete && !hasError && (
          <>
            <div className="transfer-review">
              <div className="review-row">
                <span>Selected</span>
                <strong>{fileCount} file{fileCount === 1 ? '' : 's'}</strong>
              </div>
              <div className="review-row">
                <span>From</span>
                <strong className="review-value">{sources.length === 1 ? sources[0] : `${sources.length} connected drives`}</strong>
              </div>
              <div className="review-row">
                <span>To</span>
                <strong className="review-value">{destinationEmail}</strong>
              </div>
            </div>

            <p className="transfer-notice">
              InfinityDrive copies each item first, then permanently deletes the original from its source drive. If copying fails, the original stays put. If deleting the original fails after a copy, both copies may remain. Folder moves can also be partial when an item fails.
            </p>

            <ul className="transfer-file-list" aria-label="Selected files">
              {selectedFiles.slice(0, 4).map((file) => <li key={file.id} title={file.name}>{file.name}</li>)}
              {selectedFiles.length > 4 && <li>and {selectedFiles.length - 4} more</li>}
            </ul>

            <div className="modal-actions">
              <button type="button" className="btn-ghost" onClick={onClose}>Go back</button>
              <button type="button" className="btn-transfer" onClick={onTransfer} disabled={fileCount === 0 || !destinationEmail}>
                Move permanently <ArrowRight size={15} />
              </button>
            </div>
          </>
        )}

        {isTransferring && (
          <div className="transfer-state" role="status" aria-live="polite">
            <span className="transfer-state-mark" aria-hidden="true">↗</span>
            <p>Moving {fileCount} file{fileCount === 1 ? '' : 's'} to {destinationEmail}.</p>
            <span className="account-health">Keep this window open until the move finishes.</span>
          </div>
        )}

        {isComplete && (
          <div className="transfer-state" role="status">
            <CheckCircle2 size={40} strokeWidth={1.5} />
            <p>{transferResults?.totalTransferred || 0} item{transferResults?.totalTransferred === 1 ? '' : 's'} moved successfully.</p>
            <button type="button" className="btn-primary" onClick={onClose}>Done</button>
          </div>
        )}

        {hasError && (
          <div className="transfer-state" role="alert">
            <XCircle size={40} strokeWidth={1.5} />
            <p>{transferError || 'Some items could not be moved.'}</p>
            {transferResults && (
              <p className="account-health">
                {transferResults.totalTransferred} item{transferResults.totalTransferred === 1 ? '' : 's'} moved · {transferResults.totalFailed} failed. Originals for failed items were kept.
              </p>
            )}
            {failures.length > 0 && (
              <ul className="transfer-file-list transfer-failure-list">
                {failures.slice(0, 4).map((failure) => (
                  <li key={failure.fileId} title={failure.error}>
                    {failure.fileName}: {failure.newFileId
                      ? 'A destination copy was created, but the original could not be removed. Check both drives before retrying.'
                      : failure.error}
                  </li>
                ))}
                {failures.length > 4 && <li>and {failures.length - 4} more failures</li>}
              </ul>
            )}
            <button type="button" className="btn-primary" onClick={onClose}>Close</button>
          </div>
        )}
      </section>
    </div>
  );
}
