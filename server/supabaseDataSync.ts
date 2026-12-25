import type {
  ActivityLog,
  AdPricingConfig,
  ContactInquiry,
  InvoiceRecord,
  PaymentRecord,
  ServiceRequest,
  TrackingEvent,
  UpiPaymentConfig,
} from '../src/types/adwafa.ts';
import { getServerSupabaseClient } from './supabaseServer.ts';

// ---------------------------------------------------------------------------
// Simple per-key async mutex to prevent concurrent race conditions on
// campaign tracking charges & payment verification/idempotency.
// ---------------------------------------------------------------------------
const keyLocks = new Map<string, Promise<unknown>>();

export async function withKeyLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = keyLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => gate);
  keyLocks.set(key, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (keyLocks.get(key) === chained) {
      keyLocks.delete(key);
    }
  }
}

// ---------------------------------------------------------------------------
// PRICING CONFIG (public.pricing_config singleton id = 1)
// ---------------------------------------------------------------------------
export async function loadPricingFromSupabase(): Promise<
  { ok: true; pricing: AdPricingConfig | null } | { ok: false; error: string }
> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('pricing_config')
    .select('id, config_json')
    .eq('id', 1)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!data?.config_json || typeof data.config_json !== 'object') {
    return { ok: true, pricing: null };
  }
  return { ok: true, pricing: data.config_json as AdPricingConfig };
}

