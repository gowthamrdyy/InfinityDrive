// ============================================
// InfinityDrive — Transfer Engine
// ============================================
// Core copy-then-delete transfer pipeline with recursive folder support.
// Each file is processed independently — one failure doesn't abort the batch.

import type { drive_v3 } from 'googleapis';
import type { TransferResult } from '@/types';
import {
  shareFile,
  deleteFilePermission,
  copyFile,
  deleteFile,
  createFolder,
  listFolderChildren,
  getFileMetadata,
} from './google-drive';

const FOLDER_MIME = 'application/vnd.google-apps.folder';

interface TransferParams {
  sourceDrive: drive_v3.Drive;
  destinationDrive: drive_v3.Drive;
  destinationEmail: string;
  fileIds: string[];
}

/**
 * Executes the Share→Copy→Delete transfer pipeline for a batch of files.
 * 
 * For each file:
 * 1. Grant the destination temporary reader access when needed.
 * 2. Copy the file into the destination account.
 * 3. Remove temporary access and delete the original from the source.
 * 
 * Folders are handled recursively — their structure is recreated
 * in the secondary account before children are transferred.
 */
export async function executeTransfer(
  params: TransferParams
): Promise<TransferResult[]> {
  const { sourceDrive, destinationDrive, destinationEmail, fileIds } = params;
  const results: TransferResult[] = [];

  for (const fileId of fileIds) {
    try {
      // Get file metadata to determine type
      const fileMeta = await getFileMetadata(sourceDrive, fileId);

      if (fileMeta.mimeType === FOLDER_MIME) {
        // Recursive folder transfer
        const folderResults = await transferFolder(
          sourceDrive,
          destinationDrive,
          destinationEmail,
          fileId,
          fileMeta.name
        );
        results.push(...folderResults);
      } else {
        // Single file transfer
        const result = await transferSingleFile(
          sourceDrive,
          destinationDrive,
          destinationEmail,
          fileId,
          fileMeta.name
        );
        results.push(result);
      }
    } catch (error) {
      // Catch-all for unexpected errors on a specific file
      results.push({
        fileId,
        fileName: fileId, // We might not have the name if metadata fetch failed
        status: 'FAILED',
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return results;
}

/**
 * Transfers a single file using the Share→Copy→Delete pipeline.
 */
async function transferSingleFile(
  sourceDrive: drive_v3.Drive,
  destinationDrive: drive_v3.Drive,
  destinationEmail: string,
  fileId: string,
  fileName: string,
  destinationFolderId?: string
): Promise<TransferResult> {
  let newFileId: string | undefined;
  let permissionId: string | undefined;
  try {
    // Step 1: Grant temporary read access if the destination cannot already access the file.
    console.log(`[Transfer] Preparing access for "${fileName}" in ${destinationEmail}...`);
    permissionId = await shareFile(sourceDrive, fileId, destinationEmail);

    // Step 2: Copy the file into the destination account.
    console.log(`[Transfer] Copying "${fileName}" to destination drive...`);
    newFileId = await copyFile(
      destinationDrive,
      fileId,
      fileName,
      destinationFolderId
    );

    if (permissionId) {
      try {
        await deleteFilePermission(sourceDrive, fileId, permissionId);
        permissionId = undefined;
      } catch (error) {
        console.warn(`[Transfer] Could not remove temporary access to "${fileName}":`, error);
      }
    }

    // Step 3: Delete the original only after the destination copy exists.
    console.log(`[Transfer] Deleting original "${fileName}" from source drive...`);
    await deleteFile(sourceDrive, fileId);

    console.log(`[Transfer] ✓ Successfully transferred "${fileName}"`);
    return {
      fileId,
      fileName,
      status: 'SUCCESS',
      newFileId,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error(`[Transfer] ✗ Failed to transfer "${fileName}":`, errorMsg);
    if (permissionId && !newFileId) {
      try {
        await deleteFilePermission(sourceDrive, fileId, permissionId);
      } catch (cleanupError) {
        console.warn(`[Transfer] Could not remove temporary access to "${fileName}":`, cleanupError);
      }
    }
    return {
      fileId,
      fileName,
      status: 'FAILED',
      error: errorMsg,
      newFileId,
    };
  }
}

/**
 * Recursively transfers a folder and all its contents.
 * 
 * 1. Creates the folder structure in the secondary account
 * 2. Recursively transfers all children (files and subfolders)
 * 3. Deletes the original folder from the source drive.
 */
async function transferFolder(
  sourceDrive: drive_v3.Drive,
  destinationDrive: drive_v3.Drive,
  destinationEmail: string,
  folderId: string,
  folderName: string,
  destinationParentId?: string
): Promise<TransferResult[]> {
  const results: TransferResult[] = [];

  try {
    // Step 1: Create the folder in the destination account.
    console.log(`[Transfer] Creating folder "${folderName}" in destination...`);
    const newFolderId = await createFolder(
      destinationDrive,
      folderName,
      destinationParentId
    );

    // Step 2: List all children of the original folder
    const children = await listFolderChildren(sourceDrive, folderId);
    console.log(
      `[Transfer] Found ${children.length} items in "${folderName}"`
    );

    // Step 3: Process each child
    for (const child of children) {
      if (child.mimeType === FOLDER_MIME) {
        // Recurse into subfolder
        const subResults = await transferFolder(
          sourceDrive,
          destinationDrive,
          destinationEmail,
          child.id,
          child.name,
          newFolderId
        );
        results.push(...subResults);
      } else {
        // Transfer individual file into the new folder
        const result = await transferSingleFile(
          sourceDrive,
          destinationDrive,
          destinationEmail,
          child.id,
          child.name,
          newFolderId
        );
        results.push(result);
      }
    }

    // Keep the original folder if any child failed so that no data is lost.
    const failedChildren = results.filter((result) => result.status === 'FAILED');
    if (failedChildren.length > 0) {
      results.push({
        fileId: folderId,
        fileName: `📁 ${folderName}`,
        status: 'FAILED',
        error: `${failedChildren.length} item(s) could not be moved. The source folder was kept.`,
      });
      return results;
    }

    // Step 4: Delete the original folder only after every child was copied.
    console.log(
      `[Transfer] Deleting original folder "${folderName}" from source...`
    );
    await deleteFile(sourceDrive, folderId);

    // Record the folder itself as successfully transferred
    results.push({
      fileId: folderId,
      fileName: `📁 ${folderName}`,
      status: 'SUCCESS',
      newFileId: newFolderId,
    });
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error(
      `[Transfer] ✗ Failed to transfer folder "${folderName}":`,
      errorMsg
    );
    results.push({
      fileId: folderId,
      fileName: `📁 ${folderName}`,
      status: 'FAILED',
      error: errorMsg,
    });
  }

  return results;
}
