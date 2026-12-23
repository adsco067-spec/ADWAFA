import { MessageCircle } from 'lucide-react';
import { buildGeneralApplyMessage, buildWhatsAppUrl, sanitizeWhatsAppNumber } from '../lib/whatsapp';

interface WhatsAppApplyButtonProps {
  whatsappNumber: string;
  brandName?: string;
  hasStickyBar?: boolean;
}

export function WhatsAppApplyButton({
  whatsappNumber,
  brandName = 'ADWAFA',
  hasStickyBar = false,
}: WhatsAppApplyButtonProps) {
  if (!sanitizeWhatsAppNumber(whatsappNumber)) return null;

  const href = buildWhatsAppUrl(whatsappNumber, buildGeneralApplyMessage(brandName));

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Apply on WhatsApp"
      className={`fixed left-4 z-30 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold shadow-lg shadow-emerald-950/25 border border-emerald-400/30 transition-transform duration-150 hover:-translate-y-0.5 whitespace-nowrap ${
        hasStickyBar ? 'bottom-[74px]' : 'bottom-4'
      }`}
    >
      <MessageCircle className="w-4 h-4 shrink-0" />
      <span>Apply on WhatsApp</span>
    </a>
  );
}