export async function savePricingToSupabase(
  pricing: AdPricingConfig
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { error } = await sb.client.from('pricing_config').upsert(
    {
      id: 1,
      config_json: pricing,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// UPI PAYMENT CONFIG (public.upi_payment_config singleton id = 1)
// ---------------------------------------------------------------------------
interface UpiConfigRow {
  enabled: boolean;
  upi_id: string;
  mobile_number: string;
  payee_name: string;
  custom_qr_url: string;
  prefer_custom_qr: boolean;
  instructions: string;
}

export async function loadUpiConfigFromSupabase(): Promise<
  { ok: true; config: UpiPaymentConfig | null } | { ok: false; error: string }
> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('upi_payment_config')
    .select('enabled, upi_id, mobile_number, payee_name, custom_qr_url, prefer_custom_qr, instructions')
    .eq('id', 1)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: true, config: null };
  const r = data as UpiConfigRow;
  return {
    ok: true,
    config: {
      enabled: Boolean(r.enabled),
      upiId: String(r.upi_id ?? ''),
      mobileNumber: String(r.mobile_number ?? ''),
      payeeName: String(r.payee_name ?? 'ADWAFA'),
      customQrUrl: String(r.custom_qr_url ?? ''),
      preferCustomQr: Boolean(r.prefer_custom_qr),
      instructions: String(r.instructions ?? ''),
    },
  };
}

export async function saveUpiConfigToSupabase(
  config: UpiPaymentConfig
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { error } = await sb.client.from('upi_payment_config').upsert(
    {
      id: 1,
      enabled: config.enabled,
      upi_id: config.upiId,
      mobile_number: config.mobileNumber,
      payee_name: config.payeeName,
      custom_qr_url: config.customQrUrl,
      prefer_custom_qr: config.preferCustomQr,
      instructions: config.instructions,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// INQUIRIES (public.inquiries)
// ---------------------------------------------------------------------------
function rowToInquiry(row: Record<string, unknown>): ContactInquiry {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    email: String(row.email ?? ''),
    phone: String(row.phone ?? ''),
    company: String(row.company ?? ''),
    topic: String(row.topic ?? ''),
    budgetRange: String(row.budget_range ?? ''),
    message: String(row.message ?? ''),
    status: row.status as ContactInquiry['status'],
    adminNotes: String(row.admin_notes ?? ''),
    createdAt: String(row.created_at),
  };
}

export async function listInquiriesFromSupabase(): Promise<
  { ok: true; inquiries: ContactInquiry[] } | { ok: false; error: string }
> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('inquiries')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return { ok: false, error: error.message };
  return { ok: true, inquiries: (data || []).map((r) => rowToInquiry(r as Record<string, unknown>)) };
}

export async function updateInquiryInSupabase(
  id: string,
  updates: { status?: ContactInquiry['status']; admin_notes?: string }
): Promise<{ ok: true; inquiry: ContactInquiry | null } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('inquiries')
    .update(updates)
    .eq('id', id)
    .select('*')
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  return { ok: true, inquiry: data ? rowToInquiry(data as Record<string, unknown>) : null };
}

export async function deleteInquiryInSupabase(
  id: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { error } = await sb.client.from('inquiries').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// SERVICE REQUESTS (public.service_requests)
// ---------------------------------------------------------------------------
export function mapServiceRequestRow(row: Record<string, unknown>): ServiceRequest {
  return {
    id: String(row.id),
    serviceType:
      row.service_type === 'youtube_instagram_ads' ? 'youtube_instagram_ads' : 'ai_video_creation',
    fullName: String(row.full_name ?? ''),
    email: String(row.email ?? ''),
    phone: String(row.phone ?? ''),
    companyName: String(row.company_name ?? ''),
    platformFocus: row.platform_focus ? String(row.platform_focus) : '',
    budgetInr: Number(row.budget_inr ?? 0),
    packageSelected: String(row.package_selected ?? ''),
    brief: String(row.brief ?? ''),
    status: row.status as ServiceRequest['status'],
    adminNotes: String(row.admin_notes ?? ''),
    createdAt: String(row.created_at),
  };
}

export async function deleteServiceRequestInSupabase(
  id: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { error } = await sb.client.from('service_requests').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// PAYMENTS (public.payments) — maps 'public_guest' -> NULL for FK safety
// ---------------------------------------------------------------------------
function normalizeFkUserId(id: string | null | undefined): string | null {
  if (!id || id === 'public_guest') return null;
  return id;
}

function rowToPayment(row: Record<string, unknown>): PaymentRecord {
  return {
    id: String(row.id),
    campaignId: row.campaign_id ? String(row.campaign_id) : null,
    serviceRequestId: row.service_request_id ? String(row.service_request_id) : undefined,
    advertiserId: row.advertiser_id ? String(row.advertiser_id) : 'public_guest',
    advertiserEmail: String(row.advertiser_email ?? ''),
    companyName: String(row.company_name ?? ''),
    payerName: row.payer_name ? String(row.payer_name) : undefined,
    payerPhone: row.payer_phone ? String(row.payer_phone) : undefined,
    description: String(row.description ?? ''),
    amountInr: Number(row.amount_inr ?? 0),
    provider: row.provider === 'razorpay' ? 'razorpay' : 'manual_upi_bank',
    razorpayOrderId: row.razorpay_order_id ? String(row.razorpay_order_id) : undefined,
    razorpayPaymentId: row.razorpay_payment_id ? String(row.razorpay_payment_id) : undefined,
    upiIdUsed: row.upi_id_used ? String(row.upi_id_used) : undefined,
    screenshotUrl: row.screenshot_url ? String(row.screenshot_url) : undefined,
    referenceNumber: String(row.reference_number ?? ''),
    status: row.status as PaymentRecord['status'],
    createdAt: String(row.created_at),
    verifiedAt: row.verified_at ? String(row.verified_at) : undefined,
  };
}

function paymentToRow(p: PaymentRecord) {
  return {
    id: p.id,
    campaign_id: p.campaignId || null,
    service_request_id: p.serviceRequestId || null,
    advertiser_id: normalizeFkUserId(p.advertiserId),
    advertiser_email: p.advertiserEmail || '',
    company_name: p.companyName || '',
    payer_name: p.payerName ?? null,
    payer_phone: p.payerPhone ?? null,
    description: p.description || '',
    amount_inr: p.amountInr,
    provider: p.provider,
    razorpay_order_id: p.razorpayOrderId ?? null,
    razorpay_payment_id: p.razorpayPaymentId ?? null,
    upi_id_used: p.upiIdUsed ?? null,
    screenshot_url: p.screenshotUrl ?? null,
    reference_number: p.referenceNumber,
    status: p.status,
    created_at: p.createdAt || new Date().toISOString(),
    verified_at: p.verifiedAt ?? null,
  };
}

export async function listPaymentsFromSupabase(): Promise<
  { ok: true; payments: PaymentRecord[] } | { ok: false; error: string }
> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('payments')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return { ok: false, error: error.message };
  return { ok: true, payments: (data || []).map((r) => rowToPayment(r as Record<string, unknown>)) };
}

export async function getPaymentByIdFromSupabase(
  id: string
): Promise<{ ok: true; payment: PaymentRecord | null } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('payments')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  return { ok: true, payment: data ? rowToPayment(data as Record<string, unknown>) : null };
}

export async function getPaymentByRazorpayOrderIdFromSupabase(
  orderId: string
): Promise<{ ok: true; payment: PaymentRecord | null } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('payments')
    .select('*')
    .eq('razorpay_order_id', orderId)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  return { ok: true, payment: data ? rowToPayment(data as Record<string, unknown>) : null };
}

