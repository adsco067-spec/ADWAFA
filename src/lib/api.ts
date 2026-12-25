import type { MediaAsset } from '../types/adwafa';

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';
const API_BASE = RAW_API_BASE.replace(/\/+$/, '');

/**
 * Resolves a backend API path so it works identically in:
 * - Local dev / AI Studio preview (/api/...)
 * - Netlify production (force-proxied via netlify.toml to /.netlify/functions/api/api/...)
 * - Optional separate API origin via VITE_API_BASE_URL
 */
export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (!API_BASE) return normalized;
  if (normalized.startsWith('http://') || normalized.startsWith('https://')) {
    return normalized;
  }
  return `${API_BASE}${normalized}`;
}

/**
 * Threshold above which uploads use a server-issued signed Supabase Storage URL
 * so large images/videos bypass Netlify Functions' ~6 MB request body cap safely.
 */
export const SIGNED_UPLOAD_THRESHOLD_BYTES = 4 * 1024 * 1024;

export async function uploadLargeMediaViaSignedUrl(params: {
  file: File;
  title?: string;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onProgress?: (pct: number) => void;
}): Promise<{ asset?: MediaAsset; error?: string }> {
  const { file, title, authFetch, onProgress } = params;

  try {
    const signResp = await authFetch('/api/upload/signed-url', {
      method: 'POST',
      body: JSON.stringify({
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      }),
    });
    const signJson = (await signResp.json().catch(() => ({}))) as {
      signedUrl?: string;
      objectName?: string;
      contentType?: string;
      error?: string;
    };
    if (!signResp.ok || !signJson.signedUrl || !signJson.objectName) {
      return { error: signJson.error || `Could not initialize upload (HTTP ${signResp.status}).` };
    }

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', signJson.signedUrl!);
      xhr.setRequestHeader('Content-Type', signJson.contentType || file.type || 'application/octet-stream');
      xhr.upload.onprogress = (evt) => {
        if (onProgress && evt.lengthComputable && evt.total > 0) {
          onProgress(Math.min(95, Math.round((evt.loaded / evt.total) * 95)));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
        } else {
          reject(new Error(`Storage upload failed (HTTP ${xhr.status}).`));
        }
      };
      xhr.onerror = () => reject(new Error('Network error while uploading directly to cloud storage.'));
      xhr.send(file);
    });

    const completeResp = await authFetch('/api/upload/complete', {
      method: 'POST',
      body: JSON.stringify({
        objectName: signJson.objectName,
        fileName: file.name,
        title: title?.trim() || undefined,
        sizeBytes: file.size,
      }),
    });
    const completeJson = (await completeResp.json().catch(() => ({}))) as {
      asset?: MediaAsset;
      error?: string;
    };
    if (!completeResp.ok || !completeJson.asset) {
      return { error: completeJson.error || `Could not finalize uploaded media (HTTP ${completeResp.status}).` };
    }
    onProgress?.(100);
    return { asset: completeJson.asset };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Large file upload failed.' };
  }
}
