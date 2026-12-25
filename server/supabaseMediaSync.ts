import type {
  AdFormat,
  Campaign,
  CampaignStatus,
  MainBannerSlot,
  MediaAsset,
  OwnerVideoAd,
  PricingModel,
  SiteContent,
} from '../src/types/adwafa.ts';
import type { StoredAdwafaUser } from './adwafaStore.ts';
import { getServerSupabaseClient } from './supabaseServer.ts';
import { extractStorageObjectPath, SUPABASE_MEDIA_BUCKET } from './supabaseStorage.ts';

const VIDEO_EXT_PATTERN = /\.(mp4|m4v|webm|mov|ogv|mkv)(\?|$)/i;

function inferMediaTypeFromUrl(url: string): 'image' | 'video' {
  return VIDEO_EXT_PATTERN.test(url || '') ? 'video' : 'image';
}

// ---------------------------------------------------------------------------
// USERS (FK target for media_assets.owner_id and campaigns.advertiser_id)
// ---------------------------------------------------------------------------
interface UserRow {
  id: string;
  email: string;
  full_name: string;
  company_name: string;
  phone: string;
  role: 'admin' | 'advertiser';
  password_hash: string;
  password_salt: string;
  created_at: string;
}

function rowToUser(row: UserRow): StoredAdwafaUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name || '',
    companyName: row.company_name || '',
    phone: row.phone || '',
    role: row.role,
    passwordHash: row.password_hash,
    passwordSalt: row.password_salt,
    createdAt: row.created_at,
  };
}

export async function listUsersFromSupabase(): Promise<
  { ok: true; users: StoredAdwafaUser[] } | { ok: false; error: string }
> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('users')
    .select('id, email, full_name, company_name, phone, role, password_hash, password_salt, created_at')
    .order('created_at', { ascending: true });
  if (error) return { ok: false, error: error.message };
  return { ok: true, users: (data || []).map((r) => rowToUser(r as UserRow)) };
}

export async function ensureUserInSupabase(
  user: StoredAdwafaUser
): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }

  // Check if user already exists by email or id
  const { data: existingByEmail, error: emailErr } = await sb.client
    .from('users')
    .select('id')
    .eq('email', user.email.toLowerCase())
    .maybeSingle();

  if (emailErr) return { ok: false, error: emailErr.message };
  if (existingByEmail?.id) {
    return { ok: true, userId: existingByEmail.id as string };
  }

  const { error: upsertErr } = await sb.client.from('users').upsert(
    {
      id: user.id,
      email: user.email.toLowerCase(),
      full_name: user.fullName || user.email,
      company_name: user.companyName || '',
      phone: user.phone || '',
      role: user.role,
      password_hash: user.passwordHash,
      password_salt: user.passwordSalt,
      created_at: user.createdAt || new Date().toISOString(),
    },
    { onConflict: 'id' }
  );

  if (upsertErr) return { ok: false, error: upsertErr.message };
  return { ok: true, userId: user.id };
}

export async function updateUserPasswordInSupabase(
  userId: string,
  passwordHash: string,
  passwordSalt: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { error } = await sb.client
    .from('users')
    .update({ password_hash: passwordHash, password_salt: passwordSalt })
    .eq('id', userId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// MEDIA ASSETS (public.media_assets)
// ---------------------------------------------------------------------------
interface MediaAssetRow {
  id: string;
  owner_id: string;
  file_name: string;
  file_url: string;
  media_type: 'image' | 'video';
  size_bytes: number;
  storage_provider: 'local_disk' | 'cloud_storage';
  created_at: string;
}

function rowToMediaAsset(row: MediaAssetRow): MediaAsset {
  const objPath = extractStorageObjectPath(row.file_url);
  return {
    id: row.id,
    ownerId: row.owner_id,
    fileName: row.file_name,
    fileUrl: row.file_url,
    storagePath: objPath ? `${SUPABASE_MEDIA_BUCKET}/${objPath}` : undefined,
    mediaType: row.media_type,
    sizeBytes: Number(row.size_bytes || 0),
    storageProvider: row.storage_provider,
    createdAt: row.created_at,
  };
}

export async function listMediaAssetsFromSupabase(): Promise<
  { ok: true; assets: MediaAsset[] } | { ok: false; error: string }
> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('media_assets')
    .select('id, owner_id, file_name, file_url, media_type, size_bytes, storage_provider, created_at')
    .order('created_at', { ascending: false });
  if (error) return { ok: false, error: error.message };
  return { ok: true, assets: (data || []).map((r) => rowToMediaAsset(r as MediaAssetRow)) };
}

export async function insertMediaAssetInSupabase(
  asset: MediaAsset
): Promise<{ ok: true; asset: MediaAsset } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('media_assets')
    .insert({
      id: asset.id,
      owner_id: asset.ownerId,
      file_name: asset.fileName,
      file_url: asset.fileUrl,
      media_type: asset.mediaType,
      size_bytes: asset.sizeBytes,
      storage_provider: asset.storageProvider,
      created_at: asset.createdAt,
    })
    .select('id, owner_id, file_name, file_url, media_type, size_bytes, storage_provider, created_at')
    .single();
  if (error || !data) return { ok: false, error: error?.message || 'Insert into media_assets failed.' };
  return { ok: true, asset: rowToMediaAsset(data as MediaAssetRow) };
}

