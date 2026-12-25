import { getServerSupabaseClient } from './supabaseServer.ts';

export const SUPABASE_MEDIA_BUCKET = 'adwafa-media';

const EXT_CONTENT_TYPE: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  ogv: 'video/ogg',
  mkv: 'video/x-matroska',
};

let ensuredBucketForUrl = '';

export function resolveCanonicalContentType(ext: string): string {
  return EXT_CONTENT_TYPE[ext.toLowerCase()] || 'application/octet-stream';
}

export function extractStorageObjectPath(url: string): string | null {
  const marker = `/storage/v1/object/public/${SUPABASE_MEDIA_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  try {
    const raw = decodeURIComponent(url.slice(idx + marker.length).split('?')[0]);
    if (!raw || raw.includes('..') || raw.includes('\\') || raw.startsWith('/')) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

export async function ensurePublicMediaBucket(): Promise<{ ok: true } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase server client not configured.' };
  }
  if (ensuredBucketForUrl === sb.url) {
    return { ok: true };
  }

  const { data: buckets, error: listErr } = await sb.client.storage.listBuckets();
  if (listErr) {
    return { ok: false, error: listErr.message };
  }

  const exists = Array.isArray(buckets) && buckets.some((b) => b.name === SUPABASE_MEDIA_BUCKET);
  if (!exists) {
    const { error: createErr } = await sb.client.storage.createBucket(SUPABASE_MEDIA_BUCKET, {
      public: true,
      fileSizeLimit: 52428800, // 50 MB max
    });
    if (createErr && !/already exists/i.test(createErr.message)) {
      return { ok: false, error: createErr.message };
    }
  }

  ensuredBucketForUrl = sb.url;
  return { ok: true };
}

export async function uploadToSupabaseStorage(params: {
  objectName: string;
  buffer: Buffer;
  contentType: string;
}): Promise<{ ok: true; publicUrl: string; storagePath: string } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase server client not configured.' };
  }

  const bucketReady = await ensurePublicMediaBucket();
  if (!bucketReady.ok) {
    return bucketReady;
  }

  const { error: uploadErr } = await sb.client.storage
    .from(SUPABASE_MEDIA_BUCKET)
    .upload(params.objectName, params.buffer, {
      contentType: params.contentType,
      cacheControl: '31536000',
      upsert: false,
    });

  if (uploadErr) {
    return { ok: false, error: uploadErr.message };
  }

  const { data } = sb.client.storage.from(SUPABASE_MEDIA_BUCKET).getPublicUrl(params.objectName);
  if (!data?.publicUrl) {
    return { ok: false, error: 'Supabase Storage did not return a public URL.' };
  }
  return {
    ok: true,
    publicUrl: data.publicUrl,
    storagePath: `${SUPABASE_MEDIA_BUCKET}/${params.objectName}`,
  };
}

export async function deleteFromSupabaseStorageByUrl(
  url: string
): Promise<{ ok: boolean; deleted: boolean; error?: string }> {
  const objectName = extractStorageObjectPath(url);
  if (!objectName) return { ok: true, deleted: false };

  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, deleted: false, error: sb.error || 'Supabase server client not configured.' };
  }

  const { error } = await sb.client.storage.from(SUPABASE_MEDIA_BUCKET).remove([objectName]);
  if (error) {
    return { ok: false, deleted: false, error: error.message };
  }
  return { ok: true, deleted: true };
}

export async function createSignedUploadUrlForSupabase(params: {
  objectName: string;
}): Promise<
  | { ok: true; signedUrl: string; token: string; objectName: string; publicUrl: string; storagePath: string }
  | { ok: false; error: string }
> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase server client not configured.' };
  }

  const bucketReady = await ensurePublicMediaBucket();
  if (!bucketReady.ok) {
    return bucketReady;
  }

  const { data, error } = await sb.client.storage
    .from(SUPABASE_MEDIA_BUCKET)
    .createSignedUploadUrl(params.objectName);

  if (error || !data?.signedUrl || !data?.token) {
    return { ok: false, error: error?.message || 'Could not create signed Supabase upload URL.' };
  }

  const { data: pub } = sb.client.storage.from(SUPABASE_MEDIA_BUCKET).getPublicUrl(params.objectName);
  if (!pub?.publicUrl) {
    return { ok: false, error: 'Supabase Storage did not return a public URL.' };
  }

  return {
    ok: true,
    signedUrl: data.signedUrl,
    token: data.token,
    objectName: params.objectName,
    publicUrl: pub.publicUrl,
    storagePath: `${SUPABASE_MEDIA_BUCKET}/${params.objectName}`,
  };
}

export async function checkSupabaseStorageObjectExists(objectName: string): Promise<{
  ok: boolean;
  exists: boolean;
  sizeBytes?: number;
  error?: string;
}> {
  if (!objectName || objectName.includes('..') || objectName.includes('\\') || objectName.includes('/')) {
    return { ok: false, exists: false, error: 'Invalid storage object name.' };
  }
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, exists: false, error: sb.error || 'Supabase server client not configured.' };
  }
  const { data, error } = await sb.client.storage
    .from(SUPABASE_MEDIA_BUCKET)
    .list('', { search: objectName, limit: 10 });
  if (error) {
    return { ok: false, exists: false, error: error.message };
  }
  const found = Array.isArray(data) ? data.find((item) => item.name === objectName) : undefined;
  if (!found) {
    return { ok: true, exists: false };
  }
  const metaSize =
    found.metadata && typeof found.metadata === 'object' && 'size' in found.metadata
      ? Number((found.metadata as { size?: unknown }).size)
      : undefined;
  return {
    ok: true,
    exists: true,
    sizeBytes: Number.isFinite(metaSize) ? metaSize : undefined,
  };
}
