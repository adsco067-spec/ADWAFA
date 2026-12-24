import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, ExternalLink, Pause, Play } from 'lucide-react';
import type { Campaign, OwnerVideoAd } from '../types/adwafa';
import { ResilientImage } from './ResilientImage';
import { VideoAdPlayer } from './VideoAdPlayer';
import { formatPerDay, getAdTimingInfo, toSafeHttpUrl, trackAdEvent } from '../lib/formatters';

interface LargeVideoShowcaseProps {
  paidAds: Campaign[];
  ownerAds: OwnerVideoAd[];
  brandName: string;
  monthlyPrice: number;
  maxSlots?: number;
  onNavigate: (path: string) => void;
  tall?: boolean;
}

interface ShowcaseItem {
  id: string;
  isPaid: boolean;
  title: string;
  description: string;
  companyName: string;
  mediaUrl: string;
  mediaType: 'video' | 'image';
  thumbnailUrl?: string;
  targetWebsiteUrl: string;
  ctaLabel: string;
  endDate?: string;
  videoViews?: number;
  clicks?: number;
}

export function LargeVideoShowcase({
  paidAds,
  ownerAds,
  brandName,
  monthlyPrice,
  maxSlots = 3,
  onNavigate,
  tall = false,
}: LargeVideoShowcaseProps) {
  const items: ShowcaseItem[] =
    paidAds.length > 0
      ? paidAds.slice(0, maxSlots).map((ad) => ({
          id: ad.id,
          isPaid: true,
          title: ad.title,
          description: ad.description || '',
          companyName: ad.companyName,
          mediaUrl: ad.mediaUrl,
          mediaType:
            ad.mediaType === 'video' || /\.(mp4|m4v|webm|mov|ogv|mkv)(\?|$)/i.test(ad.mediaUrl || '')
              ? 'video'
              : 'image',
          thumbnailUrl: ad.thumbnailUrl,
          targetWebsiteUrl: ad.targetWebsiteUrl,
          ctaLabel: ad.ctaLabel || 'Visit Advertiser Website',
          endDate: ad.endDate,
          videoViews: ad.videoViews,
          clicks: ad.clicks,
        }))
      : ownerAds.slice(0, maxSlots).map((ov) => ({
          id: ov.id,
          isPaid: false,
          title: ov.title,
          description: ov.description || '',
          companyName: brandName,
          mediaUrl: ov.mediaUrl,
          mediaType:
            ov.mediaType === 'video' || /\.(mp4|m4v|webm|mov|ogv|mkv)(\?|$)/i.test(ov.mediaUrl || '')
              ? 'video'
              : 'image',
          targetWebsiteUrl: ov.targetWebsiteUrl || '/contact',
          ctaLabel: ov.ctaLabel || 'Learn More',
        }));

  const [activeIndex, setActiveIndex] = useState(0);
  const [autoRotatePaused, setAutoRotatePaused] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const impressedRef = useRef<Set<string>>(new Set());

  const total = items.length;
  const safeIndex = total > 0 ? activeIndex % total : 0;
  const current = items[safeIndex];

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    if (!current || !current.isPaid) return;
    if (!impressedRef.current.has(current.id)) {
      impressedRef.current.add(current.id);
      trackAdEvent(current.id, 'impression');
    }
  }, [current]);

  // Safety fallback rotation timer when multiple videos exist (never interrupts fullscreen or hover).
  useEffect(() => {
    if (total <= 1 || autoRotatePaused || isHovering || isFullscreen) return;
    const ms = current?.mediaType === 'video' ? 30000 : 7000;
    const id = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, ms);
    return () => window.clearTimeout(id);
  }, [total, safeIndex, autoRotatePaused, isHovering, isFullscreen, current?.mediaType]);

  if (!current) return null;

  const isExt = /^https?:\/\//i.test(current.targetWebsiteUrl || '');
  const timing = current.isPaid && current.endDate ? getAdTimingInfo(current.endDate) : null;
  const perDayText = formatPerDay(monthlyPrice);
  const playerHeightClass = tall
    ? 'w-full aspect-video min-h-[240px] sm:min-h-[380px] lg:min-h-[500px] max-h-[82vh]'
    : 'w-full aspect-video min-h-[220px] sm:min-h-[340px] lg:min-h-[460px] max-h-[76vh]';

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + total) % total);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % total);

  return (
    <div
      className="space-y-4"
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
    >
      <article className="bg-[#0D0E12] text-white border border-neutral-800 rounded-2xl overflow-hidden shadow-2xl">
        {/* Large screen-responsive video viewport */}
        <div className={`${playerHeightClass} bg-black relative`}>
          {current.mediaType === 'video' ? (
            <VideoAdPlayer
              key={current.id}
              src={current.mediaUrl}
              poster={current.thumbnailUrl}
              autoPlay
              loop={total === 1}
              controls
              title={current.title}
              onFirstPlay={() => {
                if (current.isPaid) trackAdEvent(current.id, 'video_view');
              }}
              onEnded={() => {
                if (total > 1 && !autoRotatePaused && !isFullscreen) {
                  goNext();
                }
              }}
              className="w-full h-full object-contain bg-black"
            />
          ) : (
            <div className="relative w-full h-full">
              <ResilientImage
                src={current.mediaUrl}
                alt={current.title}
                fallbackTitle={current.companyName}
                className="w-full h-full object-contain bg-black"
              />
              {current.isPaid && (
                <button
                  type="button"
                  onClick={() => trackAdEvent(current.id, 'video_view')}
                  className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/40 text-white cursor-pointer transition-colors"
                  aria-label={`Play ${current.title}`}
                >
                  <Play className="w-12 h-12" />
                </button>
              )}
            </div>
          )}

          {/* Top-left slot & timing badge */}
          <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
            <span className="px-2.5 py-1 rounded-md bg-black/75 border border-white/15 text-white text-[11px] font-mono-num font-semibold">
              Video Slot {safeIndex + 1} / {maxSlots}
            </span>
            {current.isPaid && timing ? (
              <span className="px-2.5 py-1 rounded-md bg-black/75 border border-amber-400/30 text-amber-300 text-[11px] font-mono-num">
                {timing.shortLabel}
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-md bg-emerald-600/90 text-white text-[11px] font-semibold">
                Open to Book · {perDayText}
              </span>
            )}
          </div>

          {/* Prev / Next large overlay arrows when multiple videos are live */}
          {total > 1 && (
            <>
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous video ad"
                className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/65 hover:bg-black/90 text-white border border-white/20 flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Next video ad"
                className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/65 hover:bg-black/90 text-white border border-white/20 flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {/* Footer metadata + CTA */}
        <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/10">
          <div className="min-w-0 space-y-1 flex-1">
            <div className="text-xs font-semibold text-[#FF5A1F] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{current.companyName}</span>
              <span aria-hidden="true">·</span>
              <span>{current.isPaid ? 'Large Featured Video Ad' : 'Featured Showcase Video'}</span>
              {current.isPaid && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-neutral-300">
                    {current.videoViews ?? 0} views · {current.clicks ?? 0} clicks
                  </span>
                </>
              )}
              {timing && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-amber-300">{timing.label}</span>
                </>
              )}
            </div>
            <h3 className="font-display text-lg sm:text-2xl font-bold text-white leading-tight">
              {current.title}
            </h3>
            {current.description && (
              <p className="text-xs sm:text-sm text-neutral-300 max-w-3xl">{current.description}</p>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {total > 1 && (
              <button
                type="button"
                onClick={() => setAutoRotatePaused((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white cursor-pointer"
                title={autoRotatePaused ? 'Resume auto-switch' : 'Pause auto-switch'}
              >
                {autoRotatePaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{autoRotatePaused ? 'Auto' : 'Pause'}</span>
              </button>
            )}
            {current.isPaid || isExt ? (
              <a
                href={toSafeHttpUrl(current.targetWebsiteUrl)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  if (current.isPaid) trackAdEvent(current.id, 'click');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold whitespace-nowrap"
              >
                {current.ctaLabel} <ExternalLink className="w-4 h-4" />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate(current.targetWebsiteUrl || '/contact')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                {current.ctaLabel} <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </article>

      {/* Large screen-friendly slot selector bar (always shows all 3 slots) */}
      {(total > 1 || (paidAds.length > 0 && paidAds.length < maxSlots)) && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {Array.from({ length: maxSlots }).map((_, slotIdx) => {
            const item = items[slotIdx];
            if (!item) {
              return (
                <button
                  key={`open-slot-${slotIdx}`}
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className="text-left rounded-xl border border-dashed border-neutral-300 bg-white hover:border-[#FF5A1F] px-4 py-3 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-emerald-700 font-semibold">
                    <span>Slot 0{slotIdx + 1} · Open</span>
                    <span>{perDayText}</span>
                  </div>
                  <div className="text-xs font-semibold text-neutral-700 mt-1">
                    Book this large video slot →
                  </div>
                </button>
              );
            }
            const active = slotIdx === safeIndex;
            const slotTiming = item.isPaid && item.endDate ? getAdTimingInfo(item.endDate) : null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(slotIdx)}
                className={`text-left rounded-xl border px-4 py-3 transition-all cursor-pointer ${
                  active
                    ? 'bg-[#0D0E12] text-white border-[#FF5A1F] shadow-md'
                    : 'bg-white text-[#0D0E12] border-neutral-200 hover:border-neutral-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num">
                  <span className={active ? 'text-[#FF5A1F] font-semibold' : 'text-neutral-500 font-semibold'}>
                    Slot 0{slotIdx + 1} {active ? '· Playing' : ''}
                  </span>
                  <span className={active ? 'text-amber-300' : 'text-neutral-500'}>
                    {slotTiming ? slotTiming.shortLabel : 'Open to Book'}
                  </span>
                </div>
                <div className={`text-sm font-semibold truncate mt-1 ${active ? 'text-white' : 'text-[#0D0E12]'}`}>
                  {item.title}
                </div>
                <div className={`text-[11px] truncate ${active ? 'text-neutral-300' : 'text-neutral-500'}`}>
                  {item.companyName}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
