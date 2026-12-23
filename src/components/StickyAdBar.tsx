import { useEffect, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { Campaign } from '../types/adwafa';
import { ResilientImage } from './ResilientImage';
import { toSafeHttpUrl, trackAdEvent } from '../lib/formatters';

interface StickyAdBarProps {
  ads: Campaign[];
}

const STICKY_REAPPEAR_MS = 120_000;

export function StickyAdBar({ ads }: StickyAdBarProps) {
  const [visible, setVisible] = useState(true);
  const [idx, setIdx] = useState(0);
  const impressedRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const ad = ads && ads.length > 0 ? ads[idx % ads.length] : null;

  useEffect(() => {
    if (ad && visible && !impressedRef.current.has(ad.id)) {
      impressedRef.current.add(ad.id);
      trackAdEvent(ad.id, 'impression');
    }
  }, [ad, visible]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!ad || !visible) return null;

  const handleClose = () => {
    setVisible(false);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setIdx((i) => i + 1);
      setVisible(true);
    }, STICKY_REAPPEAR_MS);
  };

  return (
    <div
      aria-label="Sticky bottom advertisement"
      className="fixed bottom-0 inset-x-0 z-30 bg-[#0D0E12]/95 backdrop-blur-md text-white border-t border-neutral-800 px-3 sm:px-6 py-2.5 shadow-2xl"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg overflow-hidden bg-neutral-800 shrink-0">
            <ResilientImage
              src={ad.mediaUrl}
              alt={ad.title}
              fallbackTitle={ad.companyName}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wide text-[#FF5A1F] font-semibold">
              Ad · {ad.companyName}
            </div>
            <div className="text-xs sm:text-sm font-semibold text-white truncate">{ad.title}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={toSafeHttpUrl(ad.targetWebsiteUrl)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackAdEvent(ad.id, 'click')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-xs font-semibold whitespace-nowrap"
          >
            <span>{ad.ctaLabel || 'Visit'}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close sticky advertisement"
            className="p-1.5 text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
