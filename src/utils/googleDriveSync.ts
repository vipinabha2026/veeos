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

const VAULT_SHEET_NAME = 'VeeOS_Vault';
const LEGACY_VAULT_SHEET_NAME = 'VeeOS_Vault_Documents_Index';

export interface SheetVaultCredentialRow {
  id: string;
  platform: string;
  category: string;
  username: string;
  password: string;
  url?: string;
  notes?: string;
}

export interface SheetVaultDocumentRow {
  id: string;
  title: string;
  category: string;
  fileName?: string;
  driveWebViewLink?: string;
  expiryOrRenewal?: string;
  notes?: string;
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      // skip CR
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
  }
  return rows;
}

async function findDriveFileInFolder(
  accessToken: string,
  folderId: string,
  exactName: string
): Promise<{ id: string; webViewLink?: string } | null> {
  const q = encodeURIComponent(
    `name='${exactName.replace(/'/g, "\\'")}' and '${folderId}' in parents and trashed=false`
  );
  const resp = await fetch(
    `${DRIVE_FILES_API}?q=${q}&fields=files(id,name,webViewLink)&orderBy=modifiedTime desc&spaces=drive`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!resp.ok) return null;
  const data = (await resp.json()) as {
    files?: Array<{ id: string; webViewLink?: string }>;
  };
  return data.files?.[0] ?? null;
}

async function findOrReuseVaultSheet(
  accessToken: string,
  folderId: string
): Promise<{ id: string; webViewLink?: string } | null> {
  const primary = await findDriveFileInFolder(accessToken, folderId, VAULT_SHEET_NAME);
  if (primary) return primary;
  const legacy = await findDriveFileInFolder(accessToken, folderId, LEGACY_VAULT_SHEET_NAME);
  if (legacy) {
    // Rename legacy sheet to VeeOS_Vault so there is only ever ONE sheet
    await fetch(`${DRIVE_FILES_API}/${encodeURIComponent(legacy.id)}?fields=id,webViewLink`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: VAULT_SHEET_NAME }),
    }).catch(() => {});
    return legacy;
  }
  return null;
}

let vaultSheetSyncLock: Promise<unknown> | null = null;

