import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, ExternalLink, Pause, Play } from 'lucide-react';
import type { Campaign, MainBannerSlot } from '../types/adwafa';
import { ResilientImage } from './ResilientImage';
import { VideoAdPlayer } from './VideoAdPlayer';
import { formatInrSmart, getAdTimingInfo, toSafeHttpUrl, trackAdEvent } from '../lib/formatters';

interface SlidingBannerCarouselProps {
  slots: Array<MainBannerSlot & { campaign: Campaign | null; pairedVideoCampaign?: Campaign | null }>;
  onNavigate: (path: string) => void;
}

interface CarouselSlide {
  key: string;
  slot: MainBannerSlot & { campaign: Campaign | null; pairedVideoCampaign?: Campaign | null };
  campaign: Campaign | null;
  isPairedVideo: boolean;
}

export function SlidingBannerCarousel({ slots, onNavigate }: SlidingBannerCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const impressedRef = useRef<Set<string>>(new Set());

  const slides: CarouselSlide[] = [];
  const slotFirstSlideIndex = new Map<number, number>();
  for (const slot of slots) {
    slotFirstSlideIndex.set(slot.slotNumber, slides.length);
    slides.push({
      key: `slot-${slot.slotNumber}-main`,
      slot,
      campaign: slot.campaign,
      isPairedVideo: false,
    });
    if (slot.pairedVideoCampaign) {
      slides.push({
        key: `slot-${slot.slotNumber}-video-${slot.pairedVideoCampaign.id}`,
        slot,
        campaign: slot.pairedVideoCampaign,
        isPairedVideo: true,
      });
    }
  }

  const totalSlides = Math.max(1, slides.length);
  const currentSlide = slides[activeIndex % totalSlides];
  const activeSlotNumber = currentSlide?.slot.slotNumber;

  useEffect(() => {
    if (paused || totalSlides <= 1) return;
    const id = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % totalSlides);
    }, 5000);
    return () => clearInterval(id);
  }, [paused, totalSlides]);

  useEffect(() => {
    const camp = currentSlide?.campaign;
    if (camp && !impressedRef.current.has(camp.id)) {
      impressedRef.current.add(camp.id);
      trackAdEvent(camp.id, 'impression');
    }
  }, [currentSlide]);

  if (!currentSlide) return null;

  return (
    <section
      className="relative bg-[#0D0E12] text-white border-b border-neutral-800 overflow-hidden"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-label="ADWAFA 6-slot sliding main banner ads"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[780px] h-[340px] rounded-full bg-[#FF5A1F]/12 blur-[100px]"
      />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-7">
        {/* Sliding Viewport */}
        <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#14161D] shadow-2xl shadow-black/40">
          <div
            className="flex transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{ transform: `translateX(-${(activeIndex % totalSlides) * 100}%)` }}
          >
            {slides.map(({ key, slot, campaign: camp, isPairedVideo }, slideIdx) => {
              const isPaidAd = Boolean(camp);
              const heading = camp ? camp.title : slot.fallbackHeading;
              const description = camp ? camp.description : slot.fallbackDescription;
              const imageUrl = camp ? camp.mediaUrl : slot.fallbackImageUrl;
              const isVideoMedia = camp
                ? camp.mediaType === 'video' || /\.(mp4|m4v|webm|mov|ogv|mkv)(\?|$)/i.test(imageUrl || '')
                : slot.fallbackMediaType === 'video' || /\.(mp4|m4v|webm|mov|ogv|mkv)(\?|$)/i.test(imageUrl || '');
              const fallbackLink = (slot.fallbackCtaPath || '/banner-ads').trim();
              const isExternalFallback = /^https?:\/\//i.test(fallbackLink);
              const kicker = camp
                ? isPairedVideo
                  ? `Slide Slot 0${slot.slotNumber} · Video Add-On · ${camp.companyName}`
                  : `Slide Slot 0${slot.slotNumber} · Sponsored · ${camp.companyName}`
                : slot.fallbackTag;
              const pricingNote = camp
                ? camp.pricingModel === 'monthly'
                  ? isPairedVideo ? 'Video Add-On Slot' : 'Monthly Featured Slot'
                  : `${formatInrSmart(camp.unitRate)} / Verified Click`
                : '6 Independent Slide Slots';
              const timing = camp ? getAdTimingInfo(camp.endDate) : null;

              return (
                <div
                  key={key}
                  className="w-full shrink-0 grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[340px] sm:min-h-[390px]"
                >
                  <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-6">
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-neutral-400">
                        <span className="text-[#FF5A1F] font-semibold">{kicker}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{pricingNote}</span>
                        {timing?.isBooked ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num text-amber-300">{timing.label}</span>
                          </>
                        ) : null}
                      </div>

                      {slideIdx === 0 ? (
                        <h1
                          className="font-display font-bold tracking-tight text-white leading-[1.08]"
                          style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.85rem)', textWrap: 'balance' }}
                        >
                          {heading}
                        </h1>
                      ) : (
                        <h2
                          className="font-display font-bold tracking-tight text-white leading-[1.08]"
                          style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.85rem)', textWrap: 'balance' }}
                        >
                          {heading}
                        </h2>
                      )}

                      <p className="text-sm sm:text-base text-neutral-300 leading-relaxed max-w-xl">
                        {description}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {isPaidAd && camp ? (
                        <a
                          href={toSafeHttpUrl(camp.targetWebsiteUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => trackAdEvent(camp.id, 'click')}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                        >
                          <span>{camp.ctaLabel || 'Visit Website'}</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      ) : isExternalFallback ? (
                        <a
                          href={toSafeHttpUrl(fallbackLink)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                        >
                          <span>{slot.fallbackCtaLabel || 'Visit Website'}</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNavigate(fallbackLink)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <span>{slot.fallbackCtaLabel || 'Book This Slot'}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigate('/pricing')}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-neutral-700 hover:border-neutral-500 text-neutral-200 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
                      >
                        View Pricing
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-6 relative min-h-[220px] lg:min-h-full bg-neutral-900 overflow-hidden">
                    {isVideoMedia ? (
                      <VideoAdPlayer
                        src={imageUrl}
                        poster={camp?.thumbnailUrl}
                        autoPlay
                        loop
                        title={heading}
                        onFirstPlay={camp ? () => trackAdEvent(camp.id, 'video_view') : undefined}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ResilientImage
                        src={imageUrl}
                        alt={heading}
                        fallbackTitle={heading}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-r from-[#14161D]/85 via-[#14161D]/25 to-transparent pointer-events-none lg:block hidden" />
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
                    <div className="absolute bottom-4 right-4 px-2.5 py-1 rounded-md bg-black/70 backdrop-blur-sm border border-white/10 text-white text-[11px] font-mono-num">
                      Slot 0{slot.slotNumber} / 06{isPairedVideo ? ' · Video' : ''}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Left / Right Slide Arrows */}
          <button
            type="button"
            onClick={() => setActiveIndex((i) => (i - 1 + totalSlides) % totalSlides)}
            aria-label="Previous slide ad"
            className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 flex items-center justify-center cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setActiveIndex((i) => (i + 1) % totalSlides)}
            aria-label="Next slide ad"
            className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 flex items-center justify-center cursor-pointer transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* 6 Independent Slot Selector Tabs */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 flex-1 min-w-0">
            {slots.map((slot) => {
              const isActive = slot.slotNumber === activeSlotNumber;
              const isSponsored = Boolean(slot.campaign);
              const targetIdx = slotFirstSlideIndex.get(slot.slotNumber) ?? 0;
              return (
                <button
                  key={slot.slotNumber}
                  type="button"
                  onClick={() => setActiveIndex(targetIdx)}
                  className={`px-3 py-2.5 rounded-xl text-left border transition-all duration-150 cursor-pointer min-w-0 ${
                    isActive
                      ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white shadow-lg shadow-[#FF5A1F]/25'
                      : 'bg-[#16181F]/90 border-white/10 text-neutral-300 hover:border-white/25 hover:bg-[#1B1E27]'
                  }`}
                >
                  <div className="font-mono-num text-[11px] font-semibold">
                    Slide 0{slot.slotNumber}{slot.pairedVideoCampaign ? ' + Vid' : ''}
                  </div>
                  <div className={`text-[11px] truncate ${isActive ? 'text-white/90' : 'text-neutral-500'}`}>
                    {isSponsored ? slot.campaign!.companyName : 'Available'}
                  </div>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Resume auto slide' : 'Pause auto slide'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-800 bg-[#16181F] text-xs text-neutral-300 hover:text-white cursor-pointer shrink-0"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{paused ? 'Play' : 'Pause'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
