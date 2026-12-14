import { getVaultFile, saveVaultFile, type StoredVaultFile } from './indexedDbFiles';
import { downloadFileFromSupabaseCloud } from './supabaseFiles';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const DEFAULT_FOLDER_NAME = 'VeeOS Files';

export function getDriveFolderUrl(folderId?: string): string | undefined {
  return folderId
    ? `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`
    : undefined;
}

export interface DriveUploadResult {
  driveFileId: string;
  driveWebViewLink?: string;
  folderId: string;
}

export interface ResolveCachedFileResult {
  dataUrl?: string;
  source: 'indexeddb' | 'supabase' | 'drive' | 'missing';
  needsGoogleAuth?: boolean;
  error?: string;
}

function dataUrlToBlob(dataUrl: string, fallbackMime = 'application/octet-stream'): Blob {
  const match = /^data:([^;,]+)?(?:;base64)?,(.*)$/s.exec(dataUrl);
  if (!match) {
    return new Blob([dataUrl], { type: fallbackMime });
  }
  const mime = match[1] || fallbackMime;
  const isBase64 = dataUrl.slice(0, dataUrl.indexOf(',')).includes(';base64');
  const payload = match[2] ?? '';
  if (!isBase64) {
    return new Blob([decodeURIComponent(payload)], { type: mime });
  }
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read Drive blob'));
    reader.readAsDataURL(blob);
  });
}

async function parseDriveError(resp: Response, fallback: string): Promise<string> {
  try {
    const json = (await resp.json()) as { error?: { message?: string } };
    if (json?.error?.message) return json.error.message;
  } catch {
    // ignore JSON parse errors
  }
  return `${fallback} (HTTP ${resp.status})`;
}

