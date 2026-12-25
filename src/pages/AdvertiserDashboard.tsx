import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Pause,
  Play,
  Plus,
  Printer,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { SIGNED_UPLOAD_THRESHOLD_BYTES, uploadLargeMediaViaSignedUrl } from '../lib/api';
import { BrandLogo } from '../components/BrandLogo';
import { ResilientImage } from '../components/ResilientImage';
import { UpiPaymentPanel } from '../components/UpiPaymentPanel';
import { calcCtr, formatInr, formatInrSmart, formatPerDay, formatShortDate } from '../lib/formatters';
import type {
  AdFormat,
  AdPricingConfig,
  Campaign,
  IntegrationStatus,
  InvoiceRecord,
  MediaAsset,
  PaymentRecord,
  PricingModel,
  TrackingEvent,
  UpiPaymentConfig,
} from '../types/adwafa';

interface OverviewPayload {
  campaigns: Campaign[];
  payments: PaymentRecord[];
  invoices: InvoiceRecord[];
  mediaAssets: MediaAsset[];
  events: TrackingEvent[];
  slots: Array<{
    slotNumber: number;
    occupied: boolean;
    ownedByMe: boolean;
    startDate?: string | null;
    endDate?: string | null;
    daysLeft?: number | null;
  }>;
  eligibleVideoBannerSlots?: number[];
  videoSchedule?: {
    activeCount: number;
    maxSlots?: number;
    availableSlots?: number;
    isFull?: boolean;
    earliestEndDate: string | null;
    latestEndDate: string | null;
    earliestDaysLeft: number | null;
    occupiedSlots?: Array<{
      slot: number;
      startDate: string;
      endDate: string;
      daysLeft: number | null;
      ownedByMe: boolean;
    }>;
  };
  pricing: AdPricingConfig;
  upiConfig: UpiPaymentConfig;
  integrations: IntegrationStatus;
}