export async function insertPaymentInSupabase(
  payment: PaymentRecord
): Promise<{ ok: true; payment: PaymentRecord } | { ok: false; error: string; code?: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('payments')
    .insert(paymentToRow(payment))
    .select('*')
    .single();
  if (error || !data) {
    return {
      ok: false,
      error: error?.message || 'Failed to insert payment in Supabase.',
      code: error?.code,
    };
  }
  return { ok: true, payment: rowToPayment(data as Record<string, unknown>) };
}

/**
 * Atomically transitions a payment to 'paid' ONLY IF it is not already 'paid'.
 * Prevents concurrent webhook/callback/admin double-credit races.
 */
export async function markPaymentPaidAtomicallyInSupabase(params: {
  id: string;
  razorpayPaymentId?: string;
  referenceNumber?: string;
  verifiedAt: string;
}): Promise<
  | { ok: true; transitioned: true; payment: PaymentRecord }
  | { ok: true; transitioned: false; payment: PaymentRecord | null }
  | { ok: false; error: string }
> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const patch: Record<string, unknown> = {
    status: 'paid',
    verified_at: params.verifiedAt,
  };
  if (params.razorpayPaymentId) patch.razorpay_payment_id = params.razorpayPaymentId;
  if (params.referenceNumber) patch.reference_number = params.referenceNumber;

  const { data, error } = await sb.client
    .from('payments')
    .update(patch)
    .eq('id', params.id)
    .neq('status', 'paid')
    .select('*')
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (data) {
    return { ok: true, transitioned: true, payment: rowToPayment(data as Record<string, unknown>) };
  }
  // Row was either already 'paid' or missing
  const existing = await getPaymentByIdFromSupabase(params.id);
  if (!existing.ok) return { ok: false, error: existing.error };
  return { ok: true, transitioned: false, payment: existing.payment };
}

export async function updatePaymentStatusInSupabase(
  id: string,
  status: PaymentRecord['status'],
  extra?: { verifiedAt?: string | null; razorpayPaymentId?: string }
): Promise<{ ok: true; payment: PaymentRecord | null } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const patch: Record<string, unknown> = { status };
  if (extra?.verifiedAt !== undefined) patch.verified_at = extra.verifiedAt;
  if (extra?.razorpayPaymentId) patch.razorpay_payment_id = extra.razorpayPaymentId;
  const { data, error } = await sb.client
    .from('payments')
    .update(patch)
    .eq('id', id)
    .select('*')
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  return { ok: true, payment: data ? rowToPayment(data as Record<string, unknown>) : null };
}

// ---------------------------------------------------------------------------
// INVOICES (public.invoices)
// ---------------------------------------------------------------------------
function rowToInvoice(row: Record<string, unknown>): InvoiceRecord {
  return {
    id: String(row.id),
    invoiceNumber: String(row.invoice_number),
    paymentId: String(row.payment_id),
    advertiserId: row.advertiser_id ? String(row.advertiser_id) : 'public_guest',
    advertiserEmail: String(row.advertiser_email ?? ''),
    companyName: String(row.company_name ?? ''),
    lineDescription: String(row.line_description ?? ''),
    subtotalInr: Number(row.subtotal_inr ?? 0),
    gstRate: Number(row.gst_rate ?? 18),
    gstAmountInr: Number(row.gst_amount_inr ?? 0),
    totalInr: Number(row.total_inr ?? 0),
    status: row.status as InvoiceRecord['status'],
    issuedAt: String(row.issued_at),
  };
}

export async function listInvoicesFromSupabase(): Promise<
  { ok: true; invoices: InvoiceRecord[] } | { ok: false; error: string }
> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('invoices')
    .select('*')
    .order('issued_at', { ascending: false });
  if (error) return { ok: false, error: error.message };
  return { ok: true, invoices: (data || []).map((r) => rowToInvoice(r as Record<string, unknown>)) };
}

