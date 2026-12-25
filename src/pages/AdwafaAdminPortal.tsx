import { useCallback, useEffect, useState } from 'react';
import { apiUrl, SIGNED_UPLOAD_THRESHOLD_BYTES, uploadLargeMediaViaSignedUrl } from '../lib/api';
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
  Check,
  CreditCard,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Pause,
  Play,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { BrandLogo, DEFAULT_LOGO_ALT, DEFAULT_LOGO_HEIGHT, DEFAULT_LOGO_URL } from '../components/BrandLogo';
import { ResilientImage } from '../components/ResilientImage';
import { UpiPaymentPanel } from '../components/UpiPaymentPanel';
import { PasswordInput } from '../components/PasswordInput';
import { extractIndianMobile10, UPI_HANDLES } from '../lib/upi';
import { formatInr, formatInrSmart, formatPerDay, getAdTimingInfo } from '../lib/formatters';
import type {
  ActivityLog,
  AdPricingConfig,
  Campaign,
  ContactInquiry,
  IntegrationStatus,
  InvoiceRecord,
  MainBannerSlot,
  MediaAsset,
  OwnerVideoAd,
  PaymentRecord,
  ServiceRequest,
  SiteContent,
  TrackingEvent,
  UpiPaymentConfig,
  UserAccount,
} from '../types/adwafa';

interface AdminOverview {
  metrics: {
    totalRevenueInr: number;
    monthlyIncomeInr: number;
    pendingPaymentsCount: number;
    totalAdvertisers: number;
    totalCampaigns: number;
    activeCampaigns: number;
    pendingReviewCount: number;
    totalImpressions: number;
    totalClicks: number;
    totalVideoViews: number;
    totalBlockedClicks: number;
    newInquiriesCount: number;
    newServiceRequestsCount: number;
  };
  advertisers: UserAccount[];
  campaigns: Campaign[];
  mainBannerSlots: MainBannerSlot[];
  payments: PaymentRecord[];
  invoices: InvoiceRecord[];
  inquiries: ContactInquiry[];
  serviceRequests: ServiceRequest[];
  mediaAssets: MediaAsset[];
  ownerVideoAds?: OwnerVideoAd[];
  trackingEvents: TrackingEvent[];
  pricing: AdPricingConfig;
  content: SiteContent;
  upiConfig: UpiPaymentConfig;
  activityLogs: ActivityLog[];
  integrations: IntegrationStatus;
}

type AdminTab =
  | 'overview'
  | 'slots'
  | 'ownervideos'
  | 'campaigns'
  | 'pricing'
  | 'payments'
  | 'services'
  | 'inquiries'
  | 'media'
  | 'cms'
  | 'advertisers'
  | 'integrations';

