import { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Lock,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { UpiPaymentPanel } from '../components/UpiPaymentPanel';
import { formatInr, formatPerDay } from '../lib/formatters';
import { apiUrl } from '../lib/api';
import {
  buildPaymentWhatsAppMessage,
  buildWhatsAppUrl,
  sanitizeWhatsAppNumber,
} from '../lib/whatsapp';
import type { PublicSiteData } from '../types/adwafa';

interface PayPageProps {
  data: PublicSiteData;
  onNavigate: (path: string) => void;
}

type CheckoutStep = 'apply' | 'pay' | 'done';

export function PayPage({ data, onNavigate }: PayPageProps) {
  const { pricing, upiConfig, content } = data;
  const hasWa = Boolean(sanitizeWhatsAppNumber(content.whatsappNumber));
  const upiAvailable = Boolean(
    upiConfig.enabled && (upiConfig.upiId?.trim() || upiConfig.customQrUrl?.trim())
  );

  const presets = [
    { label: 'Main Banner (Monthly)', amount: pricing.main_banner.monthlyPrice },
    { label: 'Small Banner (Monthly)', amount: pricing.small_banner.monthlyPrice },
    { label: 'Native Ad (Monthly)', amount: pricing.native_ad.monthlyPrice },
    { label: 'Sticky Ad (Monthly)', amount: pricing.sticky_ad.monthlyPrice },
    { label: 'Interstitial Ad (Monthly)', amount: pricing.interstitial_ad.monthlyPrice },
    { label: 'Sponsored Reminder (2-Min)', amount: pricing.sponsored_reminder.monthlyPrice },
  ];

  const contactOnlyServices = [
    {
      label: 'Video Ads (Monthly / Daily)',
      startingPrice: `${formatPerDay(pricing.video_ad.monthlyPrice)} · ${formatInr(pricing.video_ad.monthlyPrice)}/mo · ${formatInr(pricing.video_ad.cpvPrice)} CPV`,
      description:
        'Promotional MP4/WebM video ads require creative review, video duration setup, and placement slot confirmation before billing.',
      contactPath: '/contact',
      contactLabel: 'Contact for Video Ads',
    },
    {
      label: 'AI Video Creation',
      startingPrice: `Starting ${formatInr(pricing.ai_video_creation.startingPrice)}`,
      description:
        'Custom script, AI visuals, voiceover, and editing depend on your video length and brand assets — contact us first for a final quote.',
      contactPath: '/ai-video-creation',
      contactLabel: 'Discuss AI Video',
    },
    {
      label: 'YouTube & Instagram Ads',
      startingPrice: `Starting ${formatInr(pricing.social_media_ads.startingPrice)}`,
      description:
        'Managed Reels, Shorts, and In-Stream campaigns depend on your target audience, ad spend, and goals — contact us before paying.',
      contactPath: '/social-ads',
      contactLabel: 'Discuss Social Ads',
    },
  ];

  const [step, setStep] = useState<CheckoutStep>('apply');
  const [amount, setAmount] = useState<number>(pricing.main_banner.monthlyPrice);
  const [purpose, setPurpose] = useState<string>('Main Banner (Monthly)');
  const [payerName, setPayerName] = useState('');
  const [payerEmail, setPayerEmail] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [briefNote, setBriefNote] = useState('');
  const [applicationId, setApplicationId] = useState<string | null>(null);
  const [savingApplication, setSavingApplication] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const lastSavedKeyRef = useRef<string | null>(null);

  const [referenceNumber, setReferenceNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    invoiceNumber: string;
    referenceNumber: string;
    amountInr: number;
    message: string;
    waUrl?: string;
  } | null>(null);

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplyError(null);

    const cleanName = payerName.trim();
    const cleanEmail = payerEmail.trim().toLowerCase();
    const cleanPhone = payerPhone.trim();
    const phoneDigits = cleanPhone.replace(/[^0-9]/g, '');

    if (cleanName.length < 2) {
      setApplyError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setApplyError('Please enter a valid email address.');
      return;
    }
    if (phoneDigits.length < 10) {
      setApplyError('Please enter a valid 10-digit mobile / WhatsApp number.');
      return;
    }
    if (!Number.isFinite(amount) || amount < 1 || amount > 500000) {
      setApplyError('Amount must be between ₹1 and ₹5,00,000.');
      return;
    }

    const dedupeKey = `${cleanEmail}|${purpose.trim()}|${amount}|${websiteUrl.trim()}`;
    if (lastSavedKeyRef.current === dedupeKey && applicationId) {
      setStep('pay');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSavingApplication(true);
    try {
      const compiledMessage = [
        `Application via /pay Checkout`,
        `Selected Package: ${purpose.trim() || 'Custom Advertising Package'}`,
        `Payable Amount: ${formatInr(amount, 2)}`,
        websiteUrl.trim() ? `Target Website / Link: ${websiteUrl.trim()}` : null,
        briefNote.trim() ? `Details / Brief: ${briefNote.trim()}` : 'Status: Proceeding to QR / UPI payment step.',
      ]
        .filter(Boolean)
        .join('\n');

      const resp = await fetch(apiUrl('/api/public/inquiries'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          company: companyName.trim() || cleanName,
          topic: purpose.trim() || 'Direct Ad Application',
          budgetRange: formatInr(amount),
          message: compiledMessage,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setApplyError(json.error || 'Could not submit your application. Please check your details.');
        return;
      }

      setApplicationId(json.inquiry?.id || `APP-${Date.now().toString().slice(-6)}`);
      lastSavedKeyRef.current = dedupeKey;
      setPayError(null);
      setStep('pay');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setApplyError('Network error while saving your application. Please retry.');
    } finally {
      setSavingApplication(false);
    }
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayError(null);
    if (referenceNumber.trim().length < 6) {
      setPayError('Please enter your valid 12-digit UPI UTR / Transaction Reference ID.');
      return;
    }

    setSubmitting(true);
    try {
      const resp = await fetch(apiUrl('/api/public/payments/upi-submit'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payerName: payerName.trim(),
          payerEmail: payerEmail.trim().toLowerCase(),
          payerPhone: payerPhone.trim(),
          companyName: companyName.trim() || payerName.trim(),
          purpose: applicationId
            ? `${purpose.trim()} [Ref: ${applicationId}]`
            : purpose.trim(),
          amountInr: amount,
          referenceNumber: referenceNumber.trim(),
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setPayError(json.error || 'Could not submit payment reference.');
        return;
      }

      const refVal = json.payment?.referenceNumber || referenceNumber.trim();
      const amtVal = json.payment?.amountInr || amount;
      const invVal = json.invoice?.invoiceNumber || 'Pending';

      setReceipt({
        invoiceNumber: invVal,
        referenceNumber: refVal,
        amountInr: amtVal,
        message: json.message,
        waUrl: hasWa
          ? buildWhatsAppUrl(
              content.whatsappNumber,
              buildPaymentWhatsAppMessage({
                brandName: content.brandName,
                payerName: payerName.trim(),
                payerPhone: payerPhone.trim(),
                payerEmail: payerEmail.trim().toLowerCase(),
                purpose: purpose.trim(),
                amountInr: amtVal,
                referenceNumber: refVal,
                invoiceNumber: invVal,
              })
            )
          : undefined,
      });
      setReferenceNumber('');
      setStep('done');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setPayError('Network error while confirming payment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAll = () => {
    setStep('apply');
    setReceipt(null);
    setApplicationId(null);
    lastSavedKeyRef.current = null;
    setReferenceNumber('');
    setBriefNote('');
    setWebsiteUrl('');
    setApplyError(null);
    setPayError(null);
  };

  const stepsMeta = [
    { id: 'apply', num: '01', label: 'Apply & Details' },
    { id: 'pay', num: '02', label: 'QR / UPI Payment' },
    { id: 'done', num: '03', label: 'Verification Receipt' },
  ] as const;

  const stepIndex = stepsMeta.findIndex((s) => s.id === step);

  return (
    <div className="bg-[#FAFAFA] py-12 sm:py-16 min-h-[75vh]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Page Heading */}
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF5A1F]">
            <ShieldCheck className="w-4 h-4" />
            <span>Guided Ad &amp; Service Checkout</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0D0E12] tracking-tight">
            Apply First, Then Complete Payment
          </h1>
          <p className="text-sm text-neutral-600 leading-relaxed">
            Submit your package selection and contact details to unlock the official QR code &amp; UPI payment step. No ad or service activates until your payment is verified.
          </p>
        </div>

        {/* Professional 3-Step Checkout Stepper */}
        <div
          aria-label="Checkout progress"
          className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-neutral-200 border border-neutral-200 rounded-2xl overflow-hidden"
        >
          {stepsMeta.map((item, idx) => {
            const isCompleted = idx < stepIndex;
            const isCurrent = idx === stepIndex;
            return (
              <div
                key={item.id}
                className={`px-5 py-4 flex items-center gap-3 transition-colors ${
                  isCurrent
                    ? 'bg-[#0D0E12] text-white'
                    : isCompleted
                      ? 'bg-emerald-50 text-emerald-900'
                      : 'bg-white text-neutral-400'
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center font-mono-num text-xs font-bold shrink-0 ${
                    isCurrent
                      ? 'bg-[#FF5A1F] text-white'
                      : isCompleted
                        ? 'bg-emerald-600 text-white'
                        : 'bg-neutral-100 text-neutral-400'
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5" /> : item.num}
                </div>
                <div className="min-w-0">
                  <div className={`text-xs font-bold truncate ${isCurrent ? 'text-white' : ''}`}>
                    {item.label}
                  </div>
                  <div
                    className={`text-[11px] truncate ${
                      isCurrent
                        ? 'text-neutral-300'
                        : isCompleted
                          ? 'text-emerald-700'
                          : 'text-neutral-400'
                    }`}
                  >
                    {isCompleted
                      ? 'Completed'
                      : isCurrent
                        ? 'In progress'
                        : item.id === 'pay'
                          ? 'Locked until applied'
                          : 'After payment'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* STEP 1: APPLY & DETAILS (QR IS COMPLETELY HIDDEN HERE) */}
        {step === 'apply' && (
          <form onSubmit={handleApplySubmit} className="space-y-6">
            {/* Package Selection */}
            <div className="bg-white border border-neutral-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0D0E12]">
                    Select Package or Service
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Choose a preset plan or enter a custom budget in INR.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-neutral-500">Custom ₹</span>
                  <input
                    type="number"
                    min={1}
                    max={500000}
                    step="1"
                    value={amount || ''}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="w-32 px-3 py-2 rounded-lg border border-neutral-300 font-mono-num text-sm font-bold text-[#0D0E12] focus:outline-none focus:border-[#FF5A1F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {presets.map((p) => {
                  const active = purpose === p.label && amount === p.amount;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setAmount(p.amount);
                        setPurpose(p.label);
                      }}
                      className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#FF5A1F] bg-orange-50'
                          : 'border-neutral-200 bg-[#FAFAFA] hover:border-neutral-400'
                      }`}
                    >
                      <div className="text-xs font-semibold text-[#0D0E12] truncate">{p.label}</div>
                      <div className="font-mono-num text-sm font-bold text-[#FF5A1F] mt-0.5">
                        {formatInr(p.amount)}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Separate Contact-First Section for Video & Managed Services */}
              <div className="pt-5 mt-2 border-t border-neutral-200 space-y-3">
                <div className="space-y-0.5">
                  <h3 className="font-display text-sm font-bold text-[#0D0E12]">
                    Contact First Required — Video &amp; Managed Services
                  </h3>
                  <p className="text-xs text-neutral-500">
                    For these 3 services, please contact our team first so we can confirm scope, creative requirements, and final pricing before you pay.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {contactOnlyServices.map((svc) => {
                    const waUrl = buildWhatsAppUrl(
                      content.whatsappNumber,
                      [
                        `Hello ${content.brandName} Team,`,
                        `I want to inquire about: ${svc.label}`,
                        `Reference Rate: ${svc.startingPrice}`,
                        '',
                        'Please share requirements, timeline, and final quote before payment.',
                      ].join('\n')
                    );

                    return (
                      <div
                        key={svc.label}
                        className="rounded-xl border border-neutral-200 bg-[#FAFAFA] p-4 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-1.5">
                          <div className="text-xs font-bold text-[#0D0E12]">{svc.label}</div>
                          <div className="font-mono-num text-xs font-semibold text-[#FF5A1F]">
                            {svc.startingPrice}
                          </div>
                          <p className="text-[11px] text-neutral-600 leading-relaxed">
                            {svc.description}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onNavigate(svc.contactPath)}
                            className="flex-1 px-3 py-2 rounded-lg bg-[#0D0E12] hover:bg-[#232630] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors"
                          >
                            {svc.contactLabel}
                          </button>
                          {hasWa && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-[11px] font-semibold whitespace-nowrap transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>WhatsApp</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Application Form */}
            <div className="bg-white border border-neutral-200 rounded-2xl p-5 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0D0E12]">
                    Enter Your Application Details
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Complete this form first to unlock the secure QR code payment option.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-500">
                  <Lock className="w-3.5 h-3.5 text-[#FF5A1F]" />
                  <span>QR Payment unlocks in Step 2</span>
                </div>
              </div>

              {applyError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  {applyError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <label className="block space-y-1.5">
                  <span className="font-semibold text-neutral-700">Full Name *</span>
                  <input
                    required
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm focus:outline-none focus:border-[#FF5A1F]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold text-neutral-700">Mobile / WhatsApp Number *</span>
                  <input
                    required
                    type="tel"
                    value={payerPhone}
                    onChange={(e) => setPayerPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm font-mono-num focus:outline-none focus:border-[#FF5A1F]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold text-neutral-700">Email Address *</span>
                  <input
                    required
                    type="email"
                    value={payerEmail}
                    onChange={(e) => setPayerEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm focus:outline-none focus:border-[#FF5A1F]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold text-neutral-700">Business / Brand Name</span>
                  <input
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm focus:outline-none focus:border-[#FF5A1F]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold text-neutral-700">Selected Package / Purpose</span>
                  <input
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="e.g. Main Banner Slot #1 Monthly"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm focus:outline-none focus:border-[#FF5A1F]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold text-neutral-700">Website / Promotion Link</span>
                  <input
                    type="url"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://yourwebsite.com (optional)"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm focus:outline-none focus:border-[#FF5A1F]"
                  />
                </label>
              </div>

              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-neutral-700">Campaign / Service Details</span>
                <textarea
                  rows={3}
                  value={briefNote}
                  onChange={(e) => setBriefNote(e.target.value)}
                  placeholder="Share preferred slot, duration, ad goal, or any notes (optional)..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm focus:outline-none focus:border-[#FF5A1F]"
                />
              </label>

              <div className="pt-2 border-t border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="text-xs text-neutral-600">
                  Payable Total:{' '}
                  <strong className="font-mono-num text-base text-[#0D0E12]">
                    {formatInr(amount > 0 ? amount : 0, 2)}
                  </strong>
                </div>
                <button
                  type="submit"
                  disabled={savingApplication}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-[#FF5A1F] hover:bg-[#E04810] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors"
                >
                  <span>{savingApplication ? 'Saving Application...' : 'Apply & Continue to QR Payment'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </form>
        )}

        {/* STEP 2: UNLOCKED QR CODE & UPI PAYMENT + UTR CONFIRMATION */}
        {step === 'pay' && (
          <div className="space-y-6">
            {/* Unlocked Application Summary Bar */}
            <div className="bg-white border border-emerald-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Application Saved — QR Payment Unlocked</span>
                </div>
                <div className="text-xs text-neutral-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <strong className="text-[#0D0E12]">{payerName}</strong>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">{payerPhone}</span>
                  <span aria-hidden="true">·</span>
                  <span>{purpose}</span>
                  <span aria-hidden="true">·</span>
                  <strong className="font-mono-num text-[#FF5A1F]">{formatInr(amount, 2)}</strong>
                  {applicationId && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num text-neutral-400">Ref: {applicationId}</span>
                    </>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStep('apply')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-300 bg-white hover:border-[#0D0E12] text-xs font-semibold text-[#0D0E12] cursor-pointer shrink-0 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Edit Details</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Official QR Code & UPI Panel */}
              <div className="space-y-3">
                <h2 className="font-display text-lg font-bold text-[#0D0E12]">
                  Scan Official QR Code to Pay
                </h2>
                <UpiPaymentPanel
                  config={upiConfig}
                  amountInr={amount}
                  note={purpose}
                  transactionRef={applicationId || undefined}
                />
              </div>

              {/* UTR Verification Form */}
              <form
                onSubmit={handlePaymentSubmit}
                className="bg-white border border-neutral-200 rounded-2xl p-5 sm:p-6 space-y-4 text-xs"
              >
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0D0E12]">
                    Confirm Payment (Enter UTR / Ref ID)
                  </h2>
                  <p className="text-neutral-500 mt-0.5 leading-relaxed">
                    After scanning the QR and completing payment of{' '}
                    <strong className="font-mono-num text-[#0D0E12]">{formatInr(amount, 2)}</strong>,
                    enter your transaction reference ID below to finish.
                  </p>
                </div>

                {payError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium">
                    {payError}
                  </div>
                )}

                <div className="rounded-xl bg-[#FAFAFA] border border-neutral-200 p-3.5 space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-neutral-500">Applicant</span>
                    <span className="font-semibold text-[#0D0E12] truncate">{payerName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-neutral-500">Email</span>
                    <span className="text-[#0D0E12] truncate">{payerEmail}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-neutral-500">Package</span>
                    <span className="font-semibold text-[#0D0E12] truncate">{purpose}</span>
                  </div>
                  <div className="flex justify-between gap-2 pt-1.5 border-t border-neutral-200">
                    <span className="text-neutral-600 font-semibold">Amount Payable</span>
                    <span className="font-mono-num font-bold text-[#FF5A1F] text-sm">
                      {formatInr(amount, 2)}
                    </span>
                  </div>
                </div>

                <label className="block space-y-1.5">
                  <span className="font-semibold text-neutral-700">
                    12-Digit UPI UTR / Transaction Reference ID *
                  </span>
                  <input
                    required
                    minLength={6}
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="e.g. 432198765432"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 font-mono-num text-sm focus:outline-none focus:border-[#FF5A1F]"
                  />
                  <span className="block text-[11px] text-neutral-500">
                    Find this 12-digit UTR / UPI Ref ID inside your PhonePe, GPay, or Paytm payment receipt.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting || !upiAvailable}
                  className="w-full py-3 rounded-xl bg-[#0D0E12] hover:bg-[#232630] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors"
                >
                  {submitting
                    ? 'Submitting Verification...'
                    : `Submit UTR & Complete (${formatInr(amount, 2)})`}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* STEP 3: FINAL VERIFICATION RECEIPT */}
        {step === 'done' && receipt && (
          <div className="bg-white border border-emerald-200 rounded-2xl p-6 sm:p-8 max-w-2xl mx-auto space-y-5">
            <div className="flex items-center gap-2.5 text-emerald-700 font-display font-bold text-xl">
              <CheckCircle2 className="w-6 h-6 shrink-0" />
              <span>Application &amp; Payment Reference Submitted</span>
            </div>
            <p className="text-sm text-neutral-600 leading-relaxed">{receipt.message}</p>

            <div className="bg-[#FAFAFA] border border-neutral-200 rounded-xl p-4 text-xs space-y-2 font-mono-num">
              {applicationId && (
                <div className="flex justify-between gap-3">
                  <span className="text-neutral-500">Application Ref</span>
                  <span className="font-bold text-[#0D0E12]">{applicationId}</span>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <span className="text-neutral-500">Invoice #</span>
                <span className="font-bold text-[#0D0E12]">{receipt.invoiceNumber}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-neutral-500">UTR / Ref ID</span>
                <span className="font-bold text-[#0D0E12]">{receipt.referenceNumber}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-neutral-500">Amount</span>
                <span className="font-bold text-[#0D0E12]">{formatInr(receipt.amountInr, 2)}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-neutral-500">Status</span>
                <span className="text-amber-700 font-semibold">Pending Owner Verification</span>
              </div>
            </div>

            {receipt.waUrl && (
              <a
                href={receipt.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Notify Owner on WhatsApp (UTR Included)</span>
              </a>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={resetAll}
                className="flex-1 min-w-[160px] py-2.5 rounded-lg border border-neutral-300 hover:border-[#0D0E12] text-xs font-semibold text-[#0D0E12] cursor-pointer"
              >
                New Application
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/dashboard')}
                className="flex-1 min-w-[160px] py-2.5 rounded-lg bg-[#0D0E12] hover:bg-[#232630] text-white text-xs font-semibold cursor-pointer"
              >
                Open Dashboard
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
