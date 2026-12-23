import { useEffect, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { Campaign } from '../types/adwafa';
import { ResilientImage } from './ResilientImage';
import { formatInrSmart, toSafeHttpUrl, trackAdEvent } from '../lib/formatters';

interface SponsoredReminderWidgetProps {
  ads: Campaign[];
}

// Reappear every 2 minutes (120,000 ms) while visitors browse the website
const REMINDER_INTERVAL_MS = 120_000;
const INITIAL_SHOW_DELAY_MS = 8_000;

export function SponsoredReminderWidget({ ads }: SponsoredReminderWidgetProps) {
  const [visibleAd, setVisibleAd] = useState<Campaign | null>(null);
  const indexRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!ads || ads.length === 0) {
      setVisibleAd(null);
      return;
    }

    const scheduleShow = (delayMs: number) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        const nextAd = ads[indexRef.current % ads.length];
        indexRef.current += 1;
        setVisibleAd(nextAd);
        trackAdEvent(nextAd.id, 'impression');
      }, delayMs);
    };

    scheduleShow(INITIAL_SHOW_DELAY_MS);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [ads]);

  const handleDismiss = () => {
    const current = visibleAd;
    setVisibleAd(null);
    if (!ads || ads.length === 0) return;
    // Always re-appear after 2 minutes (or the ad's configured cooldown if longer)
    const cooldownMs = current?.cooldownSeconds
      ? Math.max(REMINDER_INTERVAL_MS, current.cooldownSeconds * 1000)
      : REMINDER_INTERVAL_MS;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const nextAd = ads[indexRef.current % ads.length];
      indexRef.current += 1;
      setVisibleAd(nextAd);
      trackAdEvent(nextAd.id, 'impression');
    }, cooldownMs);
  };

  if (!visibleAd) return null;

  return (
    <aside
      aria-label="Sponsored reminder advertisement"
      className="fixed bottom-20 sm:bottom-5 right-4 z-40 w-[300px] sm:w-[320px] bg-white border border-neutral-200 rounded-xl shadow-2xl overflow-hidden"
    >
      <div className="px-3.5 py-2 bg-[#0D0E12] text-white flex items-center justify-between text-[11px]">
        <span className="font-medium truncate">
          Sponsored · {visibleAd.companyName}
        </span>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss sponsored reminder"
          className="text-neutral-400 hover:text-white cursor-pointer shrink-0 ml-2"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="p-3.5 flex items-start gap-3">
        <div className="w-16 h-16 rounded-lg overflow-hidden bg-neutral-900 shrink-0">
          <ResilientImage
            src={visibleAd.mediaUrl}
            alt={visibleAd.title}
            fallbackTitle={visibleAd.companyName}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="font-semibold text-xs text-[#0D0E12] leading-snug line-clamp-2">
            {visibleAd.title}
          </div>
          <p className="text-[11px] text-neutral-600 line-clamp-2">{visibleAd.description}</p>
          <div className="pt-1 flex items-center justify-between text-[11px]">
            <span className="font-mono-num text-neutral-500">
              {visibleAd.pricingModel === 'monthly' ? 'Featured' : `${formatInrSmart(visibleAd.unitRate)} CPC`}
            </span>
            <a
              href={toSafeHttpUrl(visibleAd.targetWebsiteUrl)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackAdEvent(visibleAd.id, 'click')}
              className="inline-flex items-center gap-1 font-semibold text-[#FF5A1F] hover:text-[#E04810]"
            >
              {visibleAd.ctaLabel || 'Open'} <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </aside>
  );
}