export function AdwafaAdminPortal({ onNavigate, onPublicRefresh }: { onNavigate: (p: string) => void; onPublicRefresh: () => void }) {
  const { authFetch, clearSession, token } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const [pricingDraft, setPricingDraft] = useState<AdPricingConfig | null>(null);
  const [cmsDraft, setCmsDraft] = useState<SiteContent | null>(null);
  const [upiDraft, setUpiDraft] = useState<UpiPaymentConfig | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [mediaTitle, setMediaTitle] = useState('');
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);
  const [savingSlot, setSavingSlot] = useState<number | null>(null);
  const [slotDrafts, setSlotDrafts] = useState<Record<number, MainBannerSlot>>({});
  const [uploadingOwnerVid, setUploadingOwnerVid] = useState(false);
  const [savingOwnerVid, setSavingOwnerVid] = useState(false);
  const [ownerVidDraft, setOwnerVidDraft] = useState({
    title: '',
    description: '',
    ctaLabel: 'Visit Website',
    targetWebsiteUrl: 'https://',
    mediaUrl: '',
    mediaType: 'video' as 'video' | 'image',
  });
  const [currentPassword, setCurrentPassword] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await authFetch('/api/admin/overview');
      if (resp.ok) {
        const json = (await resp.json()) as AdminOverview;
        setData(json);
        setPricingDraft(json.pricing);
        setCmsDraft(json.content);
        setUpiDraft(json.upiConfig);
        const nextDrafts: Record<number, MainBannerSlot> = {};
        for (const s of json.mainBannerSlots) {
          nextDrafts[s.slotNumber] = { ...s };
        }
        setSlotDrafts(nextDrafts);
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const refreshAll = async () => {
    await loadData();
    onPublicRefresh();
  };

  const handleExportCsv = async (type: 'campaigns' | 'payments' | 'inquiries' | 'tracking') => {
    if (!token) return;
    const resp = await authFetch(`/api/admin/export/${type}`);
    if (!resp.ok) return;
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `adwafa-${type}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const uploadMediaFile = (
    file: File,
    title?: string
  ): Promise<{ asset?: MediaAsset; error?: string }> => {
    const isVideo = file.type.startsWith('video/') || /\.(mp4|m4v|webm|mov|ogv|mkv)$/i.test(file.name);
    const maxBytes = isVideo ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      return Promise.resolve({
        error: isVideo
          ? 'Video size must be 50 MB or less. Please compress the video and try again.'
          : 'Image size must be 10 MB or less.',
      });
    }
    if (file.size > SIGNED_UPLOAD_THRESHOLD_BYTES) {
      setUploadProgress(0);
      return uploadLargeMediaViaSignedUrl({
        file,
        title,
        authFetch,
        onProgress: (pct) => setUploadProgress(pct),
      }).then((result) => {
        if (result.asset) {
          setTimeout(() => setUploadProgress(null), 600);
        } else {
          setUploadProgress(null);
        }
        return result;
      });
    }
    return new Promise((resolve) => {
      setUploadProgress(0);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', apiUrl('/api/upload-binary'));
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
      if (title && title.trim()) {
        xhr.setRequestHeader('X-Media-Title', encodeURIComponent(title.trim()));
      }
      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          setUploadProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
        }
      };
      xhr.onload = () => {
        setUploadProgress(100);
        let json: { asset?: MediaAsset; error?: string } = {};
        try {
          json = JSON.parse(xhr.responseText);
        } catch {
          json = { error: `Upload failed (HTTP ${xhr.status}).` };
        }
        if (xhr.status < 200 || xhr.status >= 300 || !json.asset) {
          setUploadProgress(null);
          resolve({ error: json.error || `Upload failed (HTTP ${xhr.status}).` });
          return;
        }
        setTimeout(() => setUploadProgress(null), 600);
        resolve({ asset: json.asset });
      };
      xhr.onerror = () => {
        setUploadProgress(null);
        resolve({ error: 'Network error during upload. Please try again.' });
      };
      xhr.send(file);
    });
  };

  const handleMediaUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingMedia(true);
    try {
      const { asset, error } = await uploadMediaFile(file, mediaTitle);
      if (asset) {
        setMediaTitle('');
        setData((prev) => (prev ? { ...prev, mediaAssets: [asset, ...prev.mediaAssets] } : prev));
        setNotice(
          `Uploaded "${asset.fileName}" (${(asset.sizeBytes / (1024 * 1024)).toFixed(2)} MB) to ${
            asset.storageProvider === 'cloud_storage' ? 'Supabase Storage (adwafa-media)' : 'local disk'
          }.`
        );
      } else {
        setNotice(error || 'Upload failed.');
      }
    } catch (err) {
      setNotice(err instanceof Error ? `Upload failed: ${err.message}` : 'Upload failed. Please try again.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const updateSlotDraft = (slotNumber: number, patch: Partial<MainBannerSlot>) => {
    setSlotDrafts((prev) => {
      const existing = prev[slotNumber] || data?.mainBannerSlots.find((s) => s.slotNumber === slotNumber);
      if (!existing) return prev;
      return { ...prev, [slotNumber]: { ...existing, ...patch } };
    });
  };

  const handleSlotMediaUpload = async (slotNumber: number, file: File | undefined) => {
    if (!file) return;
    setUploadingSlot(slotNumber);
    try {
      const { asset, error } = await uploadMediaFile(file);
      if (asset) {
        updateSlotDraft(slotNumber, {
          fallbackImageUrl: asset.fileUrl,
          fallbackMediaType: asset.mediaType,
        });
        setData((prev) => (prev ? { ...prev, mediaAssets: [asset, ...prev.mediaAssets] } : prev));
        setNotice(`Slot #0${slotNumber} ${asset.mediaType} uploaded! Click "Save Slot #0${slotNumber}" to publish live.`);
      } else {
        setNotice(error || 'Slot media upload failed.');
      }
    } catch (err) {
      setNotice(err instanceof Error ? `Upload failed: ${err.message}` : 'Slot media upload failed.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const saveSlotChanges = async (slotNumber: number) => {
    const draft = slotDrafts[slotNumber];
    if (!draft) return;
    setSavingSlot(slotNumber);
    try {
      const resp = await authFetch(`/api/admin/slots/${slotNumber}`, {
        method: 'PUT',
        body: JSON.stringify({
          campaignId: draft.campaignId || null,
          fallbackTag: draft.fallbackTag,
          fallbackHeading: draft.fallbackHeading,
          fallbackDescription: draft.fallbackDescription,
          fallbackCtaLabel: draft.fallbackCtaLabel,
          fallbackCtaPath: draft.fallbackCtaPath,
          fallbackImageUrl: draft.fallbackImageUrl,
          fallbackMediaType:
            draft.fallbackMediaType ||
            (/\.(mp4|m4v|webm|mov|ogv|mkv)(\?|$)/i.test(draft.fallbackImageUrl || '') ? 'video' : 'image'),
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setNotice(json.error || `Could not save Slide Slot #0${slotNumber}.`);
      } else {
        setNotice(`Slide Slot #0${slotNumber} saved live! Visitors will now see your updated banner & website.`);
        await refreshAll();
      }
    } catch (err) {
      setNotice(err instanceof Error ? `Could not save slot: ${err.message}` : 'Could not save slot.');
    } finally {
      setSavingSlot(null);
    }
  };

  const resetBannerSlot = async (slotNumber: number) => {
    const resp = await authFetch(`/api/admin/slots/${slotNumber}/clear`, { method: 'DELETE' });
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      setNotice(json.error || `Could not reset Slide Slot #0${slotNumber}.`);
    } else {
      setNotice(`Reset Slide Slot #0${slotNumber} back to default.`);
      await refreshAll();
    }
  };

  const handleOwnerVidUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingOwnerVid(true);
    try {
      const { asset, error } = await uploadMediaFile(file);
      if (asset) {
        setOwnerVidDraft((prev) => ({
          ...prev,
          mediaUrl: asset.fileUrl,
          mediaType: asset.mediaType,
        }));
        setData((prev) => (prev ? { ...prev, mediaAssets: [asset, ...prev.mediaAssets] } : prev));
        setNotice(`Uploaded ${asset.fileName}! Fill title & website link, then click "Add Video Ad".`);
      } else {
        setNotice(error || 'Video upload failed.');
      }
    } catch (err) {
      setNotice(err instanceof Error ? `Upload failed: ${err.message}` : 'Video upload failed.');
    } finally {
      setUploadingOwnerVid(false);
    }
  };

  const saveOwnerVideoAd = async () => {
    if (!ownerVidDraft.title.trim() || !ownerVidDraft.mediaUrl.trim()) {
      setNotice('Please enter a title and upload a video (or paste a media URL).');
      return;
    }
    setSavingOwnerVid(true);
    try {
      const resp = await authFetch('/api/admin/owner-video-ads', {
        method: 'POST',
        body: JSON.stringify({
          ...ownerVidDraft,
          targetWebsiteUrl: ownerVidDraft.targetWebsiteUrl === 'https://' ? '' : ownerVidDraft.targetWebsiteUrl,
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setNotice(json.error || 'Could not add owner video ad.');
      } else {
        setOwnerVidDraft({
          title: '',
          description: '',
          ctaLabel: 'Visit Website',
          targetWebsiteUrl: 'https://',
          mediaUrl: '',
          mediaType: 'video',
        });
        setNotice('Owner Video Ad saved live! It will show automatically when no paid video ad is running.');
        await refreshAll();
      }
    } finally {
      setSavingOwnerVid(false);
    }
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice('Please select an image file (PNG, JPG, WebP, or GIF) for the logo.');
      return;
    }
    setUploadingLogo(true);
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
        setCmsDraft((prev) => (prev ? { ...prev, logoUrl: json.asset.fileUrl } : prev));
        setData((prev) =>
          prev ? { ...prev, mediaAssets: [json.asset as MediaAsset, ...prev.mediaAssets] } : prev
        );
        setNotice('Logo uploaded! Review the live preview below and click "Save Logo Live" to publish.');
      } else {
        setNotice(json.error || 'Logo upload failed.');
      }
    } catch {
      setNotice('Logo upload failed. Please try again.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const saveCmsContent = async () => {
    if (!cmsDraft) return;
    const resp = await authFetch('/api/admin/content', { method: 'PUT', body: JSON.stringify(cmsDraft) });
    const json = await resp.json().catch(() => ({}));
    if (resp.ok) {
      setNotice('Logo & Website CMS content saved live!');
      await refreshAll();
    } else {
      setNotice(json.error || 'Failed to save CMS changes.');
    }
  };

  const handleQrUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice('Please select an image file (PNG, JPG, WebP) for the QR code.');
      return;
    }
    setUploadingQr(true);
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
        setUpiDraft((prev) => (prev ? { ...prev, customQrUrl: json.asset.fileUrl, preferCustomQr: true } : prev));
        setData((prev) => (prev ? { ...prev, mediaAssets: [json.asset as MediaAsset, ...prev.mediaAssets] } : prev));
        setNotice('QR code image uploaded! Click "Save UPI & QR Settings" to publish live.');
      } else {
        setNotice(json.error || 'QR upload failed.');
      }
    } finally {
      setUploadingQr(false);
    }
  };

  const saveUpiConfig = async () => {
    if (!upiDraft) return;
    const resp = await authFetch('/api/admin/upi-config', { method: 'PUT', body: JSON.stringify(upiDraft) });
    const json = await resp.json().catch(() => ({}));
    if (resp.ok) {
      setNotice('UPI & QR Code payment settings saved live!');
      await refreshAll();
    } else {
      setNotice(json.error || 'Could not save UPI settings.');
    }
  };

  const changeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newAdminPassword.length < 8) {
      setNotice('New admin password must be at least 8 characters long.');
      return;
    }
    if (newAdminPassword !== confirmAdminPassword) {
      setNotice('New password and confirm password do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const resp = await authFetch('/api/admin/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword: newAdminPassword }),
      });
      const json = await resp.json().catch(() => ({}));
      if (resp.ok) {
        setCurrentPassword('');
        setNewAdminPassword('');
        setConfirmAdminPassword('');
        setNotice('Admin password updated and saved to Supabase!');
      } else {
        setNotice(json.error || 'Could not update admin password.');
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'overview', label: 'Overview & Analytics', icon: LayoutDashboard },
    { id: 'slots', label: '6 Banner Slots', icon: LayoutTemplate },
    { id: 'ownervideos', label: 'Owner Video Ads', icon: Film },
    { id: 'campaigns', label: 'Campaigns', icon: Megaphone, badge: data?.metrics.pendingReviewCount || undefined },
    { id: 'pricing', label: 'Pricing (INR)', icon: CreditCard },
    { id: 'payments', label: 'Payments & UPI QR', icon: FileText, badge: data?.metrics.pendingPaymentsCount || undefined },
    { id: 'services', label: 'Video & Social Briefs', icon: Sparkles, badge: data?.metrics.newServiceRequestsCount || undefined },
    { id: 'inquiries', label: 'Contact Inquiries', icon: Mail, badge: data?.metrics.newInquiriesCount || undefined },
    { id: 'media', label: 'Media Library', icon: ImageIcon },
    { id: 'cms', label: 'Logo & Website CMS', icon: Settings },
    { id: 'advertisers', label: 'Advertisers', icon: Users },
    { id: 'integrations', label: 'Integrations & Anti-Bot', icon: ShieldCheck },
  ];

  const formatBreakdown = data
    ? ['main_banner', 'small_banner', 'sponsored_reminder', 'video_ad'].map((fmt) => {
        const list = data.campaigns.filter((c) => c.format === fmt);
        return {
          format: fmt.replace(/_/g, ' '),
          impressions: list.reduce((s, c) => s + c.impressions, 0),
          clicks: list.reduce((s, c) => s + c.clicks, 0),
          views: list.reduce((s, c) => s + c.videoViews, 0),
        };
      })
    : [];

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0D0E12] flex">
      <aside className="hidden lg:flex w-64 flex-col bg-[#0D0E12] text-neutral-300 border-r border-neutral-800 shrink-0">
        <div className="h-16 px-4 flex items-center justify-between border-b border-neutral-800">
          <BrandLogo dark onClick={() => onNavigate('/')} />
          <span className="text-[11px] font-semibold text-[#FF5A1F]">Owner</span>
        </div>
        <nav className="flex-1 py-3 px-2.5 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                  tab === item.id ? 'bg-[#FF5A1F] text-white' : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge ? <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/15">{item.badge}</span> : null}
              </button>
            );
          })}
        </nav>
        <div className="p-3 border-t border-neutral-800">
          <button
            type="button"
            onClick={async () => { await clearSession(); onNavigate('/'); }}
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
            <div className="py-3 space-y-1 flex-1 overflow-y-auto">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setTab(item.id); setMobileMenu(false); }}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs ${tab === item.id ? 'bg-[#FF5A1F]' : ''}`}
                >
                  {item.label}
                </button>
              ))}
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
              <span className="text-neutral-500">Owner Admin</span>
              <span className="mx-2 text-neutral-400">/</span>
              <span className="font-semibold">{navItems.find((n) => n.id === tab)?.label}</span>
            </div>
          </div>
          <button type="button" onClick={() => onNavigate('/')} className="text-xs font-semibold text-neutral-600 hover:text-[#0D0E12] cursor-pointer whitespace-nowrap">
            View Public Site →
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {notice && (
            <div className="bg-white border border-neutral-200 rounded-xl p-3.5 text-xs flex items-center justify-between">
              <span>{notice}</span>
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
                    <h1 className="font-display text-2xl font-bold">ADWAFA Command Overview</h1>
                    <div className="flex flex-wrap gap-2">
                      {(['campaigns', 'payments', 'inquiries', 'tracking'] as const).map((csvType) => (
                        <button
                          key={csvType}
                          type="button"
                          onClick={() => handleExportCsv(csvType)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold capitalize cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> {csvType} CSV
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[
                      { label: 'Total Verified Revenue', value: formatInr(data.metrics.totalRevenueInr, 2) },
                      { label: 'Monthly Income (INR)', value: formatInr(data.metrics.monthlyIncomeInr, 2) },
                      { label: 'Active Campaigns', value: `${data.metrics.activeCampaigns} / ${data.metrics.totalCampaigns}` },
                      { label: 'Advertisers', value: String(data.metrics.totalAdvertisers) },
                      { label: 'Total Impressions', value: data.metrics.totalImpressions.toLocaleString('en-IN') },
                      { label: 'Valid Clicks', value: data.metrics.totalClicks.toLocaleString('en-IN') },
                      { label: 'Video Views', value: data.metrics.totalVideoViews.toLocaleString('en-IN') },
                      { label: 'Blocked Bot Clicks', value: String(data.metrics.totalBlockedClicks) },
                    ].map((card) => (
                      <div key={card.label} className="bg-white border border-neutral-200 rounded-xl p-4">
                        <div className="text-xs text-neutral-500">{card.label}</div>
                        <div className="font-mono-num text-xl font-bold text-[#0D0E12] mt-1">{card.value}</div>
                      </div>
                    ))}
                  </div>

                  <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-4">
                    <h2 className="font-semibold text-sm">Real Performance by Ad Format</h2>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={formatBreakdown}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                          <XAxis dataKey="format" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="impressions" fill="#0D0E12" name="Impressions" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="clicks" fill="#FF5A1F" name="Valid Clicks" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="views" fill="#6B7280" name="Video Views" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'slots' && (
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display text-2xl font-bold">Manage 6 Independent Main Banner Slide Slots</h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      Your own banner stays live permanently whenever no paid ad is assigned — any advertiser can still book this slot anytime, and their paid ad will automatically replace yours until their end date.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                    {data.mainBannerSlots.map((slot) => {
                      const draft = slotDrafts[slot.slotNumber] || slot;
                      const isVideoPreview =
                        draft.fallbackMediaType === 'video' ||
                        /\.(mp4|m4v|webm|mov|ogv|mkv)(\?|$)/i.test(draft.fallbackImageUrl || '');
                      const busyUpload = uploadingSlot === slot.slotNumber;
                      const busySave = savingSlot === slot.slotNumber;
                      const assignedCamp = draft.campaignId
                        ? data.campaigns.find((c) => c.id === draft.campaignId)
                        : undefined;
                      const slotTiming = assignedCamp ? getAdTimingInfo(assignedCamp.endDate) : null;
                      return (
                        <div key={slot.slotNumber} className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono-num text-sm font-bold">Slide Slot #0{slot.slotNumber}</span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {slotTiming?.isBooked && (
                                <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-mono-num font-semibold">
                                  {slotTiming.shortLabel}
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded font-semibold ${
                                  draft.campaignId
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-orange-50 text-[#FF5A1F] border border-orange-200'
                                }`}
                              >
                                {draft.campaignId ? 'Paid Ad Assigned' : 'Your Own Banner / Website'}
                              </span>
                            </div>
                          </div>

                          <div className="aspect-[16/7] rounded-lg overflow-hidden bg-neutral-900 relative">
                            {isVideoPreview ? (
                              <video
                                src={draft.fallbackImageUrl}
                                muted
                                loop
                                autoPlay
                                playsInline
                                controls
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <ResilientImage
                                src={draft.fallbackImageUrl}
                                alt={draft.fallbackHeading}
                                fallbackTitle={`Slot ${slot.slotNumber}`}
                                className="w-full h-full object-cover"
                              />
                            )}
                            <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-mono-num uppercase">
                              {isVideoPreview ? 'Video' : 'Image'}
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            <label className="block font-semibold">1. Paid Advertiser Campaign (Optional)</label>
                            <select
                              value={draft.campaignId ?? ''}
                              onChange={async (e) => {
                                const nextId = e.target.value || null;
                                updateSlotDraft(slot.slotNumber, { campaignId: nextId });
                                const resp = await authFetch(`/api/admin/slots/${slot.slotNumber}`, {
                                  method: 'PUT',
                                  body: JSON.stringify({ campaignId: nextId }),
                                });
                                const json = await resp.json().catch(() => ({}));
                                if (!resp.ok) {
                                  setNotice(json.error || 'Could not update slot. Verify payment first.');
                                  updateSlotDraft(slot.slotNumber, { campaignId: slot.campaignId });
                                } else {
                                  setNotice(
                                    nextId
                                      ? `Assigned campaign to Slide Slot #0${slot.slotNumber}`
                                      : `Slide Slot #0${slot.slotNumber} now shows your own banner & website.`
                                  );
                                  refreshAll();
                                }
                              }}
                              className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white"
                            >
                              <option value="">— Show My Own Banner / Website (No Paid Ad) —</option>
                              {data.campaigns.filter((c) => c.format === 'main_banner').map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.companyName} — {c.title} ({c.paymentStatus === 'paid' ? c.status : 'UNPAID — verify payment first'})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="border-t border-neutral-200 pt-3 space-y-3">
                            <div className="font-semibold text-neutral-800">
                              2. Your Own Banner Details (Shown when no paid ad is active)
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <label className="space-y-1">
                                <span className="font-medium text-neutral-600">Small Top Tag</span>
                                <input
                                  value={draft.fallbackTag}
                                  onChange={(e) => updateSlotDraft(slot.slotNumber, { fallbackTag: e.target.value })}
                                  placeholder="e.g. Slot 01 · Featured Offer"
                                  className="w-full px-3 py-2 rounded-lg border border-neutral-300"
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="font-medium text-neutral-600">Button Text</span>
                                <input
                                  value={draft.fallbackCtaLabel}
                                  onChange={(e) => updateSlotDraft(slot.slotNumber, { fallbackCtaLabel: e.target.value })}
                                  placeholder="e.g. Visit Website"
                                  className="w-full px-3 py-2 rounded-lg border border-neutral-300"
                                />
                              </label>
                            </div>

                            <label className="block space-y-1">
                              <span className="font-medium text-neutral-600">Banner Heading</span>
                              <input
                                value={draft.fallbackHeading}
                                onChange={(e) => updateSlotDraft(slot.slotNumber, { fallbackHeading: e.target.value })}
                                placeholder="Main headline for your banner"
                                className="w-full px-3 py-2 rounded-lg border border-neutral-300"
                              />
                            </label>

                            <label className="block space-y-1">
                              <span className="font-medium text-neutral-600">Description</span>
                              <textarea
                                rows={2}
                                value={draft.fallbackDescription}
                                onChange={(e) => updateSlotDraft(slot.slotNumber, { fallbackDescription: e.target.value })}
                                placeholder="Short description under the heading"
                                className="w-full px-3 py-2 rounded-lg border border-neutral-300"
                              />
                            </label>

                            <label className="block space-y-1">
                              <span className="font-medium text-neutral-600">
                                Website URL / Page Link (opens when visitor clicks button)
                              </span>
                              <input
                                value={draft.fallbackCtaPath}
                                onChange={(e) => updateSlotDraft(slot.slotNumber, { fallbackCtaPath: e.target.value })}
                                placeholder="https://yourwebsite.com  or  /banner-ads"
                                className="w-full px-3 py-2 rounded-lg border border-neutral-300 font-mono-num"
                              />
                            </label>

                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-medium text-neutral-600">Banner Image or Video</span>
                                <div className="inline-flex rounded-lg border border-neutral-300 overflow-hidden">
                                  <button
                                    type="button"
                                    onClick={() => updateSlotDraft(slot.slotNumber, { fallbackMediaType: 'image' })}
                                    className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                                      !isVideoPreview ? 'bg-[#0D0E12] text-white' : 'bg-white text-neutral-600'
                                    }`}
                                  >
                                    Image
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateSlotDraft(slot.slotNumber, { fallbackMediaType: 'video' })}
                                    className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                                      isVideoPreview ? 'bg-[#0D0E12] text-white' : 'bg-white text-neutral-600'
                                    }`}
                                  >
                                    Video
                                  </button>
                                </div>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <input
                                  value={draft.fallbackImageUrl}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateSlotDraft(slot.slotNumber, {
                                      fallbackImageUrl: val,
                                      fallbackMediaType: /\.(mp4|m4v|webm|mov|ogv|mkv)(\?|$)/i.test(val)
                                        ? 'video'
                                        : draft.fallbackMediaType || 'image',
                                    });
                                  }}
                                  placeholder="https://... (Supabase Storage URL)"
                                  className="flex-1 min-w-[180px] px-3 py-2 rounded-lg border border-neutral-300 font-mono-num"
                                />
                                {uploadingSlot === slot.slotNumber && uploadProgress !== null && (
                                  <div className="w-full space-y-1">
                                    <div className="flex justify-between text-[11px] font-medium text-neutral-600">
                                      <span>Uploading to Supabase Storage...</span>
                                      <span className="font-mono-num">{uploadProgress}%</span>
                                    </div>
                                    <div className="h-1.5 w-full bg-neutral-200 rounded-full overflow-hidden">
                                      <div
                                        className="h-full bg-[#FF5A1F] transition-all duration-150"
                                        style={{ width: `${uploadProgress}%` }}
                                      />
                                    </div>
                                  </div>
                                )}
                                <label
                                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 font-semibold whitespace-nowrap ${
                                    busyUpload ? 'opacity-60 cursor-wait' : 'hover:bg-neutral-50 cursor-pointer'
                                  }`}
                                >
                                  <Upload className="w-3.5 h-3.5" />
                                  {busyUpload ? 'Uploading...' : 'Upload'}
                                  <input
                                    type="file"
                                    accept="image/*,video/*,.mp4,.webm,.mov,.m4v,.ogv"
                                    className="hidden"
                                    disabled={busyUpload}
                                    onChange={(e) => {
                                      const picked = e.target.files?.[0];
                                      e.target.value = '';
                                      handleSlotMediaUpload(slot.slotNumber, picked);
                                    }}
                                  />
                                </label>
                              </div>
                              {data.mediaAssets.length > 0 && (
                                <select
                                  value=""
                                  onChange={(e) => {
                                    const asset = data.mediaAssets.find((m) => m.fileUrl === e.target.value);
                                    if (!asset) return;
                                    updateSlotDraft(slot.slotNumber, {
                                      fallbackImageUrl: asset.fileUrl,
                                      fallbackMediaType: asset.mediaType,
                                    });
                                  }}
                                  className="w-full px-3 py-1.5 rounded-lg border border-dashed border-neutral-300 bg-neutral-50 text-neutral-700"
                                >
                                  <option value="">Or pick from Media Library...</option>
                                  {data.mediaAssets.map((m) => (
                                    <option key={m.id} value={m.fileUrl}>
                                      [{m.mediaType.toUpperCase()}] {m.fileName}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busySave || busyUpload}
                                onClick={() => saveSlotChanges(slot.slotNumber)}
                                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] disabled:opacity-60 text-white font-semibold cursor-pointer"
                              >
                                <Check className="w-4 h-4" />
                                {busySave ? `Saving Slot #0${slot.slotNumber}...` : `Save Slot #0${slot.slotNumber} Live`}
                              </button>
                              <button
                                type="button"
                                disabled={busySave || busyUpload}
                                onClick={() => resetBannerSlot(slot.slotNumber)}
                                title="Delete custom banner & reset slot to default"
                                className="inline-flex items-center gap-1 px-3 py-2.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Reset
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {tab === 'ownervideos' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-2xl font-bold">Owner Fallback Video Ads</h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      Your videos stay live permanently whenever no paid advertiser video is active — any advertiser can still book the{' '}
                      <span className="font-mono-num">/video-ads</span> placement anytime (never shown as busy). Upload MP4/WebM/MOV (max 50 MB) or paste a URL.
                    </p>
                  </div>

                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4 text-xs max-w-3xl">
                    <div className="font-semibold text-sm text-[#0D0E12]">Add Your Own Video Ad</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="font-medium text-neutral-600">Video Title *</span>
                        <input
                          value={ownerVidDraft.title}
                          onChange={(e) => setOwnerVidDraft({ ...ownerVidDraft, title: e.target.value })}
                          placeholder="e.g. Grow Your Business With ADWAFA"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-medium text-neutral-600">Button Text</span>
                        <input
                          value={ownerVidDraft.ctaLabel}
                          onChange={(e) => setOwnerVidDraft({ ...ownerVidDraft, ctaLabel: e.target.value })}
                          placeholder="Visit Website"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300"
                        />
                      </label>
                    </div>
                    <label className="block space-y-1">
                      <span className="font-medium text-neutral-600">Website URL / Page Link</span>
                      <input
                        value={ownerVidDraft.targetWebsiteUrl}
                        onChange={(e) => setOwnerVidDraft({ ...ownerVidDraft, targetWebsiteUrl: e.target.value })}
                        placeholder="https://yourwebsite.com or /contact"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 font-mono-num"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-medium text-neutral-600">Short Description</span>
                      <textarea
                        rows={2}
                        value={ownerVidDraft.description}
                        onChange={(e) => setOwnerVidDraft({ ...ownerVidDraft, description: e.target.value })}
                        placeholder="Optional message shown under the video title"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300"
                      />
                    </label>
                    <div className="space-y-1.5">
                      <span className="font-medium text-neutral-600 block">Video / Image File *</span>
                      <div className="flex flex-wrap gap-2">
                        <input
                          value={ownerVidDraft.mediaUrl}
                          onChange={(e) => {
                            const val = e.target.value;
                            setOwnerVidDraft({
                              ...ownerVidDraft,
                              mediaUrl: val,
                              mediaType: /\.(mp4|m4v|webm|mov|ogv|mkv)(\?|$)/i.test(val) ? 'video' : ownerVidDraft.mediaType,
                            });
                          }}
                          placeholder="/uploads/... or https://..."
                          className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-neutral-300 font-mono-num"
                        />
                        <label
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 font-semibold whitespace-nowrap ${
                            uploadingOwnerVid ? 'opacity-60 cursor-wait' : 'hover:bg-neutral-50 cursor-pointer'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {uploadingOwnerVid ? 'Uploading...' : 'Upload Video'}
                          <input
                            type="file"
                            accept="video/*,image/*,.mp4,.webm,.mov,.m4v,.ogv"
                            className="hidden"
                            disabled={uploadingOwnerVid}
                            onChange={(e) => {
                              const picked = e.target.files?.[0];
                              e.target.value = '';
                              handleOwnerVidUpload(picked);
                            }}
                          />
                        </label>
                      </div>
                      {data.mediaAssets.length > 0 && (
                        <select
                          value=""
                          onChange={(e) => {
                            const asset = data.mediaAssets.find((m) => m.fileUrl === e.target.value);
                            if (!asset) return;
                            setOwnerVidDraft({
                              ...ownerVidDraft,
                              mediaUrl: asset.fileUrl,
                              mediaType: asset.mediaType,
                            });
                          }}
                          className="w-full px-3 py-1.5 rounded-lg border border-dashed border-neutral-300 bg-neutral-50 text-neutral-700"
                        >
                          <option value="">Or pick from Media Library...</option>
                          {data.mediaAssets.map((m) => (
                            <option key={m.id} value={m.fileUrl}>
                              [{m.mediaType.toUpperCase()}] {m.fileName}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    {uploadingOwnerVid && uploadProgress !== null && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-medium text-neutral-600">
                          <span>Uploading to Supabase Storage...</span>
                          <span className="font-mono-num">{uploadProgress}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-neutral-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#FF5A1F] transition-all duration-150"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={savingOwnerVid || uploadingOwnerVid}
                      onClick={saveOwnerVideoAd}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] disabled:opacity-60 text-white font-semibold cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      {savingOwnerVid ? 'Saving...' : 'Add Video Ad Live'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {(data.ownerVideoAds || []).length === 0 ? (
                      <div className="col-span-full bg-white border border-neutral-200 rounded-xl p-8 text-center text-xs text-neutral-500">
                        No owner fallback video ads added yet. Add one above to display whenever no paid video ad is running.
                      </div>
                    ) : (
                      (data.ownerVideoAds || []).map((ov) => (
                        <div key={ov.id} className="bg-white border border-neutral-200 rounded-xl overflow-hidden text-xs flex flex-col justify-between">
                          <div>
                            <div className="aspect-video bg-black relative">
                              {ov.mediaType === 'video' ? (
                                <video src={ov.mediaUrl} controls preload="metadata" className="w-full h-full object-cover" />
                              ) : (
                                <ResilientImage src={ov.mediaUrl} alt={ov.title} className="w-full h-full object-cover" />
                              )}
                              <span
                                className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                  ov.enabled ? 'bg-emerald-600 text-white' : 'bg-neutral-700 text-neutral-200'
                                }`}
                              >
                                {ov.enabled ? 'Live (Fallback)' : 'Hidden'}
                              </span>
                            </div>
                            <div className="p-3.5 space-y-1">
                              <div className="font-semibold text-sm truncate">{ov.title}</div>
                              {ov.description && <div className="text-neutral-600 line-clamp-2">{ov.description}</div>}
                              <div className="font-mono-num text-[11px] text-neutral-500 truncate">{ov.targetWebsiteUrl}</div>
                            </div>
                          </div>
                          <div className="px-3.5 py-2.5 border-t border-neutral-100 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await authFetch(`/api/admin/owner-video-ads/${ov.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ enabled: !ov.enabled }),
                                });
                                setNotice(ov.enabled ? `Hidden "${ov.title}"` : `Enabled "${ov.title}"`);
                                refreshAll();
                              }}
                              className="px-2.5 py-1.5 rounded border border-neutral-300 font-semibold hover:bg-neutral-50 cursor-pointer"
                            >
                              {ov.enabled ? 'Hide' : 'Show Live'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const resp = await authFetch(`/api/admin/owner-video-ads/${ov.id}`, { method: 'DELETE' });
                                if (resp.ok) {
                                  setNotice(`Deleted video ad "${ov.title}"`);
                                  refreshAll();
                                } else {
                                  setNotice('Could not delete owner video ad.');
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {tab === 'campaigns' && (
                <div className="space-y-4">
                  <h2 className="font-display text-2xl font-bold">All Advertiser Campaigns</h2>
                  <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                          <tr>
                            <th className="py-3 px-4">Campaign &amp; Advertiser</th>
                            <th className="py-3 px-4">Format</th>
                            <th className="py-3 px-4 text-right">Budget / Rem</th>
                            <th className="py-3 px-4 text-right">Impr / Clicks / Blocked</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100">
                          {data.campaigns.length === 0 ? (
                            <tr><td colSpan={6} className="py-8 text-center text-neutral-500">No campaigns submitted yet.</td></tr>
                          ) : (
                            data.campaigns.map((c) => (
                              <tr key={c.id}>
                                <td className="py-3 px-4">
                                  <div className="font-semibold">{c.title}</div>
                                  <div className="text-neutral-500">{c.companyName} · {c.advertiserEmail}</div>
                                </td>
                                <td className="py-3 px-4 capitalize">{c.format.replace(/_/g, ' ')} {c.slotNumber ? `#${c.slotNumber}` : ''}</td>
                                <td className="py-3 px-4 text-right font-mono-num">
                                  {formatInrSmart(c.budget)} / {formatInrSmart(c.remainingBalance)}
                                </td>
                                <td className="py-3 px-4 text-right font-mono-num">
                                  {c.impressions} / {c.clicks} / <span className="text-red-700">{c.blockedClicks}</span>
                                </td>
                                <td className="py-3 px-4">
                                  <div className="capitalize font-semibold">{c.status.replace(/_/g, ' ')}</div>
                                  <div className={`text-[10px] font-semibold mt-0.5 ${c.paymentStatus === 'paid' ? 'text-emerald-700' : 'text-amber-700'}`}>
                                    Pay: {c.paymentStatus.replace(/_/g, ' ')}
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                                  {(c.status === 'pending_review' || c.status === 'pending_payment' || c.status === 'rejected') && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const resp = await authFetch(`/api/admin/campaigns/${c.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'active', assignSlot: true }) });
                                        const json = await resp.json().catch(() => ({}));
                                        if (!resp.ok) {
                                          setNotice(json.error || 'Payment must be verified before activating this ad.');
                                        } else {
                                          setNotice(`Approved & activated "${c.title}"`);
                                          refreshAll();
                                        }
                                      }}
                                      disabled={c.paymentStatus !== 'paid'}
                                      title={c.paymentStatus !== 'paid' ? 'Verify payment in Payments & UPI QR first' : 'Approve & activate'}
                                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-semibold ${
                                        c.paymentStatus === 'paid'
                                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                                          : 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
                                      }`}
                                    >
                                      <Check className="w-3 h-3" /> {c.paymentStatus === 'paid' ? 'Approve' : 'Pay First'}
                                    </button>
                                  )}
                                  {c.status === 'active' ? (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await authFetch(`/api/admin/campaigns/${c.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'paused' }) });
                                        refreshAll();
                                      }}
                                      className="p-1.5 rounded border border-neutral-300 cursor-pointer inline-flex"
                                    >
                                      <Pause className="w-3.5 h-3.5" />
                                    </button>
                                  ) : c.status === 'paused' ? (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const resp = await authFetch(`/api/admin/campaigns/${c.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'active' }) });
                                        const json = await resp.json().catch(() => ({}));
                                        if (!resp.ok) setNotice(json.error || 'Cannot activate unpaid ad.');
                                        else refreshAll();
                                      }}
                                      className="p-1.5 rounded border border-neutral-300 cursor-pointer inline-flex"
                                    >
                                      <Play className="w-3.5 h-3.5" />
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await authFetch(`/api/admin/campaigns/${c.id}`, { method: 'DELETE' });
                                      refreshAll();
                                    }}
                                    className="p-1.5 rounded text-red-700 hover:bg-red-50 cursor-pointer inline-flex"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'pricing' && pricingDraft && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const resp = await authFetch('/api/admin/pricing', {
                      method: 'PUT',
                      body: JSON.stringify(pricingDraft),
                    });
                    if (resp.ok) {
                      setNotice('All INR pricing rates updated live!');
                      refreshAll();
                    }
                  }}
                  className="bg-white border border-neutral-200 rounded-xl p-6 space-y-5 max-w-4xl"
                >
                  <h2 className="font-display text-2xl font-bold">Edit Platform Pricing (INR)</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
                    <div className="p-4 border border-neutral-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm">Main Banner Ads (6 Slots)</span>
                        <span className="font-mono-num text-[11px] font-semibold text-[#FF5A1F]">
                          Video {formatPerDay(pricingDraft.main_banner.videoMonthlyPrice ?? 1800)}
                        </span>
                      </div>
                      <label className="block">Image Monthly Price (₹)<input type="number" value={pricingDraft.main_banner.monthlyPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, main_banner: { ...pricingDraft.main_banner, monthlyPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                      <label className="block">Image CPC Rate (₹)<input type="number" step="0.1" value={pricingDraft.main_banner.cpcPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, main_banner: { ...pricingDraft.main_banner, cpcPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                      <label className="block">Video Monthly Price — 30 Days (₹)<input type="number" value={pricingDraft.main_banner.videoMonthlyPrice ?? 1800} onChange={(e) => setPricingDraft({ ...pricingDraft, main_banner: { ...pricingDraft.main_banner, videoMonthlyPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                      <label className="block">Video CPC Rate (₹)<input type="number" step="0.1" value={pricingDraft.main_banner.videoCpcPrice ?? 5} onChange={(e) => setPricingDraft({ ...pricingDraft, main_banner: { ...pricingDraft.main_banner, videoCpcPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                    </div>
                    <div className="p-4 border border-neutral-200 rounded-xl space-y-2">
                      <div className="font-bold text-sm">Display / Small Banner Ads</div>
                      <label className="block">Monthly Price (₹)<input type="number" value={pricingDraft.small_banner.monthlyPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, small_banner: { ...pricingDraft.small_banner, monthlyPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                      <label className="block">CPC Rate (₹)<input type="number" step="0.1" value={pricingDraft.small_banner.cpcPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, small_banner: { ...pricingDraft.small_banner, cpcPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                    </div>
                    <div className="p-4 border border-neutral-200 rounded-xl space-y-2">
                      <div className="font-bold text-sm">Native Ads (In-Content)</div>
                      <label className="block">Monthly Price (₹)<input type="number" value={pricingDraft.native_ad.monthlyPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, native_ad: { ...pricingDraft.native_ad, monthlyPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                      <label className="block">CPC Rate (₹)<input type="number" step="0.1" value={pricingDraft.native_ad.cpcPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, native_ad: { ...pricingDraft.native_ad, cpcPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                    </div>
                    <div className="p-4 border border-neutral-200 rounded-xl space-y-2">
                      <div className="font-bold text-sm">Sticky Bottom Ads</div>
                      <label className="block">Monthly Price (₹)<input type="number" value={pricingDraft.sticky_ad.monthlyPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, sticky_ad: { ...pricingDraft.sticky_ad, monthlyPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                      <label className="block">CPC Rate (₹)<input type="number" step="0.1" value={pricingDraft.sticky_ad.cpcPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, sticky_ad: { ...pricingDraft.sticky_ad, cpcPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                    </div>
                    <div className="p-4 border border-neutral-200 rounded-xl space-y-2">
                      <div className="font-bold text-sm">Interstitial Ads (Full-Screen)</div>
                      <label className="block">Monthly Price (₹)<input type="number" value={pricingDraft.interstitial_ad.monthlyPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, interstitial_ad: { ...pricingDraft.interstitial_ad, monthlyPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                      <label className="block">CPC Rate (₹)<input type="number" step="0.1" value={pricingDraft.interstitial_ad.cpcPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, interstitial_ad: { ...pricingDraft.interstitial_ad, cpcPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                    </div>
                    <div className="p-4 border border-neutral-200 rounded-xl space-y-2">
                      <div className="font-bold text-sm">Sponsored Reminder Ads (Every 2 Min)</div>
                      <label className="block">Monthly Price (₹)<input type="number" value={pricingDraft.sponsored_reminder.monthlyPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, sponsored_reminder: { ...pricingDraft.sponsored_reminder, monthlyPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                      <label className="block">CPC Rate (₹)<input type="number" step="0.1" value={pricingDraft.sponsored_reminder.cpcPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, sponsored_reminder: { ...pricingDraft.sponsored_reminder, cpcPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                    </div>
                    <div className="p-4 border border-neutral-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm">Video / Rewarded Ads</span>
                        <span className="font-mono-num text-[11px] font-semibold text-[#FF5A1F]">
                          {formatPerDay(pricingDraft.video_ad.monthlyPrice)}
                        </span>
                      </div>
                      <label className="block">Monthly Price — 30 Days (₹)<input type="number" value={pricingDraft.video_ad.monthlyPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, video_ad: { ...pricingDraft.video_ad, monthlyPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                      <label className="block">CPV Rate (₹)<input type="number" step="0.05" value={pricingDraft.video_ad.cpvPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, video_ad: { ...pricingDraft.video_ad, cpvPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                    </div>
                    <div className="p-4 border border-neutral-200 rounded-xl space-y-2">
                      <div className="font-bold text-sm">AI Video Creation</div>
                      <label className="block">Starting Price (₹)<input type="number" value={pricingDraft.ai_video_creation.startingPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, ai_video_creation: { ...pricingDraft.ai_video_creation, startingPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                    </div>
                    <div className="p-4 border border-neutral-200 rounded-xl space-y-2">
                      <div className="font-bold text-sm">YouTube &amp; Instagram Ads</div>
                      <label className="block">Starting Price (₹)<input type="number" value={pricingDraft.social_media_ads.startingPrice} onChange={(e) => setPricingDraft({ ...pricingDraft, social_media_ads: { ...pricingDraft.social_media_ads, startingPrice: Number(e.target.value) } })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300 font-mono-num" /></label>
                    </div>
                  </div>
                  <button type="submit" className="px-6 py-2.5 rounded-lg bg-[#FF5A1F] text-white text-sm font-semibold cursor-pointer">Save Pricing</button>
                </form>
              )}

              {tab === 'payments' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-2xl font-bold">Payments, Invoices &amp; UPI QR Setup</h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('/pay')}
                      className="px-4 py-2 rounded-lg border border-neutral-300 bg-white hover:border-[#FF5A1F] text-xs font-semibold cursor-pointer"
                    >
                      Open Public /pay Page →
                    </button>
                  </div>

                  {/* UPI & QR Settings Card */}
                  {upiDraft && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await saveUpiConfig();
                      }}
                      className="bg-white border border-neutral-200 rounded-xl p-6 space-y-5 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-xl font-bold">Direct UPI App &amp; QR Code Settings</h3>
                          <p className="text-neutral-500 mt-1">
                            Enter any mobile number and its linked UPI ID (e.g. PhonePe, GPay, Paytm). Payments from customers and advertisers will go directly to that UPI account.
                          </p>
                        </div>
                        <label className="inline-flex items-center gap-2 font-semibold cursor-pointer bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2">
                          <input
                            type="checkbox"
                            checked={upiDraft.enabled}
                            onChange={(e) => setUpiDraft({ ...upiDraft, enabled: e.target.checked })}
                            className="accent-[#FF5A1F]"
                          />
                          <span>UPI Payments Enabled</span>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                        <div className="xl:col-span-7 space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <label className="block space-y-1">
                              <span className="font-semibold text-neutral-700">Receiving Mobile Number</span>
                              <input
                                value={upiDraft.mobileNumber}
                                onChange={(e) => setUpiDraft({ ...upiDraft, mobileNumber: e.target.value })}
                                placeholder="e.g. 9876543210"
                                className="w-full px-3 py-2 rounded-lg border border-neutral-300 font-mono-num"
                              />
                              <span className="block text-[11px] text-neutral-500">Shown to customers &amp; used for quick UPI ID builder below.</span>
                            </label>

                            <label className="block space-y-1">
                              <span className="font-semibold text-neutral-700">Payee / Business Name</span>
                              <input
                                value={upiDraft.payeeName}
                                onChange={(e) => setUpiDraft({ ...upiDraft, payeeName: e.target.value })}
                                placeholder="ADWAFA"
                                className="w-full px-3 py-2 rounded-lg border border-neutral-300"
                              />
                            </label>
                          </div>

                          {/* 1-Click Mobile Number -> UPI ID Builder */}
                          {(() => {
                            const m10 = extractIndianMobile10(upiDraft.mobileNumber);
                            if (!m10) return null;
                            return (
                              <div className="space-y-1.5">
                                <div className="text-[11px] font-semibold text-neutral-600">
                                  Quick-fill UPI ID from mobile <span className="font-mono-num">{m10}</span>:
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {UPI_HANDLES.map((h) => {
                                    const val = `${m10}${h.handle}`;
                                    return (
                                      <button
                                        key={h.handle}
                                        type="button"
                                        onClick={() => setUpiDraft({ ...upiDraft, upiId: val })}
                                        className={`px-2.5 py-1 rounded-md border text-[11px] font-mono-num cursor-pointer transition-colors ${
                                          upiDraft.upiId === val
                                            ? 'border-[#FF5A1F] bg-orange-50 text-[#FF5A1F] font-semibold'
                                            : 'border-neutral-200 bg-neutral-50 hover:border-neutral-400 text-neutral-700'
                                        }`}
                                      >
                                        {h.handle} <span className="font-sans text-[10px] text-neutral-500">({h.app})</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}

                          <label className="block space-y-1">
                            <span className="font-semibold text-neutral-700">Receiving UPI ID (VPA) *</span>
                            <input
                              value={upiDraft.upiId}
                              onChange={(e) => setUpiDraft({ ...upiDraft, upiId: e.target.value })}
                              placeholder="e.g. 9876543210@ybl or business@okaxis"
                              className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 font-mono-num text-sm font-semibold"
                            />
                          </label>

                          <div className="rounded-lg border border-neutral-200 bg-[#FAFAFA] p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-neutral-800">QR Code Source</span>
                              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-neutral-300 hover:border-[#FF5A1F] bg-white font-semibold cursor-pointer">
                                <Upload className="w-3.5 h-3.5 text-[#FF5A1F]" />
                                <span>{uploadingQr ? 'Uploading...' : 'Upload Custom QR Image'}</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  className="hidden"
                                  disabled={uploadingQr}
                                  onChange={(e) => {
                                    handleQrUpload(e.target.files?.[0]);
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                            </div>
                            <label className="flex items-start gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={upiDraft.preferCustomQr}
                                onChange={(e) => setUpiDraft({ ...upiDraft, preferCustomQr: e.target.checked })}
                                className="mt-0.5 accent-[#FF5A1F]"
                              />
                              <span className="text-[11px] text-neutral-600">
                                Use my uploaded custom QR image instead of the auto-generated amount-locked QR code. (Auto-generated QR automatically fills the exact INR payable amount in the customer&apos;s UPI app!)
                              </span>
                            </label>
                            {upiDraft.customQrUrl && (
                              <div className="flex items-center gap-2 text-[11px] text-neutral-600">
                                <span className="truncate font-mono">{upiDraft.customQrUrl}</span>
                                <button
                                  type="button"
                                  onClick={() => setUpiDraft({ ...upiDraft, customQrUrl: '', preferCustomQr: false })}
                                  className="text-red-600 font-semibold shrink-0 cursor-pointer hover:underline"
                                >
                                  Remove
                                </button>
                              </div>
                            )}
                          </div>

                          <label className="block space-y-1">
                            <span className="font-semibold text-neutral-700">Customer Payment Instructions</span>
                            <textarea
                              rows={2}
                              value={upiDraft.instructions}
                              onChange={(e) => setUpiDraft({ ...upiDraft, instructions: e.target.value })}
                              className="w-full px-3 py-2 rounded-lg border border-neutral-300"
                            />
                          </label>

                          <button
                            type="submit"
                            disabled={uploadingQr}
                            className="px-6 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                          >
                            Save UPI &amp; QR Settings Live
                          </button>
                        </div>

                        {/* Live QR Preview */}
                        <div className="xl:col-span-5 space-y-2">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                            Live Checkout Preview (₹100 Test)
                          </div>
                          <UpiPaymentPanel config={upiDraft} amountInr={100} note="ADWAFA Test Payment" compact />
                        </div>
                      </div>
                    </form>
                  )}

                  {/* Payments Table */}
                  <div className="bg-white border border-neutral-200 rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs min-w-[680px]">
                      <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                        <tr>
                          <th className="py-3 px-4">Payer / Company</th>
                          <th className="py-3 px-4">Purpose &amp; Ref / UTR</th>
                          <th className="py-3 px-4 text-right">Amount</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {data.payments.length === 0 ? (
                          <tr><td colSpan={5} className="py-8 text-center text-neutral-500">No payments yet (₹0 revenue).</td></tr>
                        ) : (
                          data.payments.map((p) => (
                            <tr key={p.id}>
                              <td className="py-3 px-4">
                                <div className="font-semibold">{p.payerName || p.companyName}</div>
                                <div className="text-neutral-500">{p.advertiserEmail}</div>
                                {p.payerPhone && <div className="font-mono-num text-[11px] text-neutral-500">{p.payerPhone}</div>}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-medium text-neutral-800">{p.description}</div>
                                <div className="font-mono-num text-[11px] text-neutral-600 mt-0.5">
                                  UTR: <strong>{p.referenceNumber}</strong>
                                  {p.upiIdUsed ? ` · To ${p.upiIdUsed}` : ''}
                                </div>
                                {p.screenshotUrl && (
                                  <a
                                    href={p.screenshotUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-block mt-1 text-[11px] font-semibold text-[#FF5A1F] hover:underline"
                                  >
                                    View Payment Screenshot →
                                  </a>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right font-mono-num font-bold">{formatInr(p.amountInr, 2)}</td>
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                                    p.status === 'paid'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : p.status === 'failed'
                                        ? 'bg-red-50 text-red-700'
                                        : 'bg-amber-50 text-amber-800'
                                  }`}
                                >
                                  {p.status.replace(/_/g, ' ')}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {p.status === 'pending_verification' && (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await authFetch(`/api/admin/payments/${p.id}/verify`, { method: 'POST' });
                                        setNotice(`Verified payment ${p.referenceNumber}`);
                                        refreshAll();
                                      }}
                                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                                    >
                                      Verify Paid
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await authFetch(`/api/admin/payments/${p.id}/reject`, { method: 'POST' });
                                        setNotice(`Rejected payment ${p.referenceNumber}`);
                                        refreshAll();
                                      }}
                                      className="px-2.5 py-1.5 rounded border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold cursor-pointer"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {tab === 'services' && (
                <div className="space-y-4">
                  <h2 className="font-display text-2xl font-bold">AI Video &amp; YouTube/Instagram Briefs</h2>
                  {data.serviceRequests.length === 0 ? (
                    <div className="bg-white border border-neutral-200 rounded-xl p-8 text-center text-xs text-neutral-500">No service requests yet.</div>
                  ) : (
                    data.serviceRequests.map((sr) => (
                      <div key={sr.id} className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-[#FF5A1F]">{sr.serviceType.replace(/_/g, ' ')} · {sr.packageSelected}</div>
                          <div className="font-semibold text-sm">{sr.fullName} ({sr.companyName || sr.email})</div>
                          <div className="text-xs text-neutral-600">{sr.brief}</div>
                          <div className="text-xs font-mono-num text-neutral-500">Budget: {formatInr(sr.budgetInr)} · {sr.phone}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={sr.status}
                            onChange={async (e) => {
                              await authFetch(`/api/admin/service-requests/${sr.id}`, { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) });
                              refreshAll();
                            }}
                            className="px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white"
                          >
                            <option value="new">New</option>
                            <option value="in_progress">In Progress</option>
                            <option value="quoted">Quoted</option>
                            <option value="completed">Completed</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                          <button
                            type="button"
                            title="Delete brief"
                            onClick={async () => {
                              await authFetch(`/api/admin/service-requests/${sr.id}`, { method: 'DELETE' });
                              setNotice('Service request deleted.');
                              refreshAll();
                            }}
                            className="p-2 text-red-700 hover:bg-red-50 rounded-lg border border-red-200 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === 'inquiries' && (
                <div className="space-y-4">
                  <h2 className="font-display text-2xl font-bold">Contact Inquiries</h2>
                  {data.inquiries.length === 0 ? (
                    <div className="bg-white border border-neutral-200 rounded-xl p-8 text-center text-xs text-neutral-500">No contact inquiries yet.</div>
                  ) : (
                    data.inquiries.map((inq) => (
                      <div key={inq.id} className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="text-xs text-[#FF5A1F] font-semibold">{inq.topic} · {inq.budgetRange}</div>
                          <div className="font-semibold text-sm">{inq.name} — {inq.email} {inq.phone ? `· ${inq.phone}` : ''}</div>
                          <div className="text-xs text-neutral-600">{inq.message}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={inq.status}
                            onChange={async (e) => {
                              await authFetch(`/api/admin/inquiries/${inq.id}`, { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) });
                              refreshAll();
                            }}
                            className="px-2.5 py-1.5 rounded border border-neutral-300 text-xs bg-white"
                          >
                            <option value="new">New</option>
                            <option value="replied">Replied</option>
                            <option value="closed">Closed</option>
                          </select>
                          <button
                            type="button"
                            onClick={async () => {
                              await authFetch(`/api/admin/inquiries/${inq.id}`, { method: 'DELETE' });
                              refreshAll();
                            }}
                            className="p-1.5 text-red-700 hover:bg-red-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {tab === 'media' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display text-2xl font-bold">Media Library (Images &amp; Videos)</h2>
                      <p className="text-xs text-neutral-500 mt-1">
                        Permanent uploads saved to Supabase Storage (<span className="font-mono-num">adwafa-media</span> bucket). PNG, JPG, WebP, GIF (max 10 MB) and MP4, WebM, MOV, M4V, OGV (max 50 MB).
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={mediaTitle}
                        onChange={(e) => setMediaTitle(e.target.value)}
                        placeholder="Optional title (e.g. Diwali Banner)"
                        className="px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs w-56"
                      />
                      <label
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-xs font-semibold ${
                          uploadingMedia ? 'opacity-60 cursor-wait' : 'cursor-pointer'
                        }`}
                      >
                        <Upload className="w-4 h-4" />
                        {uploadingMedia ? `Uploading ${uploadProgress ?? 0}%` : 'Upload Image / Video'}
                        <input
                          type="file"
                          accept="image/*,video/*,.mp4,.webm,.mov,.m4v,.ogv"
                          className="hidden"
                          disabled={uploadingMedia}
                          onChange={(e) => {
                            const picked = e.target.files?.[0];
                            e.target.value = '';
                            handleMediaUpload(picked);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  {uploadingMedia && uploadProgress !== null && (
                    <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1.5 text-xs">
                      <div className="flex justify-between font-medium text-neutral-700">
                        <span>Uploading to Supabase Storage (adwafa-media)...</span>
                        <span className="font-mono-num">{uploadProgress}%</span>
                      </div>
                      <div className="h-2 w-full bg-neutral-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#FF5A1F] transition-all duration-150"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {data.mediaAssets.length === 0 ? (
                      <div className="col-span-full bg-white border border-neutral-200 rounded-xl p-8 text-center text-xs text-neutral-500">
                        Uploaded advertiser and admin media files appear here and persist in Supabase Storage.
                      </div>
                    ) : (
                      data.mediaAssets.map((m) => (
                        <div key={m.id} className="bg-white border border-neutral-200 rounded-xl overflow-hidden text-xs">
                          <div className="aspect-video bg-neutral-900 relative">
                            {m.mediaType === 'video' ? (
                              <video src={m.fileUrl} controls preload="metadata" className="w-full h-full object-cover" />
                            ) : (
                              <ResilientImage src={m.fileUrl} alt={m.fileName} className="w-full h-full object-cover" />
                            )}
                            <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-white text-[10px] font-semibold uppercase">
                              {m.mediaType}
                            </span>
                            <span
                              className={`absolute top-2 right-2 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                m.storageProvider === 'cloud_storage'
                                  ? 'bg-emerald-600/90 text-white'
                                  : 'bg-amber-600/90 text-white'
                              }`}
                            >
                              {m.storageProvider === 'cloud_storage' ? 'Supabase' : 'Local'}
                            </span>
                          </div>
                          <div className="p-3 space-y-1.5">
                            <div className="font-semibold truncate" title={m.fileName}>{m.fileName}</div>
                            <div className="flex items-center justify-between text-[11px] text-neutral-500 gap-2">
                              <span className="font-mono-num">
                                {(m.sizeBytes / (1024 * 1024)).toFixed(2)} MB · {new Date(m.createdAt).toLocaleDateString('en-IN')}
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(m.fileUrl).then(
                                      () => setNotice(`Copied URL: ${m.fileUrl}`),
                                      () => setNotice(`URL: ${m.fileUrl}`)
                                    );
                                  }}
                                  className="font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
                                >
                                  Copy URL
                                </button>
                                <button
                                  type="button"
                                  title="Delete media file"
                                  onClick={async () => {
                                    const resp = await authFetch(`/api/admin/media/${m.id}`, { method: 'DELETE' });
                                    const json = await resp.json().catch(() => ({}));
                                    if (resp.ok) {
                                      setNotice(
                                        json.keptFileBecauseReferenced
                                          ? `Removed "${m.fileName}" from library (file kept in storage because a live banner/ad still uses it).`
                                          : `Deleted "${m.fileName}" from media_assets${json.fileDeleted ? ' and Supabase Storage.' : '.'}`
                                      );
                                      refreshAll();
                                    } else {
                                      setNotice(json.error || 'Could not delete media file.');
                                    }
                                  }}
                                  className="p-1 text-red-700 hover:bg-red-50 rounded cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            {m.storagePath && (
                              <div className="font-mono-num text-[10px] text-neutral-500 truncate" title={m.storagePath}>
                                {m.storagePath}
                              </div>
                            )}
                            <div className="font-mono-num text-[10px] text-neutral-400 truncate" title={m.fileUrl}>
                              {m.fileUrl}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {tab === 'cms' && cmsDraft && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await saveCmsContent();
                  }}
                  className="space-y-6 max-w-4xl text-xs"
                >
                  {/* Brand & Logo Editor */}
                  <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-2xl font-bold">Brand &amp; Website Logo</h2>
                        <p className="text-neutral-500 mt-1">
                          Upload a new transparent PNG/WebP logo or paste an image URL. Changes update the header, footer, login screen, and dashboards immediately after saving.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCmsDraft({
                            ...cmsDraft,
                            logoUrl: DEFAULT_LOGO_URL,
                            logoAlt: DEFAULT_LOGO_ALT,
                            logoHeightPx: DEFAULT_LOGO_HEIGHT,
                            logoDarkBadge: false,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 text-neutral-700 hover:bg-neutral-50 font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Reset Default
                      </button>
                    </div>

                    {/* Live Dual Preview */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                          Light Header Preview
                        </div>
                        <div className="h-20 flex items-center justify-center rounded-lg border border-dashed border-neutral-200 bg-[#FAFAFA] px-4">
                          <BrandLogo
                            override={{
                              logoUrl: cmsDraft.logoUrl,
                              logoAlt: cmsDraft.logoAlt,
                              logoHeightPx: cmsDraft.logoHeightPx,
                              logoDarkBadge: cmsDraft.logoDarkBadge,
                            }}
                          />
                        </div>
                      </div>
                      <div className="rounded-xl border border-neutral-800 bg-[#0D0E12] p-5 space-y-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                          Dark Footer / Sidebar Preview
                        </div>
                        <div className="h-20 flex items-center justify-center rounded-lg border border-dashed border-neutral-700 bg-[#14161D] px-4">
                          <BrandLogo
                            dark
                            override={{
                              logoUrl: cmsDraft.logoUrl,
                              logoAlt: cmsDraft.logoAlt,
                              logoHeightPx: cmsDraft.logoHeightPx,
                              logoDarkBadge: cmsDraft.logoDarkBadge,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Upload & Controls */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <span className="font-semibold text-neutral-700">Upload New Logo Image</span>
                        <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 border-dashed border-neutral-300 hover:border-[#FF5A1F] bg-neutral-50 hover:bg-orange-50/40 text-neutral-700 font-semibold cursor-pointer transition-colors">
                          <Upload className="w-4 h-4 text-[#FF5A1F]" />
                          <span>{uploadingLogo ? 'Uploading logo...' : 'Choose PNG / JPG / WebP Logo'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            className="hidden"
                            disabled={uploadingLogo}
                            onChange={(e) => {
                              handleLogoUpload(e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        <p className="text-[11px] text-neutral-500">Recommended: transparent PNG or WebP (max 5 MB).</p>
                      </div>

                      <label className="block space-y-1">
                        <span className="font-semibold text-neutral-700">Or Logo Image URL</span>
                        <input
                          value={cmsDraft.logoUrl || ''}
                          onChange={(e) => setCmsDraft({ ...cmsDraft, logoUrl: e.target.value })}
                          placeholder="/assets/aistudio/adwafa-logo-transparent.png or https://..."
                          className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 font-mono text-[11px]"
                        />
                        <span className="block text-[11px] text-neutral-500">Supports uploaded paths (/uploads/...) or https:// URLs.</span>
                      </label>

                      <label className="block space-y-1">
                        <span className="font-semibold text-neutral-700">Logo Alt Text / Brand Label</span>
                        <input
                          value={cmsDraft.logoAlt || ''}
                          onChange={(e) => setCmsDraft({ ...cmsDraft, logoAlt: e.target.value })}
                          placeholder="ADWAFA"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="font-semibold text-neutral-700">Header Logo Size</span>
                        <select
                          value={cmsDraft.logoHeightPx || DEFAULT_LOGO_HEIGHT}
                          onChange={(e) => setCmsDraft({ ...cmsDraft, logoHeightPx: Number(e.target.value) })}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white"
                        >
                          <option value={28}>Small (28px)</option>
                          <option value={32}>Compact (32px)</option>
                          <option value={36}>Medium-Small (36px)</option>
                          <option value={40}>Medium (40px)</option>
                          <option value={44}>Default (44px)</option>
                          <option value={48}>Large (48px)</option>
                          <option value={56}>Extra Large (56px)</option>
                          <option value={64}>Max (64px)</option>
                        </select>
                      </label>
                    </div>

                    <label className="flex items-start gap-2.5 p-3 rounded-lg bg-neutral-50 border border-neutral-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cmsDraft.logoDarkBadge ?? false}
                        onChange={(e) => setCmsDraft({ ...cmsDraft, logoDarkBadge: e.target.checked })}
                        className="mt-0.5 accent-[#FF5A1F]"
                      />
                      <span>
                        <span className="block font-semibold text-neutral-800">Show white container behind logo on dark backgrounds</span>
                        <span className="block text-[11px] text-neutral-500">
                          Keep OFF (recommended) for transparent display in Footer, Login &amp; Admin sidebar — the built-in ADWAFA logo auto-switches to crisp white + orange. Turn ON only if you upload a custom dark-text logo.
                        </span>
                      </span>
                    </label>

                    {data.mediaAssets.some((m) => m.mediaType === 'image') && (
                      <div className="space-y-2">
                        <div className="font-semibold text-neutral-700">Pick from Uploaded Images</div>
                        <div className="flex flex-wrap gap-2">
                          {data.mediaAssets
                            .filter((m) => m.mediaType === 'image')
                            .slice(0, 8)
                            .map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setCmsDraft({ ...cmsDraft, logoUrl: m.fileUrl })}
                                className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer transition-colors ${
                                  cmsDraft.logoUrl === m.fileUrl
                                    ? 'border-[#FF5A1F] bg-orange-50 text-[#FF5A1F] font-semibold'
                                    : 'border-neutral-200 bg-white hover:border-neutral-400 text-neutral-700'
                                }`}
                              >
                                <img src={m.fileUrl} alt={m.fileName} className="w-6 h-6 object-contain rounded bg-neutral-100" />
                                <span className="max-w-[120px] truncate">{m.fileName}</span>
                              </button>
                            ))}
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end pt-2 border-t border-neutral-100">
                      <button
                        type="submit"
                        disabled={uploadingLogo}
                        className="px-6 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                      >
                        Save Logo Live
                      </button>
                    </div>
                  </div>

                  {/* Existing CMS Text Editor */}
                  <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-4">
                    <h2 className="font-display text-2xl font-bold">Website CMS Content Editor</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="block">Tagline<input value={cmsDraft.tagline} onChange={(e) => setCmsDraft({ ...cmsDraft, tagline: e.target.value })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300" /></label>
                      <label className="block">Contact Email<input value={cmsDraft.contactEmail} onChange={(e) => setCmsDraft({ ...cmsDraft, contactEmail: e.target.value })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300" /></label>
                      <label className="block">Contact Phone<input value={cmsDraft.contactPhone} onChange={(e) => setCmsDraft({ ...cmsDraft, contactPhone: e.target.value })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300" /></label>
                      <label className="block">Business Address<input value={cmsDraft.businessAddress} onChange={(e) => setCmsDraft({ ...cmsDraft, businessAddress: e.target.value })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300" /></label>
                    </div>
                    <label className="block">Homepage Heading<input value={cmsDraft.heroTitle} onChange={(e) => setCmsDraft({ ...cmsDraft, heroTitle: e.target.value })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300" /></label>
                    <label className="block">Homepage Subtitle<textarea rows={2} value={cmsDraft.heroSubtitle} onChange={(e) => setCmsDraft({ ...cmsDraft, heroSubtitle: e.target.value })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300" /></label>
                    <label className="block">About Heading<input value={cmsDraft.aboutHeading} onChange={(e) => setCmsDraft({ ...cmsDraft, aboutHeading: e.target.value })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300" /></label>
                    <label className="block">About Body<textarea rows={3} value={cmsDraft.aboutBody} onChange={(e) => setCmsDraft({ ...cmsDraft, aboutBody: e.target.value })} className="w-full mt-1 px-3 py-2 rounded border border-neutral-300" /></label>
                    <button type="submit" disabled={uploadingLogo} className="px-6 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer">
                      Save Brand &amp; CMS Changes
                    </button>
                  </div>
                </form>
              )}

              {tab === 'advertisers' && (
                <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                  <div className="p-5 border-b border-neutral-200">
                    <h2 className="font-display text-xl font-bold">Registered Advertisers ({data.advertisers.length})</h2>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                      <tr>
                        <th className="py-3 px-4">Name</th>
                        <th className="py-3 px-4">Company</th>
                        <th className="py-3 px-4">Email</th>
                        <th className="py-3 px-4">Phone</th>
                        <th className="py-3 px-4">Joined</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {data.advertisers.length === 0 ? (
                        <tr><td colSpan={5} className="py-8 text-center text-neutral-500">No advertisers registered yet.</td></tr>
                      ) : (
                        data.advertisers.map((u) => (
                          <tr key={u.id}>
                            <td className="py-3 px-4 font-semibold">{u.fullName}</td>
                            <td className="py-3 px-4">{u.companyName}</td>
                            <td className="py-3 px-4">{u.email}</td>
                            <td className="py-3 px-4 font-mono-num">{u.phone || '—'}</td>
                            <td className="py-3 px-4 font-mono-num">{new Date(u.createdAt).toLocaleDateString('en-IN')}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {tab === 'integrations' && (
                <div className="space-y-4">
                  <h2 className="font-display text-2xl font-bold">External Credentials &amp; Security Status</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    {[
                      { title: 'PostgreSQL / Supabase Database', configured: data.integrations.postgres.configured, msg: data.integrations.postgres.message, vars: data.integrations.postgres.envVars },
                      { title: 'Razorpay Payment Gateway', configured: data.integrations.razorpay.configured, msg: data.integrations.razorpay.message, vars: data.integrations.razorpay.envVars },
                      { title: 'Cloud Media Storage (S3 / Cloudinary)', configured: data.integrations.cloudStorage.configured, msg: data.integrations.cloudStorage.message, vars: data.integrations.cloudStorage.envVars },
                      { title: 'Invalid Click & Bot Detection', configured: data.integrations.botProtection.active, msg: data.integrations.botProtection.message, vars: ['Built-in Server Filter'] },
                    ].map((item) => (
                      <div key={item.title} className="bg-white border border-neutral-200 rounded-xl p-5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm">{item.title}</span>
                          <span className={`font-semibold ${item.configured ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {item.configured ? 'Connected / Active' : 'Credentials Needed'}
                          </span>
                        </div>
                        <p className="text-neutral-600 leading-relaxed">{item.msg}</p>
                        <div className="font-mono-num text-[11px] text-neutral-500">
                          Env: {item.vars.join(', ')}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="bg-white border border-neutral-200 rounded-xl p-5 sm:p-6 space-y-4">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#0D0E12]">Owner Admin Password &amp; Recovery</h3>
                      <p className="text-xs text-neutral-600 mt-1">
                        Change your Admin Portal password anytime here — it saves directly to Supabase. For security, password protection cannot be disabled on a live site (otherwise anyone could edit banners, delete media, or replace your UPI QR code).
                      </p>
                      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2">
                        <strong>Backup if you ever forget it:</strong> Add <code className="font-mono-num">ADMIN_PASSCODE</code> in AI Studio Secrets (server-side only). You can then use <strong>Forgot password?</strong> on the <code className="font-mono-num">/admin</code> login screen to reset your password anytime.
                      </p>
                    </div>
                    <form onSubmit={changeAdminPassword} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <PasswordInput
                        required
                        placeholder="Current Password (or ADMIN_PASSCODE)"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300"
                      />
                      <PasswordInput
                        required
                        minLength={8}
                        placeholder="New Password (min 8 chars)"
                        value={newAdminPassword}
                        onChange={(e) => setNewAdminPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300"
                      />
                      <PasswordInput
                        required
                        minLength={8}
                        placeholder="Confirm New Password"
                        value={confirmAdminPassword}
                        onChange={(e) => setConfirmAdminPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300"
                      />
                      <div className="sm:col-span-3">
                        <button
                          type="submit"
                          disabled={savingPassword}
                          className="px-5 py-2.5 rounded-lg bg-[#0D0E12] hover:bg-neutral-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {savingPassword ? 'Updating Password...' : 'Update Admin Password'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