export async function upsertInvoiceInSupabase(
  inv: InvoiceRecord
): Promise<{ ok: true; invoice: InvoiceRecord } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('invoices')
    .upsert(
      {
        id: inv.id,
        invoice_number: inv.invoiceNumber,
        payment_id: inv.paymentId,
        advertiser_id: normalizeFkUserId(inv.advertiserId),
        advertiser_email: inv.advertiserEmail || '',
        company_name: inv.companyName || '',
        line_description: inv.lineDescription,
        subtotal_inr: inv.subtotalInr,
        gst_rate: inv.gstRate,
        gst_amount_inr: inv.gstAmountInr,
        total_inr: inv.totalInr,
        status: inv.status,
        issued_at: inv.issuedAt || new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single();
  if (error || !data) return { ok: false, error: error?.message || 'Failed to save invoice in Supabase.' };
  return { ok: true, invoice: rowToInvoice(data as Record<string, unknown>) };
}

export async function updateInvoiceStatusByPaymentIdInSupabase(
  paymentId: string,
  status: InvoiceRecord['status']
): Promise<{ ok: true; invoice: InvoiceRecord | null } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('invoices')
    .update({ status })
    .eq('payment_id', paymentId)
    .select('*')
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  return { ok: true, invoice: data ? rowToInvoice(data as Record<string, unknown>) : null };
}

export async function getNextInvoiceCounterFromSupabase(): Promise<number | null> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) return null;
  const year = new Date().getFullYear();
  const { data, error } = await sb.client
    .from('invoices')
    .select('invoice_number')
    .like('invoice_number', `ADW-${year}-%`);
  if (error || !Array.isArray(data)) return null;
  let maxSeq = 1000;
  for (const row of data) {
    const m = /^ADW-\d{4}-(\d+)$/.exec(String(row.invoice_number || ''));
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return maxSeq + 1;
}

// ---------------------------------------------------------------------------
// TRACKING EVENTS (public.tracking_events)
// ---------------------------------------------------------------------------
function rowToTrackingEvent(row: Record<string, unknown>): TrackingEvent {
  return {
    id: String(row.id),
    campaignId: String(row.campaign_id),
    campaignTitle: String(row.campaign_title ?? ''),
    format: String(row.format ?? '') as TrackingEvent['format'],
    eventType: row.event_type as TrackingEvent['eventType'],
    valid: Boolean(row.valid),
    blockReason: row.block_reason ? String(row.block_reason) : null,
    ipHash: String(row.ip_hash ?? ''),
    userAgentSummary: String(row.user_agent_summary ?? ''),
    amountCharged: Number(row.amount_charged ?? 0),
    createdAt: String(row.created_at),
  };
}

export async function listTrackingEventsFromSupabase(
  limit = 200
): Promise<{ ok: true; events: TrackingEvent[] } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('tracking_events')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return { ok: false, error: error.message };
  return { ok: true, events: (data || []).map((r) => rowToTrackingEvent(r as Record<string, unknown>)) };
}

export async function insertTrackingEventInSupabase(
  evt: TrackingEvent
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { error } = await sb.client.from('tracking_events').insert({
    id: evt.id,
    campaign_id: evt.campaignId,
    campaign_title: evt.campaignTitle,
    format: evt.format,
    event_type: evt.eventType,
    valid: evt.valid,
    block_reason: evt.blockReason ?? null,
    ip_hash: evt.ipHash,
    user_agent_summary: evt.userAgentSummary,
    amount_charged: evt.amountCharged,
    created_at: evt.createdAt,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// ACTIVITY LOGS (public.activity_logs)
// ---------------------------------------------------------------------------
function rowToActivityLog(row: Record<string, unknown>): ActivityLog {
  return {
    id: String(row.id),
    actorEmail: String(row.actor_email ?? ''),
    actorRole: String(row.actor_role ?? ''),
    action: String(row.action ?? ''),
    details: String(row.details ?? ''),
    createdAt: String(row.created_at),
  };
}

export async function listActivityLogsFromSupabase(
  limit = 100
): Promise<{ ok: true; logs: ActivityLog[] } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { data, error } = await sb.client
    .from('activity_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return { ok: false, error: error.message };
  return { ok: true, logs: (data || []).map((r) => rowToActivityLog(r as Record<string, unknown>)) };
}

export async function insertActivityLogInSupabase(
  log: ActivityLog
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sb = getServerSupabaseClient();
  if (!sb.configured || !sb.client) {
    return { ok: false, error: sb.error || 'Supabase not configured.' };
  }
  const { error } = await sb.client.from('activity_logs').insert({
    id: log.id,
    actor_email: log.actorEmail,
    actor_role: log.actorRole,
    action: log.action,
    details: log.details,
    created_at: log.createdAt,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