export async function getMediaAssetByIdFromSupabase(
  id: string
): Promise<{ ok: true; asset: MediaAsset | null } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('media_assets')
    .select('id, owner_id, file_name, file_url, media_type, size_bytes, storage_provider, created_at')
    .eq('id', id)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  return { ok: true, asset: data ? rowToMediaAsset(data as MediaAssetRow) : null };
}

export async function deleteMediaAssetInSupabase(
  id: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { error } = await sb.client.from('media_assets').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// MAIN BANNER SLOTS (public.main_banner_slots)
// ---------------------------------------------------------------------------
interface BannerSlotRow {
  slot_number: number;
  campaign_id: string | null;
  fallback_heading: string;
  fallback_description: string;
  fallback_cta_label: string;
  fallback_cta_path: string;
  fallback_image_url: string;
  fallback_tag: string;
}

function rowToBannerSlot(row: BannerSlotRow): MainBannerSlot {
  return {
    slotNumber: row.slot_number,
    campaignId: row.campaign_id ?? null,
    fallbackTag: row.fallback_tag || `Slot 0${row.slot_number}`,
    fallbackHeading: row.fallback_heading || '',
    fallbackDescription: row.fallback_description || '',
    fallbackCtaLabel: row.fallback_cta_label || 'Learn More',
    fallbackCtaPath: row.fallback_cta_path || '/banner-ads',
    fallbackImageUrl: row.fallback_image_url || '',
    fallbackMediaType: inferMediaTypeFromUrl(row.fallback_image_url),
  };
}

export async function listBannerSlotsFromSupabase(): Promise<
  { ok: true; slots: MainBannerSlot[] } | { ok: false; error: string }
> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('main_banner_slots')
    .select(
      'slot_number, campaign_id, fallback_heading, fallback_description, fallback_cta_label, fallback_cta_path, fallback_image_url, fallback_tag'
    )
    .order('slot_number', { ascending: true });
  if (error) return { ok: false, error: error.message };
  return { ok: true, slots: (data || []).map((r) => rowToBannerSlot(r as BannerSlotRow)) };
}

export async function upsertBannerSlotInSupabase(
  slot: MainBannerSlot
): Promise<{ ok: true; slot: MainBannerSlot } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('main_banner_slots')
    .upsert(
      {
        slot_number: slot.slotNumber,
        campaign_id: slot.campaignId || null,
        fallback_tag: slot.fallbackTag,
        fallback_heading: slot.fallbackHeading,
        fallback_description: slot.fallbackDescription,
        fallback_cta_label: slot.fallbackCtaLabel,
        fallback_cta_path: slot.fallbackCtaPath,
        fallback_image_url: slot.fallbackImageUrl,
      },
      { onConflict: 'slot_number' }
    )
    .select(
      'slot_number, campaign_id, fallback_heading, fallback_description, fallback_cta_label, fallback_cta_path, fallback_image_url, fallback_tag'
    )
    .single();
  if (error || !data) return { ok: false, error: error?.message || 'Failed to update main_banner_slots.' };
  const mapped = rowToBannerSlot(data as BannerSlotRow);
  if (slot.fallbackMediaType) mapped.fallbackMediaType = slot.fallbackMediaType;
  return { ok: true, slot: mapped };
}

// ---------------------------------------------------------------------------
// CAMPAIGNS (public.campaigns)
// ---------------------------------------------------------------------------
interface CampaignRow {
  id: string;
  advertiser_id: string;
  advertiser_name: string;
  advertiser_email: string;
  company_name: string;
  title: string;
  description: string;
  cta_label: string;
  target_website_url: string;
  format: AdFormat;
  pricing_model: PricingModel;
  slot_number: number | null;
  media_url: string;
  thumbnail_url: string | null;
  media_type: 'image' | 'video';
  frequency_cap_per_session: number;
  cooldown_seconds: number;
  unit_rate: number | string;
  monthly_package_price: number | string;
  budget: number | string;
  amount_spent: number | string;
  remaining_balance: number | string;
  impressions: number;
  clicks: number;
  video_views: number;
  blocked_clicks: number;
  blocked_impressions: number;
  start_date: string;
  end_date: string;
  status: CampaignStatus;
  payment_status: 'unpaid' | 'pending_verification' | 'paid';
  admin_note: string;
  created_at: string;
  updated_at: string;
}

