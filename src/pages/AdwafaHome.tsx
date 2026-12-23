import { useEffect, useRef } from 'react';
import {
  ArrowRight,
  Bell,
  ExternalLink,
  Film,
  Image as ImageIcon,
  LayoutTemplate,
  MessageCircle,
  Play,
  ShieldCheck,
  Sparkles,
  Youtube,
} from 'lucide-react';
import type { PublicSiteData } from '../types/adwafa';
import { SlidingBannerCarousel } from '../components/SlidingBannerCarousel';
import { NativeAdStrip } from '../components/NativeAdStrip';
import { ResilientImage } from '../components/ResilientImage';
import { VideoAdPlayer } from '../components/VideoAdPlayer';
import { formatInrSmart, formatPerDay, getAdTimingInfo, toSafeHttpUrl, trackAdEvent } from '../lib/formatters';
import { buildGeneralApplyMessage, buildWhatsAppUrl, sanitizeWhatsAppNumber } from '../lib/whatsapp';

interface AdwafaHomeProps {
  data: PublicSiteData;
  onNavigate: (path: string) => void;
}

export function AdwafaHome({ data, onNavigate }: AdwafaHomeProps) {
  const { content, pricing, mainBannerSlots, smallBannerAds, videoAds, ownerVideoAds = [] } = data;
  const impressedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    for (const ad of [...smallBannerAds, ...videoAds]) {
      if (!impressedRef.current.has(ad.id)) {
        impressedRef.current.add(ad.id);
        trackAdEvent(ad.id, 'impression');
      }
    }
  }, [smallBannerAds, videoAds]);

  const occupiedSlots = mainBannerSlots.filter((s) => Boolean(s.campaign)).length;
  const hasWa = Boolean(sanitizeWhatsAppNumber(content.whatsappNumber));
  const waHref = buildWhatsAppUrl(content.whatsappNumber, buildGeneralApplyMessage(content.brandName));

  return (
    <main className="bg-[#FAFAFA] text-[#0D0E12]">
      {/* 1. SIX INDEPENDENT SLIDING MAIN BANNER AD SLOTS */}
      <SlidingBannerCarousel slots={mainBannerSlots} onNavigate={onNavigate} />

      {/* 2. LIVE PLATFORM SNAPSHOT STRIP (100% REAL STATE, ZERO FAKE REVENUE/CLICKS) */}
      <section className="bg-white border-b border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200/80">
            <div className="py-6 sm:pr-6">
              <div className="font-mono-num text-2xl sm:text-[26px] font-bold text-[#0D0E12] tracking-tight">
                {occupiedSlots} / {pricing.main_banner.maxSlots}
              </div>
              <div className="text-xs text-neutral-500 mt-1">Active Main Slide Slots</div>
            </div>
            <div className="py-6 lg:px-6">
              <div className="font-mono-num text-2xl sm:text-[26px] font-bold text-[#0D0E12] tracking-tight">
                {formatInrSmart(pricing.main_banner.cpcPrice)} CPC
              </div>
              <div className="text-xs text-neutral-500 mt-1">
                Main Banner · {formatInrSmart(pricing.main_banner.monthlyPrice)}/mo
              </div>
            </div>
            <div className="py-6 lg:px-6">
              <div className="font-mono-num text-2xl sm:text-[26px] font-bold text-[#0D0E12] tracking-tight">
                {formatInrSmart(pricing.small_banner.cpcPrice)} CPC
              </div>
              <div className="text-xs text-neutral-500 mt-1">
                Small Banner · {formatInrSmart(pricing.small_banner.monthlyPrice)}/mo
              </div>
            </div>
            <div className="py-6 lg:pl-6">
              <div className="font-mono-num text-2xl sm:text-[26px] font-bold text-[#FF5A1F] tracking-tight">
                {formatInrSmart(pricing.video_ad.cpvPrice)} CPV
              </div>
              <div className="text-xs text-neutral-500 mt-1">
                Video Ads · Bot-Filtered Tracking
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. SMALL BANNER ADS STRIP (RECTANGULAR CPC PLACEMENTS) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <div className="text-xs font-semibold text-[#FF5A1F]">Small Banner Ads · Rectangular CPC Strip</div>
            <h2 className="font-display text-2xl font-bold text-[#0D0E12] mt-1">
              Featured Compact Advertisers
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/small-banner-ads')}
            className="text-xs font-semibold text-[#0D0E12] hover:text-[#FF5A1F] cursor-pointer whitespace-nowrap"
          >
            View Small Banner Ads ({formatInrSmart(pricing.small_banner.cpcPrice)} CPC) →
          </button>
        </div>

        {smallBannerAds.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {smallBannerAds.map((ad) => (
              <a
                key={ad.id}
                href={toSafeHttpUrl(ad.targetWebsiteUrl)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackAdEvent(ad.id, 'click')}
                className="group bg-white border border-neutral-200 hover:border-[#0D0E12] rounded-xl p-3 flex items-center gap-3 transition-colors"
              >
                <div className="w-20 h-16 rounded-lg overflow-hidden bg-neutral-900 shrink-0">
                  <ResilientImage
                    src={ad.mediaUrl}
                    alt={ad.title}
                    fallbackTitle={ad.companyName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-[11px] text-neutral-500 truncate">
                    {ad.companyName} · Sponsored
                  </div>
                  <div className="font-semibold text-xs text-[#0D0E12] group-hover:text-[#FF5A1F] truncate">
                    {ad.title}
                  </div>
                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF5A1F]">
                    Visit Site <ExternalLink className="w-3 h-3" />
                  </div>
                </div>
              </a>
            ))}
          </div>
        ) : (
          <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-semibold text-sm text-[#0D0E12]">
                Small Banner slots are open for immediate booking
              </div>
              <p className="text-xs text-neutral-600">
                Rectangular banners appear directly across the ADWAFA homepage starting at{' '}
                <strong className="font-mono-num">{formatInrSmart(pricing.small_banner.monthlyPrice)}/month</strong> or{' '}
                <strong className="font-mono-num">{formatInrSmart(pricing.small_banner.cpcPrice)} per verified click</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/advertise')}
              className="px-4 py-2.5 rounded-lg bg-[#0D0E12] hover:bg-[#232630] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Book Small Banner
            </button>
          </div>
        )}
      </section>

      {/* 3B. NATIVE SPONSORED ADS (BLENDS NATURALLY BETWEEN SECTIONS) */}
      <NativeAdStrip ads={data.nativeAds || []} />

      {/* 4. BEST WEBSITE AD FORMATS + 3-STEP ADVANCE PAYMENT FLOW */}
      <section className="bg-white border-y border-neutral-200 py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2.5">
              <div className="text-xs font-semibold text-[#FF5A1F]">Website Ad Formats · Starting Best Options</div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0D0E12]" style={{ textWrap: 'balance' }}>
                {content.heroTitle}
              </h2>
              <p className="text-sm sm:text-base text-neutral-600 leading-relaxed">
                {content.heroSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/pay')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0D0E12] hover:bg-[#232630] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span>Pay via UPI / QR</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Clean 3-Step Payment-First Launch Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-neutral-200 border border-neutral-200 rounded-2xl overflow-hidden">
            {[
              { step: '01', title: 'Submit Ad Details', desc: 'Pick your banner, video, or reminder format and upload creative details.' },
              { step: '02', title: 'Pay via UPI / QR', desc: 'Scan the dynamic QR code or pay via GPay, PhonePe, Paytm, or BHIM.' },
              { step: '03', title: 'Verified & Live', desc: 'Owner verifies your UTR and activates your ad with bot-filtered tracking.' },
            ].map((s) => (
              <div key={s.step} className="bg-[#FAFAFA] p-5 flex items-start gap-3.5">
                <span className="font-mono-num text-sm font-bold text-[#FF5A1F] shrink-0">{s.step}.</span>
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-[#0D0E12]">{s.title}</div>
                  <p className="text-xs text-neutral-600 leading-relaxed">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                icon: LayoutTemplate,
                index: '01',
                title: 'Display Banner Ads',
                badge: 'Best Starting Option',
                price: `${formatInrSmart(pricing.main_banner.monthlyPrice)}/mo · Video ${formatPerDay(pricing.main_banner.videoMonthlyPrice ?? 1800)}`,
                desc: 'Six hero slider slots with image or autoplay video banners (video banner at ₹60/day vs ₹30/day standard video ads).',
                path: '/banner-ads',
                featured: true,
              },
              {
                icon: ImageIcon,
                index: '02',
                title: 'Native Ads',
                badge: 'High UX Fit',
                price: `${formatInrSmart(pricing.native_ad.monthlyPrice)}/mo · ${formatInrSmart(pricing.native_ad.cpcPrice)} CPC`,
                desc: 'Appear naturally between sections matching website content design for stronger user engagement.',
                path: '/advertise',
              },
              {
                icon: Bell,
                index: '03',
                title: 'Sticky Ads',
                badge: 'Mobile Visible',
                price: `${formatInrSmart(pricing.sticky_ad.monthlyPrice)}/mo · ${formatInrSmart(pricing.sticky_ad.cpcPrice)} CPC`,
                desc: 'Fixed bottom banner on mobile and desktop screens — stays visible as visitors scroll.',
                path: '/advertise',
              },
              {
                icon: ShieldCheck,
                index: '04',
                title: 'Interstitial Ads',
                badge: 'Page Transition',
                price: `${formatInrSmart(pricing.interstitial_ad.monthlyPrice)}/mo · ${formatInrSmart(pricing.interstitial_ad.cpcPrice)} CPC`,
                desc: 'Full-screen page-transition ads with built-in cooldown capping so visitors stay comfortable.',
                path: '/advertise',
              },
              {
                icon: Film,
                index: '05',
                title: 'Video / Rewarded Ads',
                badge: 'Voluntary Views',
                price: `${formatPerDay(pricing.video_ad.monthlyPrice)} · ${formatInrSmart(pricing.video_ad.monthlyPrice)}/mo · ${formatInrSmart(pricing.video_ad.cpvPrice)} CPV`,
                desc: 'Promotional MP4/WebM video ads with genuine view counting — affordable per-day pricing for tools, launches, and gaming brands.',
                path: '/video-ads',
              },
              {
                icon: Bell,
                index: '06',
                title: 'Sponsored Reminder Ads',
                badge: 'Every 2 Minutes',
                price: `${formatInrSmart(pricing.sponsored_reminder.monthlyPrice)}/mo · ${formatInrSmart(pricing.sponsored_reminder.cpcPrice)} CPC`,
                desc: 'Floating reminder card that automatically reappears every 2 minutes while visitors browse your website.',
                path: '/sponsored-ads',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.index}
                  className={`rounded-2xl p-6 flex flex-col justify-between border transition-all duration-150 hover:-translate-y-0.5 ${
                    item.featured
                      ? 'bg-[#0D0E12] text-white border-[#0D0E12] hover:border-[#FF5A1F]'
                      : 'bg-[#FAFAFA] text-[#0D0E12] border-neutral-200 hover:border-[#0D0E12]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className={`flex items-center justify-between text-xs ${item.featured ? 'text-neutral-400' : 'text-neutral-500'}`}>
                      <span className="font-mono-num">{item.index}. · {item.badge}</span>
                      <Icon className="w-4 h-4 text-[#FF5A1F]" />
                    </div>
                    <h3 className={`font-display text-xl font-bold ${item.featured ? 'text-white' : 'text-[#0D0E12]'}`}>{item.title}</h3>
                    <div className="font-mono-num text-xs font-semibold text-[#FF5A1F]">{item.price}</div>
                    <p className={`text-xs leading-relaxed ${item.featured ? 'text-neutral-300' : 'text-neutral-600'}`}>{item.desc}</p>
                  </div>
                  <div className={`mt-6 pt-4 border-t flex items-center justify-between ${item.featured ? 'border-neutral-800' : 'border-neutral-200/80'}`}>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.path)}
                      className={`text-xs font-semibold hover:text-[#FF5A1F] cursor-pointer transition-colors ${item.featured ? 'text-white' : 'text-[#0D0E12]'}`}
                    >
                      Explore format →
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/pay')}
                      className="text-[11px] font-semibold text-[#FF5A1F] hover:underline cursor-pointer"
                    >
                      Pay via UPI
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. VIDEO ADS SHOWCASE (CPV TRACKING + OWNER FALLBACK) */}
      {(videoAds.length > 0 || ownerVideoAds.length > 0) && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <div className="text-xs font-semibold text-[#FF5A1F]">
                {videoAds.length > 0 ? 'Active Promotional Video Ads' : 'Featured Video Showcase'}
              </div>
              <h2 className="font-display text-2xl font-bold text-[#0D0E12] mt-1">Watch Featured Campaigns</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/video-ads')}
              className="text-xs font-semibold text-[#0D0E12] hover:text-[#FF5A1F] cursor-pointer"
            >
              All Video Ads →
            </button>
          </div>
          {videoAds.length === 1 ? (
            (() => {
              const ad = videoAds[0];
              const timing = getAdTimingInfo(ad.endDate);
              return (
                <article className="bg-[#0D0E12] text-white border border-neutral-800 rounded-2xl overflow-hidden shadow-xl">
                  <div className="w-full aspect-video max-h-[72vh] bg-black relative">
                    {ad.mediaType === 'video' ? (
                      <VideoAdPlayer
                        src={ad.mediaUrl}
                        poster={ad.thumbnailUrl}
                        autoPlay
                        loop
                        controls
                        title={ad.title}
                        onFirstPlay={() => trackAdEvent(ad.id, 'video_view')}
                        className="w-full h-full object-contain bg-black"
                      />
                    ) : (
                      <ResilientImage src={ad.mediaUrl} alt={ad.title} fallbackTitle={ad.companyName} className="w-full h-full object-cover" />
                    )}
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded bg-black/75 text-amber-300 text-xs font-mono-num">
                      {timing.shortLabel}
                    </span>
                  </div>
                  <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs text-[#FF5A1F] font-semibold">{ad.companyName} · Fullscreen Featured Video · {timing.label}</div>
                      <h3 className="font-display text-xl font-bold text-white">{ad.title}</h3>
                      {ad.description && <p className="text-xs text-neutral-300 max-w-2xl">{ad.description}</p>}
                    </div>
                    <a
                      href={toSafeHttpUrl(ad.targetWebsiteUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackAdEvent(ad.id, 'click')}
                      className="px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold shrink-0 whitespace-nowrap"
                    >
                      {ad.ctaLabel || 'Visit Website'}
                    </a>
                  </div>
                </article>
              );
            })()
          ) : videoAds.length === 0 && ownerVideoAds.length === 1 ? (
            (() => {
              const ov = ownerVideoAds[0];
              const isExt = /^https?:\/\//i.test(ov.targetWebsiteUrl || '');
              return (
                <article className="bg-[#0D0E12] text-white border border-neutral-800 rounded-2xl overflow-hidden shadow-xl">
                  <div className="w-full aspect-video max-h-[72vh] bg-black relative">
                    {ov.mediaType === 'video' ? (
                      <VideoAdPlayer
                        src={ov.mediaUrl}
                        autoPlay
                        loop
                        controls
                        title={ov.title}
                        className="w-full h-full object-contain bg-black"
                      />
                    ) : (
                      <ResilientImage src={ov.mediaUrl} alt={ov.title} fallbackTitle={content.brandName} className="w-full h-full object-cover" />
                    )}
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded bg-emerald-600/90 text-white text-[11px] font-semibold uppercase">
                      Open to Book · {formatPerDay(pricing.video_ad.monthlyPrice)}
                    </span>
                  </div>
                  <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs text-[#FF5A1F] font-semibold">{content.brandName} · Fullscreen Featured Video</div>
                      <h3 className="font-display text-xl font-bold text-white">{ov.title}</h3>
                      {ov.description && <p className="text-xs text-neutral-300 max-w-2xl">{ov.description}</p>}
                    </div>
                    {isExt ? (
                      <a
                        href={toSafeHttpUrl(ov.targetWebsiteUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold shrink-0 whitespace-nowrap"
                      >
                        {ov.ctaLabel || 'Visit Website'}
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNavigate(ov.targetWebsiteUrl || '/contact')}
                        className="px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold shrink-0 whitespace-nowrap cursor-pointer"
                      >
                        {ov.ctaLabel || 'Explore'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })()
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {videoAds.length > 0
                ? videoAds.slice(0, 3).map((ad) => {
                    const timing = getAdTimingInfo(ad.endDate);
                    return (
                      <article key={ad.id} className="bg-white border border-neutral-200 rounded-xl overflow-hidden flex flex-col justify-between">
                        <div className="aspect-video bg-black relative">
                          {ad.mediaType === 'video' ? (
                            <VideoAdPlayer
                              src={ad.mediaUrl}
                              poster={ad.thumbnailUrl}
                              autoPlay
                              loop
                              controls
                              title={ad.title}
                              onFirstPlay={() => trackAdEvent(ad.id, 'video_view')}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="relative w-full h-full">
                              <ResilientImage src={ad.mediaUrl} alt={ad.title} fallbackTitle={ad.companyName} className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() => trackAdEvent(ad.id, 'video_view')}
                                className="absolute inset-0 flex items-center justify-center bg-black/35 text-white cursor-pointer"
                                aria-label={`Play ${ad.title}`}
                              >
                                <Play className="w-10 h-10" />
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="p-4 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[11px] text-neutral-500">{ad.companyName} · {timing.shortLabel}</div>
                            <h3 className="font-semibold text-sm text-[#0D0E12] truncate">{ad.title}</h3>
                          </div>
                          <a
                            href={toSafeHttpUrl(ad.targetWebsiteUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => trackAdEvent(ad.id, 'click')}
                            className="px-3 py-1.5 rounded-lg bg-[#FF5A1F] text-white text-xs font-semibold shrink-0 whitespace-nowrap"
                          >
                            Visit
                          </a>
                        </div>
                      </article>
                    );
                  })
                : ownerVideoAds.slice(0, 3).map((ov) => {
                    const isExt = /^https?:\/\//i.test(ov.targetWebsiteUrl || '');
                    return (
                      <article key={ov.id} className="bg-white border border-neutral-200 rounded-xl overflow-hidden flex flex-col justify-between">
                        <div className="aspect-video bg-black relative">
                          {ov.mediaType === 'video' ? (
                            <VideoAdPlayer src={ov.mediaUrl} autoPlay loop controls title={ov.title} className="w-full h-full object-cover" />
                          ) : (
                            <ResilientImage src={ov.mediaUrl} alt={ov.title} fallbackTitle={content.brandName} className="w-full h-full object-cover" />
                          )}
                        </div>
                        <div className="p-4 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[11px] text-[#FF5A1F] font-semibold">Featured · {content.brandName}</div>
                            <h3 className="font-semibold text-sm text-[#0D0E12] truncate">{ov.title}</h3>
                          </div>
                          {isExt ? (
                            <a
                              href={toSafeHttpUrl(ov.targetWebsiteUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-lg bg-[#FF5A1F] text-white text-xs font-semibold shrink-0 whitespace-nowrap"
                            >
                              {ov.ctaLabel || 'Visit'}
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onNavigate(ov.targetWebsiteUrl || '/contact')}
                              className="px-3 py-1.5 rounded-lg bg-[#FF5A1F] text-white text-xs font-semibold shrink-0 whitespace-nowrap cursor-pointer"
                            >
                              {ov.ctaLabel || 'Explore'}
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
            </div>
          )}
        </section>
      )}

      {/* 6. AI VIDEO CREATION & YOUTUBE / INSTAGRAM ADVERTISING */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          <article className="group bg-white border border-neutral-200 hover:border-[#0D0E12] rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-150">
            <div className="aspect-[16/9] bg-neutral-900 overflow-hidden relative">
              <ResilientImage
                src="/src/assets/images/adwafa_ai_video_studio_1797869897374.jpg"
                alt="ADWAFA AI video production studio"
                fallbackTitle="AI Video Creation Studio"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent pointer-events-none" />
            </div>
            <div className="p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#FF5A1F]">
                <Sparkles className="w-4 h-4" />
                <span>Starting {formatInrSmart(pricing.ai_video_creation.startingPrice)}</span>
              </div>
              <h3 className="font-display text-2xl font-bold text-[#0D0E12]">{content.aiVideoHeading}</h3>
              <p className="text-sm text-neutral-600 leading-relaxed">{content.aiVideoBody}</p>
              <button
                type="button"
                onClick={() => onNavigate('/ai-video-creation')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0D0E12] hover:bg-[#232630] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                <span>Order AI Video Creative</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>

          <article className="group bg-white border border-neutral-200 hover:border-[#0D0E12] rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-150">
            <div className="aspect-[16/9] bg-neutral-900 overflow-hidden relative">
              <ResilientImage
                src="/src/assets/images/adwafa_social_video_ads_1797869897391.jpg"
                alt="YouTube and Instagram advertising setup"
                fallbackTitle="YouTube & Instagram Ads"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent pointer-events-none" />
            </div>
            <div className="p-6 sm:p-8 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#FF5A1F]">
                <Youtube className="w-4 h-4" />
                <span>Starting {formatInrSmart(pricing.social_media_ads.startingPrice)}</span>
              </div>
              <h3 className="font-display text-2xl font-bold text-[#0D0E12]">{content.socialAdsHeading}</h3>
              <p className="text-sm text-neutral-600 leading-relaxed">{content.socialAdsBody}</p>
              <button
                type="button"
                onClick={() => onNavigate('/social-ads')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                <span>Launch Social Ad Campaign</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>
        </div>
      </section>

      {/* 7. TRUST & ANTI-BOT PROTECTION CALLOUT */}
      <section className="relative bg-[#0D0E12] text-white py-16 sm:py-20 border-t border-neutral-800 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-1/4 w-[520px] h-[220px] rounded-full bg-[#FF5A1F]/12 blur-[90px]"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#FF5A1F]">
              <ShieldCheck className="w-4 h-4" />
              <span>Server-Side Fraud Protection &amp; Auto Budget Control</span>
            </div>
            <h2 className="font-display text-3xl sm:text-[34px] font-bold tracking-tight leading-tight" style={{ textWrap: 'balance' }}>
              Every click and view is checked before your budget is charged.
            </h2>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Built-in User-Agent bot filtering, IP+campaign cooldown deduplication, and automatic budget exhaustion stop invalid clicks from draining your campaign wallet.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="px-6 py-3 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold cursor-pointer whitespace-nowrap transition-colors"
            >
              Create Advertiser Account
            </button>
            {hasWa && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold whitespace-nowrap transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Apply on WhatsApp</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="px-5 py-3 rounded-lg border border-neutral-700 hover:border-neutral-500 text-white text-sm font-semibold cursor-pointer whitespace-nowrap transition-colors"
            >
              Contact Sales
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