export async function syncVaultToSingleGoogleSheet(params: {
  accessToken: string;
  folderId?: string;
  credentials?: SheetVaultCredentialRow[];
  vaultDocs: SheetVaultDocumentRow[];
}): Promise<{
  folderId: string;
  sheetId: string;
  sheetUrl?: string;
  updatedAt: string;
}> {
  const run = async () => {
    const folderId = await ensureVeeOSDriveFolder(params.accessToken, params.folderId);
    const updatedAt = new Date().toISOString();

    const existingSheet = await findOrReuseVaultSheet(params.accessToken, folderId);

    // If credentials weren't passed (e.g. vault is locked), preserve existing Credential rows in the sheet
    let credRowsToWrite: SheetVaultCredentialRow[] = params.credentials ?? [];
    if (!params.credentials && existingSheet) {
      const pulled = await pullVaultFromSingleGoogleSheet({
        accessToken: params.accessToken,
        folderId,
      }).catch(() => null);
      if (pulled?.credentials?.length) {
        credRowsToWrite = pulled.credentials;
      }
    }

    const csvEscape = (v?: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = [
      'Type',
      'ID',
      'Title / Platform',
      'Category',
      'Username / Login ID',
      'Password / Secret',
      'URL / Drive Link',
      'Expiry / Renewal',
      'Notes',
    ].join(',');

    const credCsvLines = credRowsToWrite.map((c) =>
      [
        csvEscape('Credential'),
        csvEscape(c.id),
        csvEscape(c.platform),
        csvEscape(c.category),
        csvEscape(c.username),
        csvEscape(c.password),
        csvEscape(c.url),
        csvEscape(''),
        csvEscape(c.notes),
      ].join(',')
    );

    const docCsvLines = params.vaultDocs.map((d) =>
      [
        csvEscape('Document'),
        csvEscape(d.id),
        csvEscape(d.title),
        csvEscape(d.category),
        csvEscape(d.fileName),
        csvEscape(''),
        csvEscape(d.driveWebViewLink),
        csvEscape(d.expiryOrRenewal),
        csvEscape(d.notes),
      ].join(',')
    );

    const csvContent = [header, ...credCsvLines, ...docCsvLines].join('\n');

    if (existingSheet) {
      const resp = await fetch(
        `${DRIVE_UPLOAD_API}/${encodeURIComponent(existingSheet.id)}?uploadType=media&fields=id,webViewLink`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${params.accessToken}`,
            'Content-Type': 'text/csv',
          },
          body: csvContent,
        }
      );
      if (!resp.ok) {
        throw new Error(await parseDriveError(resp, 'Failed to update VeeOS_Vault Google Sheet'));
      }
      const updated = (await resp.json()) as { id: string; webViewLink?: string };
      return {
        folderId,
        sheetId: updated.id,
        sheetUrl: updated.webViewLink ?? existingSheet.webViewLink,
        updatedAt,
      };
    }

    const boundary = `veeos_sheet_${Date.now().toString(36)}`;
    const metadata = JSON.stringify({
      name: VAULT_SHEET_NAME,
      mimeType: 'application/vnd.google-apps.spreadsheet',
      parents: [folderId],
    });
    const body = new Blob(
      [
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
        metadata,
        `\r\n--${boundary}\r\nContent-Type: text/csv\r\n\r\n`,
        csvContent,
        `\r\n--${boundary}--`,
      ],
      { type: `multipart/related; boundary=${boundary}` }
    );

    const resp = await fetch(
      `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,webViewLink`,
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
      throw new Error(await parseDriveError(resp, 'Failed to create VeeOS_Vault Google Sheet'));
    }
    const created = (await resp.json()) as { id: string; webViewLink?: string };
    return {
      folderId,
      sheetId: created.id,
      sheetUrl: created.webViewLink,
      updatedAt,
    };
  };

  if (vaultSheetSyncLock) {
    await vaultSheetSyncLock.catch(() => {});
  }
  const p = run();
  vaultSheetSyncLock = p;
  try {
    return await p;
  } finally {
    if (vaultSheetSyncLock === p) {
      vaultSheetSyncLock = null;
    }
  }
}

export async function pullVaultFromSingleGoogleSheet(params: {
  accessToken: string;
  folderId?: string;
}): Promise<{
  folderId: string;
  sheetId?: string;
  sheetUrl?: string;
  credentials: SheetVaultCredentialRow[];
  documents: SheetVaultDocumentRow[];
}> {
  const folderId = await ensureVeeOSDriveFolder(params.accessToken, params.folderId);
  const existing = await findOrReuseVaultSheet(params.accessToken, folderId);
  if (!existing) {
    return { folderId, credentials: [], documents: [] };
  }

  const resp = await fetch(
    `${DRIVE_FILES_API}/${encodeURIComponent(existing.id)}/export?mimeType=text/csv`,
    { headers: { Authorization: `Bearer ${params.accessToken}` } }
  );
  if (!resp.ok) {
    throw new Error(await parseDriveError(resp, 'Failed to read VeeOS_Vault Google Sheet'));
  }
  const csvText = await resp.text();
  const rows = parseCsvRows(csvText);
  if (rows.length <= 1) {
    return {
      folderId,
      sheetId: existing.id,
      sheetUrl: existing.webViewLink,
      credentials: [],
      documents: [],
    };
  }

  const credentials: SheetVaultCredentialRow[] = [];
  const documents: SheetVaultDocumentRow[] = [];

  for (let i = 1; i < rows.length; i++) {
    const [
      typeRaw = '',
      idRaw = '',
      titleOrPlatform = '',
      category = '',
      usernameOrFile = '',
      password = '',
      urlOrLink = '',
      expiry = '',
      notes = '',
    ] = rows[i];
    const kind = typeRaw.trim().toLowerCase();
    if (!titleOrPlatform.trim()) continue;

    if (kind === 'document' || kind === 'doc') {
      documents.push({
        id: idRaw.trim() || `doc-sheet-${i}`,
        title: titleOrPlatform.trim(),
        category: category.trim() || 'Other',
        fileName: usernameOrFile.trim() || undefined,
        driveWebViewLink: urlOrLink.trim() || undefined,
        expiryOrRenewal: expiry.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    } else {
      credentials.push({
        id: idRaw.trim() || `cred-sheet-${i}`,
        platform: titleOrPlatform.trim(),
        category: category.trim() || 'Business & SaaS',
        username: usernameOrFile.trim(),
        password,
        url: urlOrLink.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    }
  }

  return {
    folderId,
    sheetId: existing.id,
    sheetUrl: existing.webViewLink,
    credentials,
    documents,
  };
}