export async function ensureVeeOSDriveFolder(
  accessToken: string,
  existingFolderId?: string
): Promise<string> {
  const headers = { Authorization: `Bearer ${accessToken}` };

  if (existingFolderId) {
    const checkResp = await fetch(
      `${DRIVE_FILES_API}/${encodeURIComponent(existingFolderId)}?fields=id,trashed`,
      { headers }
    );
    if (checkResp.ok) {
      const checkJson = (await checkResp.json()) as { id?: string; trashed?: boolean };
      if (checkJson.id && !checkJson.trashed) {
        return checkJson.id;
      }
    }
  }

  const query = encodeURIComponent(
    `name = '${DEFAULT_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchResp = await fetch(
    `${DRIVE_FILES_API}?q=${query}&fields=files(id,name)&pageSize=1`,
    { headers }
  );
  if (searchResp.ok) {
    const searchJson = (await searchResp.json()) as {
      files?: { id: string; name: string }[];
    };
    const found = searchJson.files?.[0];
    if (found?.id) return found.id;
  }

  const createResp = await fetch(`${DRIVE_FILES_API}?fields=id`, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: DEFAULT_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createResp.ok) {
    throw new Error(
      await parseDriveError(createResp, 'Could not create VeeOS Files folder in Google Drive')
    );
  }
  const created = (await createResp.json()) as { id: string };
  return created.id;
}

export async function uploadFileToDrive(params: {
  accessToken: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  folderId?: string;
}): Promise<DriveUploadResult> {
  const folderId = await ensureVeeOSDriveFolder(params.accessToken, params.folderId);
  const blob = dataUrlToBlob(params.dataUrl, params.mimeType || 'application/octet-stream');
  const boundary = `veeos_boundary_${Date.now().toString(36)}`;

  const metadataPart = JSON.stringify({
    name: params.fileName,
    mimeType: params.mimeType || blob.type || 'application/octet-stream',
    parents: [folderId],
  });

  const body = new Blob(
    [
      `--${boundary}\r\n`,
      'Content-Type: application/json; charset=UTF-8\r\n\r\n',
      metadataPart,
      `\r\n--${boundary}\r\n`,
      `Content-Type: ${params.mimeType || blob.type || 'application/octet-stream'}\r\n\r\n`,
      blob,
      `\r\n--${boundary}--`,
    ],
    { type: `multipart/related; boundary=${boundary}` }
  );

  const resp = await fetch(
    `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,mimeType,size,webViewLink`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  if (!resp.ok) {
    throw new Error(await parseDriveError(resp, 'Google Drive upload failed'));
  }

  const uploaded = (await resp.json()) as {
    id: string;
    webViewLink?: string;
  };

  return {
    driveFileId: uploaded.id,
    driveWebViewLink: uploaded.webViewLink,
    folderId,
  };
}

export async function downloadDriveFileAsDataUrl(
  accessToken: string,
  driveFileId: string
): Promise<{ dataUrl: string; sizeBytes: number; mimeType: string }> {
  const resp = await fetch(
    `${DRIVE_FILES_API}/${encodeURIComponent(driveFileId)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!resp.ok) {
    throw new Error(await parseDriveError(resp, 'Google Drive download failed'));
  }
  const blob = await resp.blob();
  const dataUrl = await blobToDataUrl(blob);
  return {
    dataUrl,
    sizeBytes: blob.size,
    mimeType: blob.type || 'application/octet-stream',
  };
}

export async function deleteFileFromDrive(
  accessToken: string,
  driveFileId: string
): Promise<void> {
  const resp = await fetch(
    `${DRIVE_FILES_API}/${encodeURIComponent(driveFileId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!resp.ok && resp.status !== 404) {
    throw new Error(await parseDriveError(resp, 'Google Drive delete failed'));
  }
}

export async function resolveFileWithCache(params: {
  storageId?: string;
  fileName: string;
  fileType: string;
  inlineDataUrl?: string;
  driveFileId?: string;
  googleAccessToken: string | null;
  userId?: string;
}): Promise<ResolveCachedFileResult> {
  if (params.inlineDataUrl) {
    if (params.storageId) {
      void saveVaultFile({
        id: params.storageId,
        fileName: params.fileName,
        fileType: params.fileType || 'application/octet-stream',
        dataUrl: params.inlineDataUrl,
        sizeBytes: params.inlineDataUrl.length,
        savedAt: new Date().toISOString(),
      }).catch(() => {});
    }
    return { dataUrl: params.inlineDataUrl, source: 'indexeddb' };
  }

  if (params.storageId) {
    try {
      const cached = await getVaultFile(params.storageId);
      if (cached?.dataUrl) {
        return { dataUrl: cached.dataUrl, source: 'indexeddb' };
      }
    } catch {
      // ignore IndexedDB read error and try cloud backups
    }

    // Try Supabase cloud files (`veeos-files` bucket or `user_files` table)
    if (params.userId) {
      const cloudUrl = await downloadFileFromSupabaseCloud(
        params.userId,
        params.storageId,
        { fileName: params.fileName, fileType: params.fileType }
      );
      if (cloudUrl) {
        return { dataUrl: cloudUrl, source: 'supabase' };
      }
    }
  }

  if (!params.driveFileId) {
    return { source: 'missing' };
  }

  if (!params.googleAccessToken) {
    return { source: 'missing', needsGoogleAuth: true };
  }

  try {
    const downloaded = await downloadDriveFileAsDataUrl(
      params.googleAccessToken,
      params.driveFileId
    );
    if (params.storageId && downloaded.dataUrl) {
      const cacheRecord: StoredVaultFile = {
        id: params.storageId,
        fileName: params.fileName,
        fileType: params.fileType || downloaded.mimeType,
        dataUrl: downloaded.dataUrl,
        sizeBytes: downloaded.sizeBytes,
        savedAt: new Date().toISOString(),
      };
      await saveVaultFile(cacheRecord).catch(() => {});
    }
    return { dataUrl: downloaded.dataUrl, source: 'drive' };
  } catch (err) {
    return {
      source: 'missing',
      error: err instanceof Error ? err.message : 'Failed to load file from Google Drive',
    };
  }
}