type AdvTab = 'overview' | 'campaigns' | 'create' | 'payments' | 'invoices';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export function AdvertiserDashboard({ onNavigate, onPublicRefresh }: { onNavigate: (p: string) => void; onPublicRefresh: () => void }) {
  const { user, authFetch, clearSession } = useAuth();
  const [tab, setTab] = useState<AdvTab>('overview');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Create campaign state
  const [form, setForm] = useState({
    title: '',
    description: '',
    ctaLabel: 'Visit Website',
    targetWebsiteUrl: 'https://',
    format: 'main_banner' as AdFormat,
    pricingModel: 'cpc' as PricingModel,
    slotNumber: '1',
    budget: '2000',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
    mediaUrl: '/src/assets/images/adwafa_slide_banner_bg_1797869896858.webp',
    mediaType: 'image' as 'image' | 'video',
    frequencyCapPerSession: '10',
    cooldownMinutes: '2',
  });
  const [uploading, setUploading] = useState(false);
  const [creating, setCreating] = useState(false);

  // Payment modal state
  const [payingCampaign, setPayingCampaign] = useState<Campaign | null>(null);
  const [manualRef, setManualRef] = useState('');
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [uploadingShot, setUploadingShot] = useState(false);
  const [payingBusy, setPayingBusy] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await authFetch('/api/advertiser/overview');
      if (resp.ok) {
        setData(await resp.json());
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const totals = useMemo(() => {
    if (!data) {
      return { active: 0, impressions: 0, clicks: 0, views: 0, spent: 0, remaining: 0, blocked: 0 };
    }
    return {
      active: data.campaigns.filter((c) => c.status === 'active').length,
      impressions: data.campaigns.reduce((s, c) => s + c.impressions, 0),
      clicks: data.campaigns.reduce((s, c) => s + c.clicks, 0),
      views: data.campaigns.reduce((s, c) => s + c.videoViews, 0),
      spent: data.campaigns.reduce((s, c) => s + c.amountSpent, 0),
      remaining: data.campaigns.reduce((s, c) => s + c.remainingBalance, 0),
      blocked: data.campaigns.reduce((s, c) => s + c.blockedClicks, 0),
    };
  }, [data]);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setNotice(null);
    try {
      let json: { asset?: { fileUrl: string; mediaType: 'image' | 'video'; fileName: string }; error?: string } = {};
      if (file.size > SIGNED_UPLOAD_THRESHOLD_BYTES) {
        json = await uploadLargeMediaViaSignedUrl({ file, authFetch });
      } else {
        const resp = await authFetch('/api/upload-binary', {
          method: 'POST',
          headers: {
            'Content-Type': file.type || 'application/octet-stream',
            'X-File-Name': encodeURIComponent(file.name),
          },
          body: file,
        });
        const text = await resp.text();
        try {
          json = JSON.parse(text);
        } catch {
          json = { error: `Upload failed (HTTP ${resp.status}).` };
        }
        if (!resp.ok) {
          json = { error: json.error || `Upload failed (HTTP ${resp.status}).` };
        }
      }
      if (!json.asset) {
        setNotice({ type: 'err', msg: json.error || 'Upload failed.' });
      } else if (
        form.format === 'main_banner' &&
        json.asset.mediaType === 'video' &&
        (data?.eligibleVideoBannerSlots?.length ?? 0) === 0
      ) {
        setNotice({
          type: 'err',
          msg: 'Video uploaded to your library, but Main Banner Video requires a paid Main Banner Image ad first (separate charges apply). You can use it in standard Video Ads (₹30/day) or book an Image Banner first.',
        });
      } else {
        setForm((prev) => ({
          ...prev,
          mediaUrl: json.asset!.fileUrl,
          mediaType: json.asset!.mediaType,
        }));
        setNotice({ type: 'ok', msg: `Uploaded ${json.asset.fileName} successfully.` });
      }
    } catch (err) {
      setNotice({
        type: 'err',
        msg: err instanceof Error ? `File upload failed: ${err.message}` : 'File upload failed.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setNotice(null);
    try {
      const resp = await authFetch('/api/advertiser/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          budget: Number(form.budget),
          slotNumber: form.format === 'main_banner' ? Number(form.slotNumber) : null,
          frequencyCapPerSession: Number(form.frequencyCapPerSession),
          cooldownMinutes: Number(form.cooldownMinutes),
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setNotice({ type: 'err', msg: json.error || 'Could not create campaign.' });
      } else {
        setNotice({ type: 'ok', msg: 'Campaign created! Complete payment to submit for owner approval.' });
        setPayingCampaign(json.campaign);
        await loadOverview();
        setTab('campaigns');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleRazorpayPay = async (camp: Campaign) => {
    setPayingBusy(true);
    setNotice(null);
    try {
      const resp = await authFetch('/api/advertiser/payments/razorpay/order', {
        method: 'POST',
        body: JSON.stringify({ campaignId: camp.id, amountInr: camp.budget }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setNotice({ type: 'err', msg: json.error || 'Razorpay unavailable. Use manual UPI/Bank reference below.' });
        setPayingBusy(false);
        return;
      }

      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://checkout.razorpay.com/v1/checkout.js';
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('Failed to load Razorpay Checkout'));
          document.body.appendChild(s);
        });
      }

      const rzp = new window.Razorpay!({
        key: json.keyId,
        amount: json.amountPaise,
        currency: json.currency,
        name: 'ADWAFA',
        description: camp.title,
        order_id: json.orderId,
        prefill: json.prefill,
        theme: { color: '#FF5A1F' },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const verifyResp = await authFetch('/api/advertiser/payments/razorpay/verify', {
            method: 'POST',
            body: JSON.stringify({ paymentId: json.paymentId, ...response }),
          });
          if (verifyResp.ok) {
            setNotice({ type: 'ok', msg: 'Razorpay payment verified! Campaign sent for Owner approval.' });
            setPayingCampaign(null);
            await loadOverview();
            onPublicRefresh();
          } else {
            setNotice({ type: 'err', msg: 'Signature verification failed. Contact support.' });
          }
        },
      });
      rzp.open();
    } catch {
      setNotice({ type: 'err', msg: 'Could not launch Razorpay Checkout.' });
    } finally {
      setPayingBusy(false);
    }
  };

  const handlePaymentScreenshotUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice({ type: 'err', msg: 'Please upload an image screenshot (PNG/JPG/WebP).' });
      return;
    }
    setUploadingShot(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(new Error('Could not read file'));
        r.readAsDataURL(file);
      });
      const resp = await authFetch('/api/upload', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, fileName: file.name }),
      });
      const json = await resp.json();
      if (resp.ok && json.asset?.fileUrl) {
        setScreenshotUrl(json.asset.fileUrl);
      } else {
        setNotice({ type: 'err', msg: json.error || 'Screenshot upload failed.' });
      }
    } finally {
      setUploadingShot(false);
    }
  };

  const handleManualPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingCampaign) return;
    setPayingBusy(true);
    setNotice(null);
    try {
      const resp = await authFetch('/api/advertiser/payments/manual', {
        method: 'POST',
        body: JSON.stringify({
          campaignId: payingCampaign.id,
          amountInr: payingCampaign.budget,
          referenceNumber: manualRef,
          screenshotUrl: screenshotUrl || undefined,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setNotice({ type: 'err', msg: json.error || 'Could not record payment reference.' });
      } else {
        setNotice({ type: 'ok', msg: json.message });
        setManualRef('');
        setScreenshotUrl('');
        setPayingCampaign(null);
        await loadOverview();
      }
    } finally {
      setPayingBusy(false);
    }
  };

  const navItems: Array<{ id: AdvTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'campaigns', label: 'My Campaigns', icon: Megaphone },
    { id: 'create', label: 'Create Campaign', icon: Plus },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'invoices', label: 'Invoices', icon: FileText },
  ];

  const pricing = data?.pricing;
  const isMainBannerVideo = form.format === 'main_banner' && form.mediaType === 'video';
  const currentMonthlyPrice = pricing
    ? isMainBannerVideo
      ? (pricing.main_banner.videoMonthlyPrice ?? 1800)
      : pricing[form.format].monthlyPrice
    : 2999;
  const currentUnitRate = pricing
    ? form.format === 'video_ad'
      ? pricing.video_ad.cpvPrice
      : isMainBannerVideo
        ? (pricing.main_banner.videoCpcPrice ?? pricing.main_banner.cpcPrice)
        : pricing[form.format].cpcPrice
    : 3;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0D0E12] flex">
      {/* Sidebar */}
      <aside className="hidden lg:flex w-60 flex-col bg-[#0D0E12] text-neutral-300 border-r border-neutral-800 shrink-0">
        <div className="h-16 px-4 flex items-center justify-between border-b border-neutral-800">
          <BrandLogo dark onClick={() => onNavigate('/')} />
        </div>
        <nav className="flex-1 py-4 px-2.5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  tab === item.id ? 'bg-[#FF5A1F] text-white' : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-3 border-t border-neutral-800 space-y-2">
          <div className="px-2 text-[11px] text-neutral-400 truncate">{user?.email}</div>
          <button
            type="button"
            onClick={async () => {
              await clearSession();
              onNavigate('/');
            }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-neutral-400 hover:bg-neutral-800 hover:text-white cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </aside>

      {mobileMenu && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/60 flex">
          <div className="w-64 bg-[#0D0E12] text-white p-4 flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
              <BrandLogo dark onClick={() => onNavigate('/')} />
              <button type="button" onClick={() => setMobileMenu(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="py-3 space-y-1 flex-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setTab(item.id); setMobileMenu(false); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs ${tab === item.id ? 'bg-[#FF5A1F]' : ''}`}
                  >
                    <Icon className="w-4 h-4" /> {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-neutral-200 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileMenu(true)} className="lg:hidden p-2 rounded border border-neutral-200">
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm">
              <span className="text-neutral-500">Advertiser Portal</span>
              <span className="mx-2 text-neutral-400">/</span>
              <span className="font-semibold">{navItems.find((n) => n.id === tab)?.label}</span>
            </div>
          </div>
          <button type="button" onClick={() => onNavigate('/')} className="text-xs font-semibold text-neutral-600 hover:text-[#0D0E12] cursor-pointer whitespace-nowrap">
            View Website →
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {notice && (
            <div className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${notice.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
              <span>{notice.msg}</span>
              <button type="button" onClick={() => setNotice(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
          )}

          {loading || !data ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => <div key={i} className="h-24 rounded-xl bg-white border border-neutral-200 animate-pulse" />)}
            </div>
          ) : (
            <>
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="font-display text-2xl font-bold">Welcome, {user?.fullName}</h1>
                    <button type="button" onClick={() => setTab('create')} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF5A1F] text-white text-xs font-semibold cursor-pointer">
                      <Plus className="w-4 h-4" /> Create Campaign
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[
                      { label: 'Active Campaigns', value: String(totals.active) },
                      { label: 'Valid Impressions', value: totals.impressions.toLocaleString('en-IN') },
                      { label: 'Valid Clicks', value: totals.clicks.toLocaleString('en-IN') },
                      { label: 'CTR', value: calcCtr(totals.clicks, totals.impressions) },
                      { label: 'Video Views', value: totals.views.toLocaleString('en-IN') },
                      { label: 'Total Spend (INR)', value: formatInr(totals.spent, 2) },
                      { label: 'Remaining Balance', value: formatInr(totals.remaining, 2) },
                      { label: 'Blocked Bot Clicks', value: String(totals.blocked) },
                    ].map((kpi) => (
                      <div key={kpi.label} className="bg-white border border-neutral-200 rounded-xl p-4">
                        <div className="text-xs text-neutral-500">{kpi.label}</div>
                        <div className="font-mono-num text-xl font-bold text-[#0D0E12] mt-1">{kpi.value}</div>
                      </div>
                    ))}
                  </div>

                  <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-4">
                    <h2 className="font-semibold text-sm">Campaign Impressions vs. Valid Clicks</h2>
                    {data.campaigns.length === 0 ? (
                      <div className="py-10 text-center text-xs text-neutral-500">
                        Create your first campaign to see real-time analytics here. No placeholder metrics are shown.
                      </div>
                    ) : (
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={data.campaigns.map((c) => ({ name: c.title.slice(0, 18), impressions: c.impressions, clicks: c.clicks, views: c.videoViews }))}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Bar dataKey="impressions" fill="#0D0E12" name="Impressions" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="clicks" fill="#FF5A1F" name="Clicks" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="views" fill="#6B7280" name="Video Views" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'campaigns' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-2xl font-bold">My Campaigns</h2>
                    <button type="button" onClick={() => setTab('create')} className="px-4 py-2 rounded-lg bg-[#FF5A1F] text-white text-xs font-semibold cursor-pointer">+ New Campaign</button>
                  </div>
                  {data.campaigns.length === 0 ? (
                    <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center text-sm text-neutral-500">
                      No campaigns created yet.
                    </div>
                  ) : (
                    <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                            <tr>
                              <th className="py-3 px-4">Campaign</th>
                              <th className="py-3 px-4">Format &amp; Slot</th>
                              <th className="py-3 px-4 text-right">Budget / Spent / Rem</th>
                              <th className="py-3 px-4 text-right">Impr / Clicks / CTR</th>
                              <th className="py-3 px-4">Status</th>
                              <th className="py-3 px-4 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-100">
                            {data.campaigns.map((c) => (
                              <tr key={c.id}>
                                <td className="py-3 px-4">
                                  <div className="flex items-center gap-3">
                                    <div className="w-14 h-9 rounded bg-neutral-900 overflow-hidden shrink-0">
                                      <ResilientImage src={c.mediaUrl} alt={c.title} fallbackTitle={c.title} className="w-full h-full object-cover" />
                                    </div>
                                    <div>
                                      <div className="font-semibold text-[#0D0E12]">{c.title}</div>
                                      <div className="text-[11px] text-neutral-500">{c.startDate} → {c.endDate}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3 px-4 capitalize">
                                  {c.format.replace(/_/g, ' ')} {c.slotNumber ? `(Slot #${c.slotNumber})` : ''}
                                  <div className="font-mono-num text-[11px] text-neutral-500 uppercase">{c.pricingModel} {c.unitRate > 0 ? `· ${formatInrSmart(c.unitRate)}` : ''}</div>
                                </td>
                                <td className="py-3 px-4 text-right font-mono-num">
                                  <div>{formatInrSmart(c.budget)}</div>
                                  <div className="text-neutral-500">Spent {formatInr(c.amountSpent, 2)}</div>
                                  <div className="text-emerald-700">Rem {formatInr(c.remainingBalance, 2)}</div>
                                </td>
                                <td className="py-3 px-4 text-right font-mono-num">
                                  <div>{c.impressions} / {c.clicks} / {calcCtr(c.clicks, c.impressions)}</div>
                                  <div className="text-neutral-500">{c.videoViews} views · {c.blockedClicks} blocked</div>
                                </td>
                                <td className="py-3 px-4 capitalize font-semibold">
                                  {c.status.replace(/_/g, ' ')}
                                  <div className="text-[11px] font-normal text-neutral-500">Pay: {c.paymentStatus.replace(/_/g, ' ')}</div>
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                                  {c.paymentStatus === 'unpaid' && (
                                    <button type="button" onClick={() => setPayingCampaign(c)} className="px-2.5 py-1.5 rounded bg-[#FF5A1F] text-white font-semibold cursor-pointer">
                                      Pay Now
                                    </button>
                                  )}
                                  {c.status === 'active' && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await authFetch(`/api/advertiser/campaigns/${c.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'paused' }) });
                                        loadOverview();
                                        onPublicRefresh();
                                      }}
                                      className="p-1.5 rounded border border-neutral-300 cursor-pointer inline-flex"
                                      title="Pause"
                                    >
                                      <Pause className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {c.status === 'paused' && c.paymentStatus === 'paid' && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await authFetch(`/api/advertiser/campaigns/${c.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'active' }) });
                                        loadOverview();
                                        onPublicRefresh();
                                      }}
                                      className="p-1.5 rounded border border-neutral-300 cursor-pointer inline-flex"
                                      title="Resume"
                                    >
                                      <Play className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === 'create' && (
                <form onSubmit={handleCreateCampaign} className="bg-white border border-neutral-200 rounded-xl p-6 sm:p-8 space-y-5 max-w-4xl">
                  <div className="space-y-2">
                    <h2 className="font-display text-2xl font-bold">Launch New Advertising Campaign</h2>
                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      <div className="rounded-lg bg-orange-50 border border-[#FF5A1F]/40 px-3 py-2 font-semibold text-[#FF5A1F]">
                        1. Ad Details
                      </div>
                      <div className="rounded-lg bg-neutral-50 border border-neutral-200 px-3 py-2 font-semibold text-neutral-600">
                        2. UPI / QR Payment
                      </div>
                      <div className="rounded-lg bg-neutral-50 border border-neutral-200 px-3 py-2 font-semibold text-neutral-600">
                        3. Live on Website
                      </div>
                    </div>
                    <p className="text-xs text-neutral-500">
                      Your ad will not go live until advance payment is completed and verified by the Owner.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">Ad Format *</label>
                      <select
                        value={form.format}
                        onChange={(e) => {
                          const f = e.target.value as AdFormat;
                          setForm({
                            ...form,
                            format: f,
                            pricingModel: f === 'video_ad' ? 'cpv' : 'cpc',
                            mediaType: f === 'video_ad' ? 'video' : 'image',
                          });
                        }}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm bg-white"
                      >
                        <option value="main_banner">Display Banner — Main Slide (6 Slots)</option>
                        <option value="small_banner">Display Banner — Small / Strip</option>
                        <option value="native_ad">Native Ad (In-Content Story)</option>
                        <option value="sticky_ad">Sticky Bottom Ad (Mobile &amp; Desktop)</option>
                        <option value="interstitial_ad">Interstitial Ad (Full-Screen Transition)</option>
                        <option value="sponsored_reminder">Sponsored Reminder Ad (Every 2 Min)</option>
                        <option value="video_ad">Video / Rewarded Ad (MP4 / WebM)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">Pricing Model *</label>
                      <select
                        value={form.pricingModel}
                        onChange={(e) => {
                          const pm = e.target.value as PricingModel;
                          setForm({
                            ...form,
                            pricingModel: pm,
                            budget: pm === 'monthly' ? String(currentMonthlyPrice) : form.budget,
                          });
                        }}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm bg-white"
                      >
                        {form.format === 'video_ad' ? (
                          <option value="cpv">Per View — {formatInrSmart(currentUnitRate)} CPV</option>
                        ) : (
                          <option value="cpc">Per Click — {formatInrSmart(currentUnitRate)} CPC</option>
                        )}
                        <option value="monthly">
                          Monthly Package — {formatInrSmart(currentMonthlyPrice)}/mo ({formatPerDay(currentMonthlyPrice)})
                        </option>
                      </select>
                    </div>
                  </div>

                  {form.format === 'video_ad' && pricing && (() => {
                    const vs = data.videoSchedule;
                    const maxSlots = vs?.maxSlots ?? 3;
                    const activeCount = vs?.activeCount ?? 0;
                    const openSlots = vs?.availableSlots ?? Math.max(0, maxSlots - activeCount);
                    const isFull = Boolean(vs?.isFull ?? activeCount >= maxSlots);
                    return (
                      <div className={`rounded-lg border p-3.5 text-xs text-neutral-800 space-y-2 ${isFull ? 'border-amber-300 bg-amber-50' : 'border-orange-200 bg-orange-50/70'}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-[#FF5A1F]">Large Video Ad Rate (3 Slots): </span>
                            <span className="font-mono-num font-bold">{formatPerDay(pricing.video_ad.monthlyPrice)}</span>
                            <span> ({formatInrSmart(pricing.video_ad.monthlyPrice)} / 30 days) or </span>
                            <span className="font-mono-num font-bold">{formatInrSmart(pricing.video_ad.cpvPrice)} / view</span>
                          </div>
                          <div className={`font-mono-num text-[11px] font-semibold ${isFull ? 'text-amber-900' : 'text-emerald-800'}`}>
                            {isFull && vs?.earliestEndDate
                              ? `${maxSlots}/${maxSlots} full · next opens after ${formatShortDate(vs.earliestEndDate)} (${vs.earliestDaysLeft ?? 0}d left)`
                              : `${activeCount}/${maxSlots} live · ${openSlots} slot${openSlots === 1 ? '' : 's'} open now`}
                          </div>
                        </div>
                        {vs?.occupiedSlots && vs.occupiedSlots.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                            {Array.from({ length: maxSlots }).map((_, idx) => {
                              const occ = vs.occupiedSlots?.[idx];
                              return (
                                <div
                                  key={idx}
                                  className={`rounded-md border px-2.5 py-1.5 font-mono-num text-[11px] ${
                                    occ
                                      ? occ.ownedByMe
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                        : 'bg-white border-amber-200 text-amber-900'
                                      : 'bg-white border-dashed border-neutral-300 text-emerald-700'
                                  }`}
                                >
                                  {occ
                                    ? `Slot #${idx + 1}: ${occ.ownedByMe ? 'Yours · ' : 'Booked · '}ends ${formatShortDate(occ.endDate)} (${occ.daysLeft}d)`
                                    : `Slot #${idx + 1}: Open now`}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {form.format === 'main_banner' && pricing && (() => {
                    const eligibleVideoSlots = data.eligibleVideoBannerSlots || [];
                    const canAddVideoAddon = eligibleVideoSlots.length > 0;
                    return (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-xs font-semibold mb-1.5">Main Banner Media Type *</label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setForm((prev) => ({
                                  ...prev,
                                  mediaType: 'image',
                                  budget:
                                    prev.pricingModel === 'monthly'
                                      ? String(pricing.main_banner.monthlyPrice)
                                      : prev.budget,
                                }))
                              }
                              className={`p-3 rounded-xl border text-left text-xs cursor-pointer transition-colors ${
                                form.mediaType !== 'video'
                                  ? 'border-[#FF5A1F] bg-orange-50/70'
                                  : 'border-neutral-300 bg-white'
                              }`}
                            >
                              <div className="font-bold text-[#0D0E12]">Image Banner</div>
                              <div className="font-mono-num text-neutral-600 mt-0.5">
                                {formatInrSmart(pricing.main_banner.monthlyPrice)}/mo · {formatInrSmart(pricing.main_banner.cpcPrice)} CPC
                              </div>
                            </button>
                            <button
                              type="button"
                              disabled={!canAddVideoAddon}
                              onClick={() => {
                                if (!canAddVideoAddon) return;
                                setForm((prev) => ({
                                  ...prev,
                                  mediaType: 'video',
                                  slotNumber: eligibleVideoSlots.includes(Number(prev.slotNumber))
                                    ? prev.slotNumber
                                    : String(eligibleVideoSlots[0]),
                                  budget:
                                    prev.pricingModel === 'monthly'
                                      ? String(pricing.main_banner.videoMonthlyPrice ?? 1800)
                                      : prev.budget,
                                }));
                              }}
                              className={`p-3 rounded-xl border text-left text-xs transition-colors ${
                                !canAddVideoAddon
                                  ? 'border-neutral-200 bg-neutral-100 text-neutral-400 cursor-not-allowed opacity-75'
                                  : form.mediaType === 'video'
                                    ? 'border-[#FF5A1F] bg-orange-50/70 cursor-pointer'
                                    : 'border-neutral-300 bg-white cursor-pointer'
                              }`}
                            >
                              <div className={`font-bold flex items-center justify-between gap-2 ${canAddVideoAddon ? 'text-[#0D0E12]' : 'text-neutral-500'}`}>
                                <span>Video Banner (Add-On)</span>
                                <span className={`font-mono-num ${canAddVideoAddon ? 'text-[#FF5A1F]' : 'text-neutral-400'}`}>
                                  {formatPerDay(pricing.main_banner.videoMonthlyPrice ?? 1800)}
                                </span>
                              </div>
                              <div className="font-mono-num text-neutral-500 mt-0.5">
                                Separate charge: {formatInrSmart(pricing.main_banner.videoMonthlyPrice ?? 1800)}/mo · {formatInrSmart(pricing.main_banner.videoCpcPrice ?? 5)} CPC
                              </div>
                            </button>
                          </div>
                          {!canAddVideoAddon ? (
                            <p className="mt-2 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                              Video Banner is unlocked only after you place and pay for a <strong>Main Banner Image</strong> ad. Both image and video carry separate charges.
                            </p>
                          ) : (
                            <p className="mt-2 text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                              Eligible for Video Add-On on your image banner slot(s): <strong>#{eligibleVideoSlots.join(', #')}</strong> (charged separately at {formatPerDay(pricing.main_banner.videoMonthlyPrice ?? 1800)}).
                            </p>
                          )}
                        </div>
                        <label className="block text-xs font-semibold mb-1.5">
                          {form.mediaType === 'video' ? 'Select Your Booked Image Slot for Video Add-On' : 'Preferred Homepage Slide Slot (1–6)'}
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                          {data.slots.map((s) => {
                            const disabledForVideo = form.mediaType === 'video' && !eligibleVideoSlots.includes(s.slotNumber);
                            return (
                              <button
                                key={s.slotNumber}
                                type="button"
                                disabled={disabledForVideo}
                                onClick={() => setForm({ ...form, slotNumber: String(s.slotNumber) })}
                                className={`py-2 px-3 rounded-lg border text-left text-xs font-mono-num ${
                                  disabledForVideo
                                    ? 'border-neutral-200 bg-neutral-100 text-neutral-400 cursor-not-allowed opacity-60'
                                    : form.slotNumber === String(s.slotNumber)
                                      ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white cursor-pointer'
                                      : s.occupied
                                        ? 'border-amber-300 bg-amber-50/60 text-neutral-900 cursor-pointer'
                                        : 'border-neutral-300 bg-white cursor-pointer'
                                }`}
                              >
                                <div className="font-semibold">Slot #{s.slotNumber}</div>
                                <div className={`text-[10px] mt-0.5 ${
                                  disabledForVideo
                                    ? 'text-neutral-400'
                                    : form.slotNumber === String(s.slotNumber)
                                      ? 'text-white/90'
                                      : s.occupied
                                        ? 'text-amber-800'
                                        : 'text-emerald-700'
                                }`}>
                                  {eligibleVideoSlots.includes(s.slotNumber) && form.mediaType === 'video'
                                    ? 'Your Slot'
                                    : s.occupied && s.endDate
                                      ? `Till ${formatShortDate(s.endDate).replace(/\s+\d{4}$/, '')} (${s.daysLeft ?? 0}d)`
                                      : 'Available'}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {form.format === 'sponsored_reminder' && (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold mb-1.5">Max Views Per Session</label>
                        <input type="number" min={1} max={10} value={form.frequencyCapPerSession} onChange={(e) => setForm({ ...form, frequencyCapPerSession: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm font-mono-num" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1.5">Cooldown Between Reminders (min)</label>
                        <input type="number" min={1} max={1440} value={form.cooldownMinutes} onChange={(e) => setForm({ ...form, cooldownMinutes: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm font-mono-num" />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input required placeholder="Campaign Headline *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
                    <input required type="url" placeholder="Target Website URL (https://...) *" value={form.targetWebsiteUrl} onChange={(e) => setForm({ ...form, targetWebsiteUrl: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
                  </div>

                  <textarea rows={2} placeholder="Short ad description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">
                        {form.pricingModel === 'monthly' ? 'Monthly Package (INR)' : 'Campaign Budget (INR) *'}
                      </label>
                      <input
                        required
                        type="number"
                        min={form.pricingModel === 'monthly' ? currentMonthlyPrice : 500}
                        disabled={form.pricingModel === 'monthly'}
                        value={form.pricingModel === 'monthly' ? currentMonthlyPrice : form.budget}
                        onChange={(e) => setForm({ ...form, budget: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm font-mono-num disabled:bg-neutral-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">Start Date</label>
                      <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1.5">End Date</label>
                      <input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-neutral-100">
                    <input placeholder="Media URL (/uploads/... or https://...)" value={form.mediaUrl} onChange={(e) => setForm({ ...form, mediaUrl: e.target.value })} className="flex-1 min-w-[220px] px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-neutral-300 text-xs font-semibold cursor-pointer hover:bg-neutral-50">
                      <Upload className="w-4 h-4" /> {uploading ? 'Uploading...' : 'Upload Banner / Video'}
                      <input
                        type="file"
                        accept="image/*,video/*,.mp4,.webm,.mov,.m4v,.ogv"
                        className="hidden"
                        onChange={(e) => {
                          const picked = e.target.files?.[0];
                          e.target.value = '';
                          handleFileUpload(picked);
                        }}
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={creating || (form.format === 'video_ad' && Boolean(data.videoSchedule?.isFull))}
                    className="px-6 py-3 rounded-lg bg-[#FF5A1F] text-white text-sm font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {form.format === 'video_ad' && data.videoSchedule?.isFull
                      ? 'All 3 Video Ad Slots Occupied'
                      : creating
                        ? 'Creating...'
                        : 'Create Campaign & Proceed to Payment'}
                  </button>
                </form>
              )}

              {tab === 'payments' && (
                <div className="space-y-4">
                  <h2 className="font-display text-2xl font-bold">Payment History &amp; UPI QR</h2>
                  <UpiPaymentPanel config={data.upiConfig} amountInr={0} note="ADWAFA Ad Wallet" compact />
                  <div className="bg-white border border-neutral-200 rounded-xl p-4 text-xs text-neutral-600">
                    <strong>Razorpay Status:</strong> {data.integrations.razorpay.message}
                  </div>
                  <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                        <tr>
                          <th className="py-3 px-4">Description</th>
                          <th className="py-3 px-4">Provider &amp; Ref</th>
                          <th className="py-3 px-4 text-right">Amount</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {data.payments.length === 0 ? (
                          <tr><td colSpan={5} className="py-8 text-center text-neutral-500">No payments recorded yet.</td></tr>
                        ) : (
                          data.payments.map((p) => (
                            <tr key={p.id}>
                              <td className="py-3 px-4 font-medium">{p.description}</td>
                              <td className="py-3 px-4 font-mono-num">{p.provider} · {p.referenceNumber}</td>
                              <td className="py-3 px-4 text-right font-mono-num font-semibold">{formatInr(p.amountInr, 2)}</td>
                              <td className="py-3 px-4 capitalize">{p.status.replace(/_/g, ' ')}</td>
                              <td className="py-3 px-4 font-mono-num">{new Date(p.createdAt).toLocaleDateString('en-IN')}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'invoices' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-2xl font-bold">Invoices (GST)</h2>
                    <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 text-xs font-semibold cursor-pointer">
                      <Printer className="w-3.5 h-3.5" /> Print Invoices
                    </button>
                  </div>
                  <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                        <tr>
                          <th className="py-3 px-4">Invoice #</th>
                          <th className="py-3 px-4">Description</th>
                          <th className="py-3 px-4 text-right">Subtotal</th>
                          <th className="py-3 px-4 text-right">GST (18%)</th>
                          <th className="py-3 px-4 text-right">Total</th>
                          <th className="py-3 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {data.invoices.length === 0 ? (
                          <tr><td colSpan={6} className="py-8 text-center text-neutral-500">No invoices generated yet.</td></tr>
                        ) : (
                          data.invoices.map((inv) => (
                            <tr key={inv.id}>
                              <td className="py-3 px-4 font-mono-num font-semibold">{inv.invoiceNumber}</td>
                              <td className="py-3 px-4">{inv.lineDescription}</td>
                              <td className="py-3 px-4 text-right font-mono-num">{formatInr(inv.subtotalInr, 2)}</td>
                              <td className="py-3 px-4 text-right font-mono-num">{formatInr(inv.gstAmountInr, 2)}</td>
                              <td className="py-3 px-4 text-right font-mono-num font-bold">{formatInr(inv.totalInr, 2)}</td>
                              <td className="py-3 px-4 capitalize font-semibold">{inv.status}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* PAYMENT MODAL (DIRECT UPI QR + APP DEEP LINKS + RAZORPAY) */}
      {payingCampaign && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 space-y-4 border border-neutral-200 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-xl font-bold">Complete Payment</h3>
                <p className="text-xs text-neutral-500 mt-0.5">{payingCampaign.title}</p>
              </div>
              <button type="button" onClick={() => setPayingCampaign(null)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            <UpiPaymentPanel
              config={data?.upiConfig}
              amountInr={payingCampaign.budget}
              note={payingCampaign.title}
              transactionRef={payingCampaign.id}
              compact
            />

            {data?.integrations.razorpay.configured ? (
              <button
                type="button"
                disabled={payingBusy}
                onClick={() => handleRazorpayPay(payingCampaign)}
                className="w-full py-2.5 rounded-lg border border-neutral-300 bg-white hover:border-[#FF5A1F] text-[#0D0E12] text-xs font-semibold cursor-pointer"
              >
                {payingBusy ? 'Opening Razorpay...' : 'Or Pay Securely With Razorpay'}
              </button>
            ) : (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <strong>Online Razorpay payment is not configured yet.</strong> Please pay using Direct UPI QR / Bank transfer above and submit your UTR reference below for Owner verification.
              </div>
            )}

            <form onSubmit={handleManualPay} className="space-y-3 pt-3 border-t border-neutral-200">
              <div className="space-y-1">
                <label className="block text-xs font-semibold">Enter 12-Digit UPI UTR / Transaction Reference ID *</label>
                <input
                  required
                  minLength={6}
                  value={manualRef}
                  onChange={(e) => setManualRef(e.target.value)}
                  placeholder="e.g. 432198765432"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm font-mono-num"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-neutral-300 hover:border-[#FF5A1F] bg-neutral-50 font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#FF5A1F]" />
                  <span>{uploadingShot ? 'Uploading...' : screenshotUrl ? 'Screenshot Attached ✓' : 'Attach Screenshot (Optional)'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={uploadingShot}
                    onChange={(e) => {
                      handlePaymentScreenshotUpload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                {screenshotUrl && (
                  <a href={screenshotUrl} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-[#FF5A1F] hover:underline">
                    View Screenshot
                  </a>
                )}
              </div>

              <button
                type="submit"
                disabled={payingBusy || uploadingShot}
                className="w-full py-2.5 rounded-lg bg-[#0D0E12] hover:bg-[#232630] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {payingBusy ? 'Submitting...' : 'Submit UTR For Verification'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
