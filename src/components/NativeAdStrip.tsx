import { useEffect, useRef } from 'react';
import { ExternalLink } from 'lucide-react';
import type { Campaign } from '../types/adwafa';
import { ResilientImage } from './ResilientImage';
import { toSafeHttpUrl, trackAdEvent } from '../lib/formatters';

interface NativeAdStripProps {
  ads: Campaign[];
}

export function NativeAdStrip({ ads }: NativeAdStripProps) {
  const impressedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    for (const ad of ads) {
      if (!impressedRef.current.has(ad.id)) {
        impressedRef.current.add(ad.id);
        trackAdEvent(ad.id, 'impression');
      }
    }
  }, [ads]);

  if (!ads || ads.length === 0) return null;

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="space-y-4">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
          Recommended · Native Sponsored Stories
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {ads.map((ad) => (
            <a
              key={ad.id}
              href={toSafeHttpUrl(ad.targetWebsiteUrl)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackAdEvent(ad.id, 'click')}
              className="group bg-white border border-neutral-200 hover:border-[#0D0E12] rounded-xl overflow-hidden flex flex-col transition-colors"
            >
              <div className="aspect-[16/9] bg-neutral-100 overflow-hidden">
                <ResilientImage
                  src={ad.mediaUrl}
                  alt={ad.title}
                  fallbackTitle={ad.companyName}
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-neutral-500">
                    {ad.companyName} · Native Ad
                  </div>
                  <h3 className="font-semibold text-sm text-[#0D0E12] group-hover:text-[#FF5A1F] leading-snug">
                    {ad.title}
                  </h3>
                  <p className="text-xs text-neutral-600 line-clamp-2">{ad.description}</p>
                </div>
                <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF5A1F] pt-1">
                  {ad.ctaLabel || 'Learn More'} <ExternalLink className="w-3 h-3" />
                </div>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
