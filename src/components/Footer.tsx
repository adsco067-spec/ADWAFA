import { MessageCircle } from 'lucide-react';
import type { SiteContent } from '../types/adwafa';
import { BrandLogo } from './BrandLogo';
import { buildGeneralApplyMessage, buildWhatsAppUrl, sanitizeWhatsAppNumber } from '../lib/whatsapp';

interface FooterProps {
  content: SiteContent;
  onNavigate: (path: string) => void;
}

export function Footer({ content, onNavigate }: FooterProps) {
  const hasWa = Boolean(sanitizeWhatsAppNumber(content.whatsappNumber));
  const waHref = buildWhatsAppUrl(content.whatsappNumber, buildGeneralApplyMessage(content.brandName));

  return (
    <footer className="bg-[#0D0E12] text-neutral-300 border-t border-neutral-800 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-12 border-b border-neutral-800/80">
          <div className="md:col-span-2 space-y-5">
            <BrandLogo dark onClick={() => onNavigate('/')} />
            <p className="text-sm text-neutral-400 max-w-md leading-relaxed">
              <span className="text-white font-medium">{content.tagline}</span>{' '}
              Multi-format display, video, sponsored reminder placements, AI video creation, and YouTube &amp; Instagram advertising managed from one platform.
            </p>
            <div className="text-xs text-neutral-400 space-y-1.5">
              <div>{content.businessAddress}</div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <a href={`mailto:${content.contactEmail}`} className="hover:text-white transition-colors">
                  {content.contactEmail}
                </a>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{content.contactPhone}</span>
              </div>
              {hasWa && (
                <div className="pt-2">
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#16A34A]/15 hover:bg-[#16A34A]/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Apply Directly on WhatsApp</span>
                  </a>
                </div>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Ad Formats &amp; Services</h3>
            <ul className="space-y-2 text-sm text-neutral-400">
              <li><button type="button" onClick={() => onNavigate('/banner-ads')} className="hover:text-white cursor-pointer">Main Banner Ads</button></li>
              <li><button type="button" onClick={() => onNavigate('/small-banner-ads')} className="hover:text-white cursor-pointer">Small Banner Ads</button></li>
              <li><button type="button" onClick={() => onNavigate('/sponsored-ads')} className="hover:text-white cursor-pointer">Sponsored Reminder Ads</button></li>
              <li><button type="button" onClick={() => onNavigate('/video-ads')} className="hover:text-white cursor-pointer">Video Ads</button></li>
              <li><button type="button" onClick={() => onNavigate('/ai-video-creation')} className="hover:text-white cursor-pointer">AI Video Creation</button></li>
              <li><button type="button" onClick={() => onNavigate('/social-ads')} className="hover:text-white cursor-pointer">YouTube &amp; Instagram Ads</button></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Platform</h3>
            <ul className="space-y-2 text-sm text-neutral-400">
              <li><button type="button" onClick={() => onNavigate('/advertise')} className="hover:text-white cursor-pointer">Advertise With Us</button></li>
              <li><button type="button" onClick={() => onNavigate('/pricing')} className="hover:text-white cursor-pointer">Pricing (INR)</button></li>
              <li><button type="button" onClick={() => onNavigate('/pay')} className="hover:text-[#FF5A1F] cursor-pointer">Pay via UPI / QR</button></li>
              <li><button type="button" onClick={() => onNavigate('/about')} className="hover:text-white cursor-pointer">About Us</button></li>
              <li><button type="button" onClick={() => onNavigate('/contact')} className="hover:text-white cursor-pointer">Contact Us</button></li>
              <li><button type="button" onClick={() => onNavigate('/login')} className="hover:text-white cursor-pointer">Advertiser Login</button></li>
              <li><button type="button" onClick={() => onNavigate('/admin')} className="hover:text-[#FF5A1F] cursor-pointer">Owner Admin Portal</button></li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-neutral-500">
          <div>© {new Date().getFullYear()} {content.footerCopyright}</div>
          <div>Main Banner · Small Banner · Sponsored Reminder · Video Ads</div>
        </div>
      </div>
    </footer>
  );
}
