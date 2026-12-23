import { useState } from 'react';
import {
  ArrowRight,
  Bell,
  Check,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Play,
  ShieldCheck,
} from 'lucide-react';
import type { PublicSiteData } from '../types/adwafa';
import { SlidingBannerCarousel } from '../components/SlidingBannerCarousel';
import { ResilientImage } from '../components/ResilientImage';
import { VideoAdPlayer } from '../components/VideoAdPlayer';
import { formatInrSmart, formatPerDay, getAdTimingInfo, toSafeHttpUrl, trackAdEvent } from '../lib/formatters';
import {
  buildInquiryWhatsAppMessage,
  buildServiceBriefWhatsAppMessage,
  buildWhatsAppUrl,
  sanitizeWhatsAppNumber,
} from '../lib/whatsapp';

interface CommonPageProps {
  data: PublicSiteData;
  onNavigate: (path: string) => void;
}

export function AboutPage({ data, onNavigate }: CommonPageProps) {
  const { content } = data;
  return (
    <main className="bg-[#FAFAFA] text-[#0D0E12]">
      <section className="bg-[#0D0E12] text-white py-16 border-b border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 max-w-3xl space-y-4">
          <div className="text-xs font-semibold text-[#FF5A1F]">About {content.brandName}</div>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight" style={{ textWrap: 'balance' }}>
            {content.aboutHeading}
          </h1>
          <p className="text-neutral-300 text-base leading-relaxed">{content.aboutBody}</p>
        </div>
      </section>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 space-y-6 flex flex-col justify-center">
          <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-2">
            <h2 className="font-display text-xl font-bold">Our Mission</h2>
            <p className="text-sm text-neutral-600 leading-relaxed">{content.missionText}</p>
          </div>
          <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-2">
            <h2 className="font-display text-xl font-bold">Our Vision</h2>
            <p className="text-sm text-neutral-600 leading-relaxed">{content.visionText}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/advertise')}
              className="px-5 py-2.5 rounded-lg bg-[#FF5A1F] text-white text-sm font-semibold cursor-pointer"
            >
              Start Advertising
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="px-5 py-2.5 rounded-lg border border-neutral-300 text-sm font-semibold cursor-pointer"
            >
              Contact Team
            </button>
          </div>
        </div>
        <div className="lg:col-span-6">
          <div className="h-full min-h-[320px] rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-900">
            <ResilientImage
              src="/src/assets/images/about_agency_team_1796916788245.jpg"
              alt="ADWAFA platform team"
              fallbackTitle="ADWAFA Team"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>
    </main>
  );
}

