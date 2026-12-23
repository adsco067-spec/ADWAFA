import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, QrCode, Smartphone } from 'lucide-react';
import { buildAppSpecificUpiLinks, buildUpiDeepLink } from '../lib/upi';
import { formatInr } from '../lib/formatters';
import type { UpiPaymentConfig } from '../types/adwafa';

interface UpiPaymentPanelProps {
  config?: UpiPaymentConfig | null;
  amountInr: number;
  note?: string;
  transactionRef?: string;
  compact?: boolean;
}

export function UpiPaymentPanel({ config, amountInr, note, transactionRef, compact = false }: UpiPaymentPanelProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedField, setCopiedField] = useState<'upi' | 'mobile' | null>(null);

  const upiReady = Boolean(config?.enabled && config.upiId?.trim());
  const customQrReady = Boolean(config?.enabled && config.customQrUrl?.trim());
  const useCustomQr = Boolean(customQrReady && (config?.preferCustomQr || !upiReady));
  const safeAmount = Number.isFinite(amountInr) && amountInr > 0 ? amountInr : 0;

  const deepLinks = useMemo(() => {
    if (!upiReady || !config) return null;
    return buildAppSpecificUpiLinks({
      upiId: config.upiId,
      payeeName: config.payeeName || 'ADWAFA',
      amountInr: safeAmount,
      note,
      transactionRef,
    });
  }, [upiReady, config, safeAmount, note, transactionRef]);

  const upiUri = useMemo(() => {
    if (!upiReady || !config) return '';
    return buildUpiDeepLink({
      upiId: config.upiId,
      payeeName: config.payeeName || 'ADWAFA',
      amountInr: safeAmount,
      note,
      transactionRef,
    });
  }, [upiReady, config, safeAmount, note, transactionRef]);

  useEffect(() => {
    let active = true;
    if (!upiUri || useCustomQr) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(upiUri, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0D0E12',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [upiUri, useCustomQr]);

  const copyValue = async (val: string, field: 'upi' | 'mobile') => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      setCopiedField(null);
    }
  };

  if (!config || !config.enabled || (!upiReady && !customQrReady)) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1">
        <div className="font-semibold flex items-center gap-1.5">
          <QrCode className="w-4 h-4" /> UPI / QR Payment Not Configured Yet
        </div>
        <p>
          The website owner has not set their receiving mobile number / UPI ID yet. Owner can configure it inside{' '}
          <strong>Admin Panel → Payments &amp; Invoices → UPI &amp; QR Settings</strong>.
        </p>
      </div>
    );
  }

  const displayedQr = useCustomQr ? config.customQrUrl : qrDataUrl;
  const hasUpiId = Boolean(config.upiId?.trim());

  return (
    <div className={`rounded-xl border border-neutral-200 bg-[#FAFAFA] ${compact ? 'p-4 space-y-3' : 'p-5 space-y-4'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#0D0E12] text-white flex items-center justify-center">
            <QrCode className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-[#0D0E12]">Pay via Any UPI App or QR</div>
            <div className="text-[11px] text-neutral-500">GPay · PhonePe · Paytm · BHIM · Amazon Pay</div>
          </div>
        </div>
        {safeAmount > 0 && (
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wide text-neutral-500 font-semibold">Amount</div>
            <div className="font-mono-num text-lg font-bold text-[#0D0E12]">{formatInr(safeAmount, 2)}</div>
          </div>
        )}
      </div>

      {/* QR Code Area */}
      <div className={`flex ${compact ? 'flex-col sm:flex-row' : 'flex-col sm:flex-row'} items-center gap-4 bg-white border border-neutral-200 rounded-xl p-4`}>
        <div className="shrink-0 flex flex-col items-center gap-2">
          <div className={`${compact ? 'w-40 h-40' : 'w-48 h-48'} rounded-xl border border-neutral-200 ${useCustomQr ? 'bg-black p-1' : 'bg-white p-2'} flex items-center justify-center overflow-hidden`}>
            {displayedQr ? (
              <img
                src={displayedQr}
                alt={`UPI QR code for ${config.payeeName}`}
                className="w-full h-full object-contain rounded-lg"
              />
            ) : (
              <QrCode className="w-10 h-10 text-neutral-300" />
            )}
          </div>
          {displayedQr && (
            <a
              href={displayedQr}
              download={useCustomQr ? `adwafa-upi-qr-${safeAmount > 0 ? Math.round(safeAmount) : 'pay'}.jpg` : `adwafa-upi-qr-${safeAmount > 0 ? Math.round(safeAmount) : 'pay'}.png`}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-600 hover:text-[#FF5A1F]"
            >
              <Download className="w-3 h-3" /> Save QR Image
            </a>
          )}
        </div>

        <div className="flex-1 min-w-0 w-full space-y-2.5 text-xs">
          <div>
            <div className="text-[11px] text-neutral-500">Payee Name</div>
            <div className="font-bold text-[#0D0E12] text-sm truncate">{config.payeeName || 'ADWAFA'}</div>
          </div>

          {hasUpiId && (
            <div className="rounded-lg border border-neutral-200 bg-[#FAFAFA] px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wide text-neutral-500 font-semibold">UPI ID</div>
                <div className="font-mono-num font-bold text-[#0D0E12] truncate">{config.upiId}</div>
              </div>
              <button
                type="button"
                onClick={() => copyValue(config.upiId, 'upi')}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-300 bg-white hover:border-[#FF5A1F] text-[11px] font-semibold cursor-pointer"
              >
                {copiedField === 'upi' ? <><Check className="w-3 h-3 text-emerald-600" /> Copied</> : <><Copy className="w-3 h-3" /> Copy</>}
              </button>
            </div>
          )}

          {config.mobileNumber?.trim() && (
            <div className="rounded-lg border border-neutral-200 bg-[#FAFAFA] px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wide text-neutral-500 font-semibold">UPI Mobile Number</div>
                <div className="font-mono-num font-semibold text-[#0D0E12] truncate">{config.mobileNumber}</div>
              </div>
              <button
                type="button"
                onClick={() => copyValue(config.mobileNumber, 'mobile')}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-300 bg-white hover:border-[#FF5A1F] text-[11px] font-semibold cursor-pointer"
              >
                {copiedField === 'mobile' ? <><Check className="w-3 h-3 text-emerald-600" /> Copied</> : <><Copy className="w-3 h-3" /> Copy</>}
              </button>
            </div>
          )}

          <p className="text-[11px] text-neutral-500 leading-relaxed">
            {useCustomQr
              ? `Scan the official QR code above with PhonePe, GPay, Paytm, or BHIM and enter ${safeAmount > 0 ? formatInr(safeAmount, 2) : 'the exact payable amount'}.`
              : safeAmount > 0
                ? `Amount (${formatInr(safeAmount, 2)}) is auto-filled when you scan this QR or tap any UPI app below.`
                : 'Scan this QR with any UPI app to pay directly.'}
          </p>
        </div>
      </div>

      {/* Direct UPI App Launchers */}
      {deepLinks && (
        <div className="space-y-2">
          <a
            href={deepLinks.any}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold transition-colors"
          >
            <Smartphone className="w-4 h-4" />
            <span>{safeAmount > 0 ? `Pay ${formatInr(safeAmount, 2)} via UPI App` : 'Open UPI App to Pay'}</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-80" />
          </a>

          <div className="grid grid-cols-3 gap-2">
            <a
              href={deepLinks.gpay}
              className="py-2 px-2 rounded-lg border border-neutral-300 bg-white hover:border-[#0D0E12] text-center text-xs font-semibold text-[#0D0E12] transition-colors"
            >
              Google Pay
            </a>
            <a
              href={deepLinks.phonepe}
              className="py-2 px-2 rounded-lg border border-neutral-300 bg-white hover:border-[#0D0E12] text-center text-xs font-semibold text-[#0D0E12] transition-colors"
            >
              PhonePe
            </a>
            <a
              href={deepLinks.paytm}
              className="py-2 px-2 rounded-lg border border-neutral-300 bg-white hover:border-[#0D0E12] text-center text-xs font-semibold text-[#0D0E12] transition-colors"
            >
              Paytm
            </a>
          </div>
          <p className="text-[11px] text-neutral-500 text-center">
            On desktop? Simply scan the QR code above using your phone camera, GPay, PhonePe, or Paytm.
          </p>
        </div>
      )}

      {config.instructions && (
        <p className="text-[11px] text-neutral-600 bg-white border border-neutral-200 rounded-lg p-3 leading-relaxed">
          {config.instructions}
        </p>
      )}
    </div>
  );
}