function rowToCampaign(r: CampaignRow): Campaign {
  return {
    id: r.id,
    advertiserId: r.advertiser_id,
    advertiserName: r.advertiser_name || '',
    advertiserEmail: r.advertiser_email || '',
    companyName: r.company_name || '',
    title: r.title,
    description: r.description || '',
    ctaLabel: r.cta_label || 'Visit Website',
    targetWebsiteUrl: r.target_website_url,
    format: r.format,
    pricingModel: r.pricing_model,
    slotNumber: r.slot_number ?? null,
    mediaUrl: r.media_url,
    thumbnailUrl: r.thumbnail_url ?? undefined,
    mediaType: r.media_type,
    frequencyCapPerSession: Number(r.frequency_cap_per_session || 10),
    cooldownSeconds: Number(r.cooldown_seconds || 120),
    unitRate: Number(r.unit_rate || 0),
    monthlyPackagePrice: Number(r.monthly_package_price || 0),
    budget: Number(r.budget || 0),
    amountSpent: Number(r.amount_spent || 0),
    remainingBalance: Number(r.remaining_balance || 0),
    impressions: Number(r.impressions || 0),
    clicks: Number(r.clicks || 0),
    videoViews: Number(r.video_views || 0),
    blockedClicks: Number(r.blocked_clicks || 0),
    blockedImpressions: Number(r.blocked_impressions || 0),
    startDate: String(r.start_date || '').slice(0, 10),
    endDate: String(r.end_date || '').slice(0, 10),
    status: r.status,
    paymentStatus: r.payment_status,
    adminNote: r.admin_note || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function campaignToRow(c: Campaign) {
  return {
    id: c.id,
    advertiser_id: c.advertiserId,
    advertiser_name: c.advertiserName || '',
    advertiser_email: c.advertiserEmail || '',
    company_name: c.companyName || '',
    title: c.title,
    description: c.description || '',
    cta_label: c.ctaLabel || 'Visit Website',
    target_website_url: c.targetWebsiteUrl,
    format: c.format,
    pricing_model: c.pricingModel,
    slot_number: c.slotNumber ?? null,
    media_url: c.mediaUrl,
    thumbnail_url: c.thumbnailUrl ?? null,
    media_type: c.mediaType,
    frequency_cap_per_session: c.frequencyCapPerSession,
    cooldown_seconds: c.cooldownSeconds,
    unit_rate: c.unitRate,
    monthly_package_price: c.monthlyPackagePrice,
    budget: c.budget,
    amount_spent: c.amountSpent,
    remaining_balance: c.remainingBalance,
    impressions: c.impressions,
    clicks: c.clicks,
    video_views: c.videoViews,
    blocked_clicks: c.blockedClicks,
    blocked_impressions: c.blockedImpressions,
    start_date: String(c.startDate).slice(0, 10),
    end_date: String(c.endDate).slice(0, 10),
    status: c.status,
    payment_status: c.paymentStatus,
    admin_note: c.adminNote || '',
    created_at: c.createdAt || new Date().toISOString(),
    updated_at: c.updatedAt || new Date().toISOString(),
  };
}

export async function listCampaignsFromSupabase(): Promise<
  { ok: true; campaigns: Campaign[] } | { ok: false; error: string }
> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('campaigns')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return { ok: false, error: error.message };
  return { ok: true, campaigns: (data || []).map((r) => rowToCampaign(r as CampaignRow)) };
}

export async function getCampaignByIdFromSupabase(
  id: string
): Promise<{ ok: true; campaign: Campaign | null } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('campaigns')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  return { ok: true, campaign: data ? rowToCampaign(data as CampaignRow) : null };
}

export async function upsertCampaignInSupabase(
  campaign: Campaign
): Promise<{ ok: true; campaign: Campaign } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('campaigns')
    .upsert(campaignToRow(campaign), { onConflict: 'id' })
    .select('*')
    .single();
  if (error || !data) return { ok: false, error: error?.message || 'Failed to save campaign in Supabase.' };
  return { ok: true, campaign: rowToCampaign(data as CampaignRow) };
}

export async function deleteCampaignInSupabase(
  id: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { error } = await sb.client.from('campaigns').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// SITE CONTENT & OWNER VIDEO ADS (public.site_content singleton id = 1)
// Reuses the existing site_content JSONB row so no new tables are created.
// ---------------------------------------------------------------------------
export interface SiteContentBundle {
  content: SiteContent | null;
  ownerVideoAds: OwnerVideoAd[];
}

export async function loadSiteBundleFromSupabase(): Promise<
  { ok: true; bundle: SiteContentBundle; exists: boolean } | { ok: false; error: string }
> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('site_content')
    .select('id, content_json, updated_at')
    .eq('id', 1)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!data?.content_json || typeof data.content_json !== 'object') {
    return { ok: true, bundle: { content: null, ownerVideoAds: [] }, exists: false };
  }
  const raw = { ...(data.content_json as Record<string, unknown>) };
  const ownerVideoAds = Array.isArray(raw.ownerVideoAds) ? (raw.ownerVideoAds as OwnerVideoAd[]) : [];
  delete raw.ownerVideoAds;
  const content = Object.keys(raw).length > 0 ? (raw as unknown as SiteContent) : null;
  return { ok: true, bundle: { content, ownerVideoAds }, exists: true };
}

export async function saveSiteBundleToSupabase(params: {
  content: SiteContent;
  ownerVideoAds: OwnerVideoAd[];
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const payload = {
    ...params.content,
    ownerVideoAds: params.ownerVideoAds,
  };
  const { error } = await sb.client.from('site_content').upsert(
    {
      id: 1,
      content_json: payload,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