export function AdvertisePage({ data, onNavigate }: CommonPageProps) {
  const { pricing, mainBannerSlots } = data;
  return (
    <main className="bg-[#FAFAFA] text-[#0D0E12]">
      <section className="bg-[#0D0E12] text-white py-16 border-b border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="text-xs font-semibold text-[#FF5A1F]">Advertise With Us</div>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight max-w-3xl" style={{ textWrap: 'balance' }}>
            Four High-Visibility Formats Ready For Your Next Campaign.
          </h1>
          <p className="text-neutral-300 max-w-2xl text-sm sm:text-base leading-relaxed">
            Register an advertiser account, upload your banner or video creative, choose Monthly / CPC / CPV billing in INR, pay via Razorpay (or manual UPI/Bank ref), and track genuine bot-filtered results live.
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="px-6 py-3 rounded-lg bg-[#FF5A1F] text-white text-sm font-semibold cursor-pointer"
            >
              Register &amp; Launch Campaign
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/pricing')}
              className="px-6 py-3 rounded-lg border border-neutral-700 text-white text-sm font-semibold cursor-pointer"
            >
              Compare Pricing (INR)
            </button>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
        <div>
          <h2 className="font-display text-2xl font-bold">Live 6-Slot Main Banner Availability</h2>
          <p className="text-xs text-neutral-600 mt-1">Each slot slides independently on the ADWAFA homepage.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {mainBannerSlots.map((slot) => (
            <div key={slot.slotNumber} className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono-num font-bold text-[#0D0E12]">Main Slide Slot #0{slot.slotNumber}</span>
                <span className={slot.campaign ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                  {slot.campaign ? 'Booked' : 'Available'}
                </span>
              </div>
              <div className="text-sm font-semibold">
                {slot.campaign ? slot.campaign.companyName : 'Open for booking'}
              </div>
              <div className="font-mono-num text-xs text-neutral-600">
                {formatInrSmart(pricing.main_banner.monthlyPrice)}/mo or {formatInrSmart(pricing.main_banner.cpcPrice)} CPC
              </div>
              <button
                type="button"
                onClick={() => onNavigate(slot.campaign ? '/banner-ads' : '/register')}
                className="w-full py-2 rounded-lg bg-[#0D0E12] text-white text-xs font-semibold cursor-pointer"
              >
                {slot.campaign ? 'View Active Slide' : `Reserve Slot #0${slot.slotNumber}`}
              </button>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

export function BannerAdsPage({ data, onNavigate }: CommonPageProps) {
  const { mainBannerSlots, pricing } = data;
  return (
    <main className="bg-[#FAFAFA] text-[#0D0E12]">
      <SlidingBannerCarousel slots={mainBannerSlots} onNavigate={onNavigate} />
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#FF5A1F]">Format 01 · Main Banner Ads</div>
            <h2 className="font-display text-3xl font-bold mt-1">All Six Independent Slide Slots</h2>
            <p className="text-sm text-neutral-600 mt-1">
              Image: {formatInrSmart(pricing.main_banner.monthlyPrice)}/mo or {formatInrSmart(pricing.main_banner.cpcPrice)} CPC ·{' '}
              <span className="font-semibold text-[#FF5A1F]">
                Video Banner: {formatPerDay(pricing.main_banner.videoMonthlyPrice ?? 1800)} ({formatInrSmart(pricing.main_banner.videoMonthlyPrice ?? 1800)}/mo)
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className="px-5 py-2.5 rounded-lg bg-[#FF5A1F] text-white text-sm font-semibold cursor-pointer"
          >
            Book a Banner Slot
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {mainBannerSlots.map((slot) => {
            const c = slot.campaign;
            const mediaSrc = c ? c.mediaUrl : slot.fallbackImageUrl;
            const isVideo = c
              ? c.mediaType === 'video' || /\.(mp4|m4v|webm|mov|ogv|mkv)(\?|$)/i.test(mediaSrc || '')
              : slot.fallbackMediaType === 'video' || /\.(mp4|m4v|webm|mov|ogv|mkv)(\?|$)/i.test(mediaSrc || '');
            const fallbackLink = (slot.fallbackCtaPath || '').trim();
            const isExternalFallback = /^https?:\/\//i.test(fallbackLink);
            return (
              <article key={slot.slotNumber} className="bg-white border border-neutral-200 rounded-xl overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="aspect-[16/9] bg-neutral-900 relative">
                    {isVideo ? (
                      <video
                        src={mediaSrc}
                        muted
                        loop
                        autoPlay
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ResilientImage
                        src={mediaSrc}
                        alt={c ? c.title : slot.fallbackHeading}
                        fallbackTitle={`Slot #0${slot.slotNumber}`}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/80 text-white text-[11px] font-mono-num">
                      Slot #0{slot.slotNumber} · {c ? 'Sponsored' : 'Available to Book'}
                    </div>
                  </div>
                  <div className="p-5 space-y-1.5">
                    <div className="text-xs text-neutral-500">
                      {c ? `${c.companyName} · ${getAdTimingInfo(c.endDate).label}` : isExternalFallback ? `${slot.fallbackTag || 'Owner Ad'} · Open to Book` : 'Available now'}
                    </div>
                    <h3 className="font-display font-bold text-lg">{c ? c.title : slot.fallbackHeading}</h3>
                    <p className="text-xs text-neutral-600 line-clamp-2">{c ? c.description : slot.fallbackDescription}</p>
                  </div>
                </div>
                <div className="px-5 py-3 border-t border-neutral-100 flex items-center justify-between text-xs">
                  <span className="font-mono-num text-neutral-600">
                    {c ? `${c.clicks} clicks · ${getAdTimingInfo(c.endDate).shortLabel}` : `${formatInrSmart(pricing.main_banner.cpcPrice)} CPC · Open`}
                  </span>
                  {c ? (
                    <a
                      href={toSafeHttpUrl(c.targetWebsiteUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackAdEvent(c.id, 'click')}
                      className="inline-flex items-center gap-1 font-semibold text-[#FF5A1F]"
                    >
                      Visit <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : isExternalFallback ? (
                    <a
                      href={toSafeHttpUrl(fallbackLink)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#FF5A1F]"
                    >
                      {slot.fallbackCtaLabel || 'Visit'} <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate('/register')}
                      className="font-semibold text-[#FF5A1F] cursor-pointer"
                    >
                      Reserve →
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}

export function SmallBannerAdsPage({ data, onNavigate }: CommonPageProps) {
  const { smallBannerAds, pricing } = data;
  return (
    <main className="bg-[#FAFAFA] text-[#0D0E12]">
      <section className="bg-[#0D0E12] text-white py-14 border-b border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-semibold text-[#FF5A1F]">Format 02 · Small Banner Ads</div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold">Rectangular CPC Banners for Steady Traffic</h1>
            <p className="text-sm text-neutral-300">
              {formatInrSmart(pricing.small_banner.monthlyPrice)}/month or {formatInrSmart(pricing.small_banner.cpcPrice)} per verified click. Ideal for affordable continuous brand exposure.
            </p>
          </div>
          <button type="button" onClick={() => onNavigate('/register')} className="px-5 py-2.5 rounded-lg bg-[#FF5A1F] text-white text-sm font-semibold cursor-pointer">
            Create Small Banner Ad
          </button>
        </div>
      </section>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        {smallBannerAds.length === 0 ? (
          <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-10 text-center space-y-3">
            <div className="font-display text-xl font-bold">No Small Banner Ads live yet</div>
            <p className="text-sm text-neutral-600 max-w-md mx-auto">Be the first advertiser to launch a rectangular banner at {formatInrSmart(pricing.small_banner.cpcPrice)} CPC.</p>
            <button type="button" onClick={() => onNavigate('/register')} className="px-5 py-2.5 rounded-lg bg-[#0D0E12] text-white text-xs font-semibold cursor-pointer">
              Launch First Small Banner
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {smallBannerAds.map((ad) => (
              <a
                key={ad.id}
                href={toSafeHttpUrl(ad.targetWebsiteUrl)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackAdEvent(ad.id, 'click')}
                className="bg-white border border-neutral-200 hover:border-[#0D0E12] rounded-xl p-4 flex items-center gap-4"
              >
                <div className="w-24 h-20 rounded-lg overflow-hidden bg-neutral-900 shrink-0">
                  <ResilientImage src={ad.mediaUrl} alt={ad.title} fallbackTitle={ad.companyName} className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-[11px] text-neutral-500">{ad.companyName} · Sponsored</div>
                  <div className="font-semibold text-sm truncate">{ad.title}</div>
                  <div className="text-xs font-mono-num text-[#FF5A1F]">
                    {ad.pricingModel === 'monthly' ? 'Monthly Featured' : `${formatInrSmart(ad.unitRate)} CPC`}
                  </div>
                </div>
              </a>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export function SponsoredAdsPage({ data, onNavigate }: CommonPageProps) {
  const { sponsoredReminderAds, pricing } = data;
  return (
    <main className="bg-[#FAFAFA] text-[#0D0E12]">
      <section className="bg-[#0D0E12] text-white py-14 border-b border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-semibold text-[#FF5A1F]">Format 03 · Sponsored Reminder Ads</div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold">Floating Recommendations With Frequency Control</h1>
            <p className="text-sm text-neutral-300">
              Floating reminder ads automatically reappear every 2 minutes while visitors browse, billed at {formatInrSmart(pricing.sponsored_reminder.monthlyPrice)}/month or {formatInrSmart(pricing.sponsored_reminder.cpcPrice)} CPC.
            </p>
          </div>
          <button type="button" onClick={() => onNavigate('/register')} className="px-5 py-2.5 rounded-lg bg-[#FF5A1F] text-white text-sm font-semibold cursor-pointer">
            Book Sponsored Reminder
          </button>
        </div>
      </section>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 bg-white border border-neutral-200 rounded-xl p-6 space-y-4">
          <Bell className="w-6 h-6 text-[#FF5A1F]" />
          <h2 className="font-display text-xl font-bold">Built-in Frequency Controls</h2>
          <ul className="space-y-2.5 text-sm text-neutral-700">
            <li className="flex items-start gap-2"><Check className="w-4 h-4 text-[#FF5A1F] mt-0.5 shrink-0" /><span>Minimum 10-second dwell delay before appearance.</span></li>
            <li className="flex items-start gap-2"><Check className="w-4 h-4 text-[#FF5A1F] mt-0.5 shrink-0" /><span>Configurable views-per-session cap (1 to 10).</span></li>
            <li className="flex items-start gap-2"><Check className="w-4 h-4 text-[#FF5A1F] mt-0.5 shrink-0" /><span>Custom cooldown timer in minutes between reminders.</span></li>
            <li className="flex items-start gap-2"><Check className="w-4 h-4 text-[#FF5A1F] mt-0.5 shrink-0" /><span>One-click user dismiss &amp; verified bot-filtered click tracking.</span></li>
          </ul>
        </div>
        <div className="lg:col-span-7 space-y-4">
          <h3 className="font-display text-xl font-bold">Active Sponsored Reminders ({sponsoredReminderAds.length})</h3>
          {sponsoredReminderAds.length === 0 ? (
            <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-8 text-sm text-neutral-600">
              No active Sponsored Reminder ads currently scheduled. Register as an advertiser to book this format.
            </div>
          ) : (
            sponsoredReminderAds.map((ad) => (
              <div key={ad.id} className="bg-white border border-neutral-200 rounded-xl p-4 flex items-center gap-4">
                <div className="w-16 h-16 rounded-lg overflow-hidden bg-neutral-900 shrink-0">
                  <ResilientImage src={ad.mediaUrl} alt={ad.title} fallbackTitle={ad.companyName} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-neutral-500">{ad.companyName} · Cap {ad.frequencyCapPerSession}/session</div>
                  <div className="font-semibold text-sm truncate">{ad.title}</div>
                  <div className="text-xs text-neutral-600 line-clamp-1">{ad.description}</div>
                </div>
                <a href={toSafeHttpUrl(ad.targetWebsiteUrl)} target="_blank" rel="noopener noreferrer" onClick={() => trackAdEvent(ad.id, 'click')} className="px-3 py-1.5 rounded-lg bg-[#FF5A1F] text-white text-xs font-semibold shrink-0">
                  Visit
                </a>
              </div>
            ))
          )}
        </div>
      </section>
    </main>
  );
}

export function VideoAdsPage({ data, onNavigate }: CommonPageProps) {
  const { videoAds, ownerVideoAds = [], pricing, content } = data;
  const perDayText = formatPerDay(pricing.video_ad.monthlyPrice);
  const earliestPaid = [...videoAds].sort((a, b) => a.endDate.localeCompare(b.endDate))[0];
  const earliestTiming = earliestPaid ? getAdTimingInfo(earliestPaid.endDate) : null;
  return (
    <main className="bg-[#FAFAFA] text-[#0D0E12]">
      <section className="bg-[#0D0E12] text-white py-14 border-b border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="text-xs font-semibold text-[#FF5A1F]">Format 04 · Promotional Video Ads</div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold">Video Ads With Genuine View (CPV) &amp; Click Tracking</h1>
            <p className="text-sm text-neutral-300">
              Upload MP4, WebM, or MOV video creatives directly. Pay{' '}
              <span className="font-mono-num font-bold text-white">{perDayText}</span>{' '}
              ({formatInrSmart(pricing.video_ad.monthlyPrice)}/month) or{' '}
              <span className="font-mono-num font-bold text-white">{formatInrSmart(pricing.video_ad.cpvPrice)}</span> per verified view.
            </p>
            <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs font-mono-num">
              {videoAds.length > 0 && earliestTiming?.isBooked ? (
                <span className="text-amber-300">
                  {videoAds.length} Video Ad{videoAds.length > 1 ? 's' : ''} active · Next available after {earliestTiming.formattedEnd} ({earliestTiming.daysLeft}d left)
                </span>
              ) : (
                <span className="text-emerald-300">Slot available now — Launch your video ad immediately</span>
              )}
            </div>
          </div>
          <button type="button" onClick={() => onNavigate('/register')} className="px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold cursor-pointer">
            Upload Video Ad
          </button>
        </div>
      </section>
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
        {videoAds.length === 1 ? (
          (() => {
            const ad = videoAds[0];
            const timing = getAdTimingInfo(ad.endDate);
            return (
              <article className="bg-[#0D0E12] text-white border border-neutral-800 rounded-2xl overflow-hidden shadow-xl">
                <div className="w-full aspect-video max-h-[76vh] bg-black relative">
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
                <div className="p-6 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[#FF5A1F]">
                      {ad.companyName} · {ad.videoViews} views · {ad.clicks} clicks
                    </div>
                    <h3 className="font-display text-2xl font-bold text-white">{ad.title}</h3>
                    <div className="text-xs font-mono-num text-amber-300">{timing.label}</div>
                  </div>
                  <a
                    href={toSafeHttpUrl(ad.targetWebsiteUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackAdEvent(ad.id, 'click')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold"
                  >
                    Visit Advertiser Website <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </article>
            );
          })()
        ) : videoAds.length > 1 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {videoAds.map((ad) => {
              const timing = getAdTimingInfo(ad.endDate);
              return (
                <article key={ad.id} className="bg-white border border-neutral-200 rounded-xl overflow-hidden flex flex-col justify-between">
                  <div>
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
                        <ResilientImage src={ad.mediaUrl} alt={ad.title} fallbackTitle={ad.companyName} className="w-full h-full object-cover" />
                      )}
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/75 text-amber-300 text-[11px] font-mono-num">
                        {timing.shortLabel}
                      </span>
                    </div>
                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs text-neutral-500">
                        <span>{ad.companyName}</span>
                        <span className="font-mono-num">{ad.videoViews} views · {ad.clicks} clicks</span>
                      </div>
                      <h3 className="font-semibold text-sm">{ad.title}</h3>
                      <div className="text-[11px] font-mono-num text-amber-800">{timing.label}</div>
                    </div>
                  </div>
                  <div className="px-4 py-3 border-t border-neutral-100">
                    <a href={toSafeHttpUrl(ad.targetWebsiteUrl)} target="_blank" rel="noopener noreferrer" onClick={() => trackAdEvent(ad.id, 'click')} className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF5A1F]">
                      Visit Advertiser Website <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        ) : ownerVideoAds.length === 1 ? (
          (() => {
            const ov = ownerVideoAds[0];
            const isExt = /^https?:\/\//i.test(ov.targetWebsiteUrl || '');
            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
                  <span>Showing {content.brandName} featured video — this slot is open anytime for your video ad.</span>
                  <button type="button" onClick={() => onNavigate('/register')} className="font-semibold text-[#FF5A1F] cursor-pointer">
                    Book from {perDayText} →
                  </button>
                </div>
                <article className="bg-[#0D0E12] text-white border border-neutral-800 rounded-2xl overflow-hidden shadow-xl">
                  <div className="w-full aspect-video max-h-[76vh] bg-black relative">
                    {ov.mediaType === 'video' ? (
                      <VideoAdPlayer src={ov.mediaUrl} autoPlay loop controls title={ov.title} className="w-full h-full object-contain bg-black" />
                    ) : (
                      <ResilientImage src={ov.mediaUrl} alt={ov.title} fallbackTitle={content.brandName} className="w-full h-full object-cover" />
                    )}
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded bg-emerald-600/90 text-white text-[11px] font-semibold uppercase">
                      Open to Book
                    </span>
                  </div>
                  <div className="p-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-[#FF5A1F]">{content.brandName} · Available Anytime</div>
                      <h3 className="font-display text-2xl font-bold text-white">{ov.title}</h3>
                      {ov.description && <p className="text-xs text-neutral-300 max-w-2xl">{ov.description}</p>}
                    </div>
                    {isExt ? (
                      <a href={toSafeHttpUrl(ov.targetWebsiteUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold">
                        {ov.ctaLabel || 'Visit Website'} <ExternalLink className="w-4 h-4" />
                      </a>
                    ) : (
                      <button type="button" onClick={() => onNavigate(ov.targetWebsiteUrl || '/contact')} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold cursor-pointer">
                        {ov.ctaLabel || 'Learn More'} <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </article>
              </div>
            );
          })()
        ) : ownerVideoAds.length > 1 ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
              <span>No paid advertiser video is currently running — showing featured {content.brandName} videos.</span>
              <button type="button" onClick={() => onNavigate('/register')} className="font-semibold text-[#FF5A1F] cursor-pointer">
                Book from {perDayText} →
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {ownerVideoAds.map((ov) => {
                const isExt = /^https?:\/\//i.test(ov.targetWebsiteUrl || '');
                return (
                  <article key={ov.id} className="bg-white border border-neutral-200 rounded-xl overflow-hidden flex flex-col justify-between">
                    <div>
                      <div className="aspect-video bg-black relative">
                        {ov.mediaType === 'video' ? (
                          <VideoAdPlayer src={ov.mediaUrl} autoPlay loop controls title={ov.title} className="w-full h-full object-cover" />
                        ) : (
                          <ResilientImage src={ov.mediaUrl} alt={ov.title} fallbackTitle={content.brandName} className="w-full h-full object-cover" />
                        )}
                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-emerald-600/90 text-white text-[10px] font-semibold uppercase">
                          Open to Book
                        </span>
                      </div>
                      <div className="p-4 space-y-1.5">
                        <div className="text-xs font-semibold text-[#FF5A1F]">{content.brandName} · Available Anytime</div>
                        <h3 className="font-semibold text-sm">{ov.title}</h3>
                        {ov.description && <p className="text-xs text-neutral-600 line-clamp-2">{ov.description}</p>}
                      </div>
                    </div>
                    <div className="px-4 py-3 border-t border-neutral-100">
                      {isExt ? (
                        <a href={toSafeHttpUrl(ov.targetWebsiteUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF5A1F]">
                          {ov.ctaLabel || 'Visit Website'} <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <button type="button" onClick={() => onNavigate(ov.targetWebsiteUrl || '/contact')} className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF5A1F] cursor-pointer">
                          {ov.ctaLabel || 'Learn More'} <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        ) : (
          <div className="bg-white border border-dashed border-neutral-300 rounded-xl p-10 text-center space-y-3">
            <Play className="w-8 h-8 text-[#FF5A1F] mx-auto" />
            <div className="font-display text-xl font-bold">No Video Ads live yet</div>
            <p className="text-sm text-neutral-600">
              Launch your first promotional MP4/WebM/MOV video campaign starting at{' '}
              <span className="font-mono-num font-semibold">{perDayText}</span> ({formatInrSmart(pricing.video_ad.monthlyPrice)}/month) or {formatInrSmart(pricing.video_ad.cpvPrice)} CPV.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}

function ServiceBriefPage({
  serviceType,
  heading,
  subtitle,
  startingPrice,
  imageUrl,
  packages,
  whatsappNumber,
  brandName,
}: {
  serviceType: 'ai_video_creation' | 'youtube_instagram_ads';
  heading: string;
  subtitle: string;
  startingPrice: number;
  imageUrl: string;
  packages: Array<{ name: string; price: string; detail: string }>;
  whatsappNumber: string;
  brandName: string;
}) {
  const serviceLabel =
    serviceType === 'ai_video_creation' ? 'AI Video Creation' : 'YouTube & Instagram Ads';
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    companyName: '',
    platformFocus: serviceType === 'youtube_instagram_ads' ? 'YouTube + Instagram Reels' : 'Reels / Shorts / Website',
    budgetInr: String(startingPrice),
    packageSelected: packages[0].name,
    brief: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string; waUrl?: string } | null>(null);

  const hasWa = Boolean(sanitizeWhatsAppNumber(whatsappNumber));
  const liveWaUrl = buildWhatsAppUrl(
    whatsappNumber,
    buildServiceBriefWhatsAppMessage({
      brandName,
      serviceLabel,
      packageSelected: form.packageSelected,
      fullName: form.fullName,
      email: form.email,
      phone: form.phone,
      companyName: form.companyName,
      platformFocus: form.platformFocus,
      budgetInr: form.budgetInr || startingPrice,
      brief: form.brief,
    })
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    const snapshotWaUrl = liveWaUrl;
    try {
      const resp = await fetch('/api/public/service-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, serviceType, budgetInr: Number(form.budgetInr || startingPrice) }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setNotice({ type: 'err', text: json.error || 'Submission failed.' });
      } else {
        setNotice({
          type: 'ok',
          text: json.message || 'Brief submitted!',
          waUrl: hasWa ? snapshotWaUrl : undefined,
        });
        setForm({ ...form, fullName: '', email: '', phone: '', companyName: '', brief: '' });
      }
    } catch {
      setNotice({ type: 'err', text: 'Network error. Please retry.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="bg-[#FAFAFA] text-[#0D0E12]">
      <section className="bg-[#0D0E12] text-white py-14 border-b border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <div className="text-xs font-semibold text-[#FF5A1F]">
              Starting {formatInrSmart(startingPrice)}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight">{heading}</h1>
            <p className="text-sm text-neutral-300 leading-relaxed">{subtitle}</p>
          </div>
          <div className="lg:col-span-6 aspect-[16/9] rounded-xl overflow-hidden border border-neutral-800">
            <ResilientImage src={imageUrl} alt={heading} fallbackTitle={heading} className="w-full h-full object-cover" />
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-2xl font-bold">Packages</h2>
          {packages.map((pkg) => (
            <button
              key={pkg.name}
              type="button"
              onClick={() => setForm((f) => ({ ...f, packageSelected: pkg.name }))}
              className={`w-full text-left bg-white border rounded-xl p-5 space-y-1 cursor-pointer transition-colors ${
                form.packageSelected === pkg.name ? 'border-[#FF5A1F]' : 'border-neutral-200 hover:border-neutral-400'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">{pkg.name}</span>
                <span className="font-mono-num text-sm font-bold text-[#FF5A1F]">{pkg.price}</span>
              </div>
              <p className="text-xs text-neutral-600">{pkg.detail}</p>
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl p-6 sm:p-8 space-y-4">
          <h2 className="font-display text-xl font-bold">Submit Your Brief</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input required placeholder="Full Name *" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
            <input required type="email" placeholder="Email Address *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
            <input placeholder="Phone / WhatsApp" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
            <input placeholder="Company / Brand" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
            <input placeholder="Target Platform" value={form.platformFocus} onChange={(e) => setForm({ ...form, platformFocus: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
            <input type="number" placeholder="Budget (INR)" value={form.budgetInr} onChange={(e) => setForm({ ...form, budgetInr: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm font-mono-num" />
          </div>
          <textarea required rows={4} placeholder="Describe your product, script idea, goal, and target audience *" value={form.brief} onChange={(e) => setForm({ ...form, brief: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
          {notice && (
            <div className={`p-3.5 rounded-lg text-xs border space-y-2.5 ${notice.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-red-50 border-red-200 text-red-800'}`}>
              <div>{notice.text}</div>
              {notice.waUrl && (
                <a
                  href={notice.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold transition-colors"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Send This Brief on WhatsApp Now</span>
                </a>
              )}
            </div>
          )}
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
            <strong>Advance Payment Policy:</strong> Service work starts only after verified advance payment. After sending your brief, pay directly via UPI / QR.
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={submitting} className="px-6 py-3 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold cursor-pointer transition-colors">
              {submitting ? 'Submitting...' : '1. Send Brief Details'}
            </button>
            <a href="/pay" className="px-5 py-3 rounded-lg border border-neutral-300 bg-white hover:border-[#0D0E12] text-[#0D0E12] text-sm font-semibold transition-colors">
              2. Pay via UPI / QR →
            </a>
            {hasWa && (
              <a
                href={liveWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Apply on WhatsApp</span>
              </a>
            )}
          </div>
        </form>
      </section>
    </main>
  );
}

export function AiVideoPage({ data }: CommonPageProps) {
  return (
    <ServiceBriefPage
      serviceType="ai_video_creation"
      heading={data.content.aiVideoHeading}
      subtitle={data.content.aiVideoBody}
      startingPrice={data.pricing.ai_video_creation.startingPrice}
      imageUrl="/src/assets/images/adwafa_ai_video_studio_1797869897374.jpg"
      whatsappNumber={data.content.whatsappNumber}
      brandName={data.content.brandName}
      packages={[
        { name: 'Starter Reel / Short Ad (15–30s)', price: formatInrSmart(data.pricing.ai_video_creation.startingPrice), detail: 'AI visual generation, voiceover, captions, and music tailored for Reels & Shorts.' },
        { name: 'Growth Commercial Pack (3 Videos)', price: formatInrSmart(data.pricing.ai_video_creation.startingPrice * 2.5), detail: 'Three hook variations for A/B testing across YouTube, Instagram, and ADWAFA Video Ads.' },
        { name: 'Product Launch Explainer (60–90s)', price: formatInrSmart(data.pricing.ai_video_creation.startingPrice * 4), detail: 'Full scripted commercial story with brand graphics and HD master delivery.' },
      ]}
    />
  );
}

export function SocialAdsPage({ data }: CommonPageProps) {
  return (
    <ServiceBriefPage
      serviceType="youtube_instagram_ads"
      heading={data.content.socialAdsHeading}
      subtitle={data.content.socialAdsBody}
      startingPrice={data.pricing.social_media_ads.startingPrice}
      imageUrl="/src/assets/images/adwafa_social_video_ads_1797869897391.jpg"
      whatsappNumber={data.content.whatsappNumber}
      brandName={data.content.brandName}
      packages={[
        { name: 'Instagram Reels Campaign Setup', price: formatInrSmart(data.pricing.social_media_ads.startingPrice), detail: 'Audience targeting, pixel/event check, ad set launch, and weekly performance summary.' },
        { name: 'YouTube In-Stream & Shorts Ads', price: formatInrSmart(data.pricing.social_media_ads.startingPrice * 1.4), detail: 'Skippable & Shorts video placements tuned for views, website clicks, and leads.' },
        { name: 'Full Dual-Channel Growth', price: formatInrSmart(data.pricing.social_media_ads.startingPrice * 2.2), detail: 'Combined YouTube + Instagram retargeting funnel managed end-to-end.' },
      ]}
    />
  );
}

export function PricingPage({ data, onNavigate }: CommonPageProps) {
  const { pricing } = data;
  const [estBudget, setEstBudget] = useState(5000);
  const [estFormat, setEstFormat] = useState<'main_banner' | 'small_banner' | 'sponsored_reminder' | 'video_ad'>('main_banner');

  const unitRate = estFormat === 'video_ad' ? pricing.video_ad.cpvPrice : pricing[estFormat].cpcPrice;
  const estUnit = estFormat === 'video_ad' ? 'Video Views' : 'Verified Clicks';
  const estCount = unitRate > 0 ? Math.floor(estBudget / unitRate) : 0;

  return (
    <main className="bg-[#FAFAFA] text-[#0D0E12]">
      <section className="bg-[#0D0E12] text-white py-14 border-b border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-2">
          <div className="text-xs font-semibold text-[#FF5A1F]">Transparent INR Pricing</div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">Simple Advertising Rates — Live From Admin Portal</h1>
          <p className="text-sm text-neutral-300 max-w-2xl">
            Pay monthly for fixed slot presence, or choose CPC / CPV billing protected by server-side invalid click detection.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            { name: pricing.main_banner.label, line1: `${formatInrSmart(pricing.main_banner.monthlyPrice)} / month`, line2: `Image: ${formatInrSmart(pricing.main_banner.cpcPrice)} CPC · Video: ${formatPerDay(pricing.main_banner.videoMonthlyPrice ?? 1800)} (${formatInrSmart(pricing.main_banner.videoMonthlyPrice ?? 1800)}/mo)`, desc: pricing.main_banner.description, cta: '/banner-ads' },
            { name: pricing.small_banner.label, line1: `${formatInrSmart(pricing.small_banner.monthlyPrice)} / month`, line2: `or ${formatInrSmart(pricing.small_banner.cpcPrice)} / CPC`, desc: pricing.small_banner.description, cta: '/small-banner-ads' },
            { name: pricing.native_ad.label, line1: `${formatInrSmart(pricing.native_ad.monthlyPrice)} / month`, line2: `or ${formatInrSmart(pricing.native_ad.cpcPrice)} / CPC`, desc: pricing.native_ad.description, cta: '/register' },
            { name: pricing.sticky_ad.label, line1: `${formatInrSmart(pricing.sticky_ad.monthlyPrice)} / month`, line2: `or ${formatInrSmart(pricing.sticky_ad.cpcPrice)} / CPC`, desc: pricing.sticky_ad.description, cta: '/register' },
            { name: pricing.interstitial_ad.label, line1: `${formatInrSmart(pricing.interstitial_ad.monthlyPrice)} / month`, line2: `or ${formatInrSmart(pricing.interstitial_ad.cpcPrice)} / CPC`, desc: pricing.interstitial_ad.description, cta: '/register' },
            { name: pricing.sponsored_reminder.label, line1: `${formatInrSmart(pricing.sponsored_reminder.monthlyPrice)} / month`, line2: `or ${formatInrSmart(pricing.sponsored_reminder.cpcPrice)} / CPC`, desc: pricing.sponsored_reminder.description, cta: '/sponsored-ads' },
            { name: pricing.video_ad.label, line1: `${formatPerDay(pricing.video_ad.monthlyPrice)}`, line2: `${formatInrSmart(pricing.video_ad.monthlyPrice)} / month · or ${formatInrSmart(pricing.video_ad.cpvPrice)} / CPV`, desc: pricing.video_ad.description, cta: '/video-ads' },
            { name: pricing.ai_video_creation.label, line1: `Starting ${formatInrSmart(pricing.ai_video_creation.startingPrice)}`, line2: 'Advance payment required', desc: pricing.ai_video_creation.description, cta: '/ai-video-creation' },
            { name: pricing.social_media_ads.label, line1: `Starting ${formatInrSmart(pricing.social_media_ads.startingPrice)}`, line2: 'Advance payment required', desc: pricing.social_media_ads.description, cta: '/social-ads' },
          ].map((p) => (
            <div key={p.name} className="bg-white border border-neutral-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-2">
                <h2 className="font-display text-xl font-bold">{p.name}</h2>
                <div className="font-mono-num text-2xl font-bold text-[#0D0E12]">{p.line1}</div>
                <div className="font-mono-num text-xs font-semibold text-[#FF5A1F]">{p.line2}</div>
                <p className="text-xs text-neutral-600 leading-relaxed pt-1">{p.desc}</p>
              </div>
              <button type="button" onClick={() => onNavigate(p.cta)} className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 rounded-lg bg-[#0D0E12] hover:bg-[#232630] text-white text-xs font-semibold cursor-pointer">
                <span>Get Started</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        {/* Interactive Budget Estimator */}
        <div className="bg-white border border-neutral-200 rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-6 space-y-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF5A1F]">
              <ShieldCheck className="w-4 h-4" />
              <span>INR Click / View Estimator</span>
            </div>
            <h3 className="font-display text-2xl font-bold">Estimate Your Campaign Reach</h3>
            <div className="flex flex-wrap gap-3">
              <select
                value={estFormat}
                onChange={(e) => setEstFormat(e.target.value as typeof estFormat)}
                className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm bg-white"
              >
                <option value="main_banner">Main Banner ({formatInrSmart(pricing.main_banner.cpcPrice)} CPC)</option>
                <option value="small_banner">Small Banner ({formatInrSmart(pricing.small_banner.cpcPrice)} CPC)</option>
                <option value="sponsored_reminder">Sponsored Reminder ({formatInrSmart(pricing.sponsored_reminder.cpcPrice)} CPC)</option>
                <option value="video_ad">Video Ad ({formatInrSmart(pricing.video_ad.cpvPrice)} CPV)</option>
              </select>
              <input
                type="number"
                min={500}
                step={500}
                value={estBudget}
                onChange={(e) => setEstBudget(Math.max(0, Number(e.target.value)))}
                className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm font-mono-num w-40"
              />
            </div>
          </div>
          <div className="lg:col-span-6 bg-[#FAFAFA] border border-neutral-200 rounded-xl p-6 flex items-center justify-between">
            <div>
              <div className="text-xs text-neutral-500">Estimated {estUnit}</div>
              <div className="font-mono-num text-3xl font-bold text-[#0D0E12] mt-1">{estCount.toLocaleString('en-IN')}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => onNavigate('/pay')} className="px-4 py-2.5 rounded-lg border border-neutral-300 bg-white hover:border-[#0D0E12] text-[#0D0E12] text-xs font-semibold cursor-pointer">
                Pay via UPI / QR
              </button>
              <button type="button" onClick={() => onNavigate('/register')} className="px-5 py-2.5 rounded-lg bg-[#FF5A1F] text-white text-xs font-semibold cursor-pointer">
                Launch Campaign
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

export function ContactPage({ data }: CommonPageProps) {
  const { content } = data;
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    topic: 'Main Banner Ads',
    budgetRange: '₹2,999 – ₹10,000',
    message: '',
  });
  const [state, setState] = useState<{ type: 'ok' | 'err'; msg: string; waUrl?: string } | null>(null);
  const [sending, setSending] = useState(false);

  const hasWa = Boolean(sanitizeWhatsAppNumber(content.whatsappNumber));
  const liveWaUrl = buildWhatsAppUrl(
    content.whatsappNumber,
    buildInquiryWhatsAppMessage({
      brandName: content.brandName,
      ...form,
    })
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setState(null);
    const snapshotWaUrl = liveWaUrl;
    try {
      const resp = await fetch('/api/public/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setState({ type: 'err', msg: json.error || 'Could not send message.' });
      } else {
        setState({
          type: 'ok',
          msg: json.message || 'Inquiry submitted!',
          waUrl: hasWa ? snapshotWaUrl : undefined,
        });
        setForm({ ...form, name: '', email: '', phone: '', company: '', message: '' });
      }
    } catch {
      setState({ type: 'err', msg: 'Network error while sending inquiry.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="bg-[#FAFAFA] text-[#0D0E12] py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-5 space-y-5">
          <div className="text-xs font-semibold text-[#FF5A1F]">Contact {content.brandName}</div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">Speak With Our Advertising Desk</h1>
          <p className="text-sm text-neutral-600 leading-relaxed">
            Questions about banner slots, UPI / QR billing, AI video creation, or YouTube &amp; Instagram ads? Every inquiry is stored directly in the owner admin dashboard — or send it directly on WhatsApp.
          </p>
          <div className="space-y-4 pt-4 border-t border-neutral-200 text-sm">
            <div className="flex items-start gap-3">
              <Mail className="w-4 h-4 text-[#FF5A1F] mt-1 shrink-0" />
              <a href={`mailto:${content.contactEmail}`} className="hover:underline">{content.contactEmail}</a>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="w-4 h-4 text-[#FF5A1F] mt-1 shrink-0" />
              <span className="font-mono-num">{content.contactPhone}</span>
            </div>
            {hasWa && (
              <div className="flex items-start gap-3">
                <MessageSquare className="w-4 h-4 text-[#16A34A] mt-1 shrink-0" />
                <a href={liveWaUrl} target="_blank" rel="noopener noreferrer" className="text-[#16A34A] font-semibold hover:underline">
                  WhatsApp Direct ({content.contactPhone})
                </a>
              </div>
            )}
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-[#FF5A1F] mt-1 shrink-0" />
              <span>{content.businessAddress}</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl p-6 sm:p-8 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input required placeholder="Full Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
            <input required type="email" placeholder="Email Address *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
            <input placeholder="Phone / WhatsApp" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
            <input placeholder="Company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
            <select value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm bg-white">
              <option>Main Banner Ads</option>
              <option>Small Banner Ads</option>
              <option>Native Ads</option>
              <option>Sticky Ads</option>
              <option>Interstitial Ads</option>
              <option>Sponsored Reminder Ads</option>
              <option>Video Ads</option>
              <option>AI Video Creation</option>
              <option>YouTube &amp; Instagram Advertising</option>
            </select>
            <select value={form.budgetRange} onChange={(e) => setForm({ ...form, budgetRange: e.target.value })} className="px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm bg-white">
              <option>₹999 – ₹2,999</option>
              <option>₹2,999 – ₹10,000</option>
              <option>₹10,000 – ₹50,000</option>
              <option>₹50,000+</option>
            </select>
          </div>
          <textarea required rows={4} placeholder="Your message *" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-neutral-300 text-sm" />
          {state && (
            <div className={`p-3.5 rounded-lg text-xs border space-y-2.5 ${state.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-red-50 border-red-200 text-red-800'}`}>
              <div>{state.msg}</div>
              {state.waUrl && (
                <a
                  href={state.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold transition-colors"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Send This Inquiry on WhatsApp Now</span>
                </a>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={sending} className="px-6 py-3 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold cursor-pointer transition-colors">
              {sending ? 'Sending...' : 'Send Inquiry'}
            </button>
            {hasWa && (
              <a
                href={liveWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Apply on WhatsApp</span>
              </a>
            )}
          </div>
        </form>
      </div>
    </main>
  );
}
