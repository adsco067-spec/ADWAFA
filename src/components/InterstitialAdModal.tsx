import { useEffect, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { Campaign } from '../types/adwafa';
import { ResilientImage } from './ResilientImage';
import { toSafeHttpUrl, trackAdEvent } from '../lib/formatters';

interface InterstitialAdModalProps {
  ads: Campaign[];
  routeKey: string;
}

const INTERSTITIAL_COOLDOWN_MS = 120_000;

export function InterstitialAdModal({ ads, routeKey }: InterstitialAdModalProps) {
  const [activeAd, setActiveAd] = useState<Campaign | null>(null);
  const lastShownRef = useRef<number>(0);
  const prevRouteRef = useRef<string>(routeKey);
  const idxRef = useRef<number>(0);

  useEffect(() => {
    if (prevRouteRef.current === routeKey) return;
    prevRouteRef.current = routeKey;
    if (!ads || ads.length === 0) return;

    const now = Date.now();
    if (lastShownRef.current && now - lastShownRef.current < INTERSTITIAL_COOLDOWN_MS) return;

    const ad = ads[idxRef.current % ads.length];
    idxRef.current += 1;
    lastShownRef.current = now;
    setActiveAd(ad);
    trackAdEvent(ad.id, 'impression');
  }, [routeKey, ads]);

  if (!activeAd) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sponsored interstitial advertisement"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-neutral-200">
        <div className="px-4 py-2.5 bg-[#0D0E12] text-white flex items-center justify-between text-xs">
          <span className="font-medium">Sponsored Ad · {activeAd.companyName}</span>
          <button
            type="button"
            onClick={() => setActiveAd(null)}
            aria-label="Close advertisement"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold cursor-pointer"
          >
            Close <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="aspect-[16/9] bg-neutral-900 overflow-hidden">
          <ResilientImage
            src={activeAd.mediaUrl}
            alt={activeAd.title}
            fallbackTitle={activeAd.companyName}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="p-5 sm:p-6 space-y-3">
          <h3 className="font-display text-xl font-bold text-[#0D0E12]">{activeAd.title}</h3>
          <p className="text-sm text-neutral-600 leading-relaxed">{activeAd.description}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={toSafeHttpUrl(activeAd.targetWebsiteUrl)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackAdEvent(activeAd.id, 'click')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold"
            >
              <span>{activeAd.ctaLabel || 'Visit Website'}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={() => setActiveAd(null)}
              className="px-4 py-2.5 rounded-lg border border-neutral-300 text-neutral-700 text-sm font-semibold cursor-pointer hover:bg-neutral-50"
            >
              Continue to Page
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
