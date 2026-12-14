import { supabase } from '../lib/supabase';
import { saveVaultFile, type StoredVaultFile } from './indexedDbFiles';

const STORAGE_BUCKET = 'veeos-files';
export const MAX_INLINE_CLOUD_DATA_URL_LEN = 480_000;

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
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file blob'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Downscales large raster images (excluding GIF/SVG) so synced images load fast
 * and fit comfortably within both Supabase table limits and inline cloud fallback.
 */
export async function optimizeFileRecord(
  record: StoredVaultFile,
  maxDimension = 1600
): Promise<StoredVaultFile> {
  const mime = record.fileType.toLowerCase();
  if (
    !mime.startsWith('image/') ||
    mime.includes('gif') ||
    mime.includes('svg') ||
    record.dataUrl.length <= 280_000 ||
    typeof document === 'undefined'
  ) {
    return record;
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = record.dataUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return record;
    ctx.drawImage(img, 0, 0, width, height);

    const outMime = mime === 'image/png' ? 'image/webp' : 'image/jpeg';
    let compressed = canvas.toDataURL(outMime, 0.84);
    if (compressed.length > MAX_INLINE_CLOUD_DATA_URL_LEN) {
      compressed = canvas.toDataURL('image/jpeg', 0.7);
    }

    if (compressed.length < record.dataUrl.length) {
      return {
        ...record,
        dataUrl: compressed,
        fileType: compressed.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg',
        sizeBytes: Math.round((compressed.length * 3) / 4),
      };
    }
  } catch {
    // Fall back to original bytes if canvas compression fails
  }
  return record;
}

export interface SupabaseFileUploadResult {
  cloudSynced: boolean;
  inlineDataUrl?: string;
  error?: string;
}

/**
 * Persists file bytes to Supabase Storage (`veeos-files`) or `public.user_files` table.
 * If neither is provisioned yet on Supabase, falls back to compact `inlineDataUrl`
 * (when under MAX_INLINE_CLOUD_DATA_URL_LEN) so `user_states` still syncs across PCs.
 */
export async function uploadFileToSupabaseCloud(
  userId: string | undefined,
  record: StoredVaultFile
): Promise<SupabaseFileUploadResult> {
  if (!supabase || !userId) {
    return {
      cloudSynced: false,
      inlineDataUrl:
        record.dataUrl.length <= MAX_INLINE_CLOUD_DATA_URL_LEN
          ? record.dataUrl
          : undefined,
    };
  }

  // 1. Try Supabase Storage bucket (`veeos-files`)
  try {
    const objectPath = `${userId}/${record.id}`;
    const blob = dataUrlToBlob(record.dataUrl, record.fileType);
    const { error: storageErr } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(objectPath, blob, {
        contentType: record.fileType || 'application/octet-stream',
        upsert: true,
      });
    if (!storageErr) {
      return { cloudSynced: true };
    }
  } catch {
    // Fall through to user_files table
  }

  // 2. Try `public.user_files` table
  try {
    const { error: tableErr } = await supabase.from('user_files').upsert(
      {
        user_id: userId,
        id: record.id,
        file_name: record.fileName,
        file_type: record.fileType || 'application/octet-stream',
        size_bytes: record.sizeBytes,
        data_url: record.dataUrl,
      },
      { onConflict: 'user_id,id' }
    );
    if (!tableErr) {
      return { cloudSynced: true };
    }
  } catch {
    // Fall through to inline state sync
  }

  // 3. Zero-config fallback: embed compact payload directly inside synced user_states
  if (record.dataUrl.length <= MAX_INLINE_CLOUD_DATA_URL_LEN) {
    return {
      cloudSynced: true,
      inlineDataUrl: record.dataUrl,
    };
  }

  return {
    cloudSynced: false,
    error: 'Run updated supabase/schema.sql to enable multi-MB file sync across devices.',
  };
}

export async function downloadFileFromSupabaseCloud(
  userId: string | undefined,
  fileId: string,
  meta: { fileName: string; fileType: string }
): Promise<string | undefined> {
  if (!supabase || !userId) return undefined;

  // 1. Try Supabase Storage (`veeos-files`)
  try {
    const objectPath = `${userId}/${fileId}`;
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .download(objectPath);
    if (!error && data) {
      const dataUrl = await blobToDataUrl(data);
      if (dataUrl) {
        await saveVaultFile({
          id: fileId,
          fileName: meta.fileName,
          fileType: meta.fileType || data.type || 'application/octet-stream',
          dataUrl,
          sizeBytes: data.size,
          savedAt: new Date().toISOString(),
        }).catch(() => {});
        return dataUrl;
      }
    }
  } catch {
    // Fall through to user_files table
  }

  // 2. Try `public.user_files` table
  try {
    const { data, error } = await supabase
      .from('user_files')
      .select('data_url, file_name, file_type, size_bytes')
      .eq('user_id', userId)
      .eq('id', fileId)
      .maybeSingle();

    if (!error && data?.data_url) {
      const dataUrl = String(data.data_url);
      await saveVaultFile({
        id: fileId,
        fileName: String(data.file_name || meta.fileName),
        fileType: String(data.file_type || meta.fileType),
        dataUrl,
        sizeBytes: Number(data.size_bytes || dataUrl.length),
        savedAt: new Date().toISOString(),
      }).catch(() => {});
      return dataUrl;
    }
  } catch {
    // Ignore read error
  }

  return undefined;
}

export async function deleteFileFromSupabaseCloud(
  userId: string | undefined,
  fileId: string
): Promise<void> {
  if (!supabase || !userId) return;
  await Promise.allSettled([
    supabase.storage.from(STORAGE_BUCKET).remove([`${userId}/${fileId}`]),
    supabase.from('user_files').delete().eq('user_id', userId).eq('id', fileId),
  ]);
}

export async function checkSupabaseFileBackend(): Promise<{
  storageReady: boolean;
  tableReady: boolean;
}> {
  if (!supabase) return { storageReady: false, tableReady: false };
  let storageReady = false;
  let tableReady = false;
  try {
    const { error } = await supabase.storage.from(STORAGE_BUCKET).list('', { limit: 1 });
    if (!error) storageReady = true;
  } catch {
    // ignore
  }
  try {
    const { error } = await supabase.from('user_files').select('id').limit(1);
    if (!error) tableReady = true;
  } catch {
    // ignore
  }
  return { storageReady, tableReady };
}
