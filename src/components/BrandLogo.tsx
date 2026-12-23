import { createContext, useContext, type ReactNode } from 'react';
import type { SiteContent } from '../types/adwafa';

export const DEFAULT_LOGO_URL = '/assets/aistudio/adwafa-logo-transparent.png';
export const DEFAULT_DARK_LOGO_URL = '/assets/aistudio/adwafa-logo-light-transparent.png';
export const DEFAULT_LOGO_ALT = 'ADWAFA';
export const DEFAULT_LOGO_HEIGHT = 44;

export interface BrandLogoConfig {
  logoUrl: string;
  logoAlt: string;
  logoDarkBadge: boolean;
  logoHeightPx: number;
}

const DEFAULT_CONFIG: BrandLogoConfig = {
  logoUrl: DEFAULT_LOGO_URL,
  logoAlt: DEFAULT_LOGO_ALT,
  logoDarkBadge: false,
  logoHeightPx: DEFAULT_LOGO_HEIGHT,
};

const BrandLogoContext = createContext<BrandLogoConfig>(DEFAULT_CONFIG);

export function BrandLogoProvider({
  content,
  children,
}: {
  content?: Partial<SiteContent> | null;
  children: ReactNode;
}) {
  const value: BrandLogoConfig = {
    logoUrl: content?.logoUrl?.trim() || DEFAULT_LOGO_URL,
    logoAlt: content?.logoAlt?.trim() || content?.brandName?.trim() || DEFAULT_LOGO_ALT,
    logoDarkBadge: typeof content?.logoDarkBadge === 'boolean' ? content.logoDarkBadge : false,
    logoHeightPx:
      typeof content?.logoHeightPx === 'number' && Number.isFinite(content.logoHeightPx)
        ? Math.max(24, Math.min(64, Math.round(content.logoHeightPx)))
        : DEFAULT_LOGO_HEIGHT,
  };
  return <BrandLogoContext.Provider value={value}>{children}</BrandLogoContext.Provider>;
}

const LIGHT_HEIGHT_CLASSES: Array<[number, string]> = [
  [28, 'h-7'],
  [32, 'h-8'],
  [36, 'h-9'],
  [40, 'h-10'],
  [44, 'h-11'],
  [48, 'h-12'],
  [56, 'h-14'],
  [64, 'h-16'],
];

const DARK_HEIGHT_CLASSES: Array<[number, string]> = [
  [28, 'h-6'],
  [32, 'h-7'],
  [36, 'h-8'],
  [40, 'h-9'],
  [44, 'h-10'],
  [48, 'h-11'],
  [56, 'h-12'],
  [64, 'h-14'],
];

export function resolveLogoHeightClass(px: number, dark = false): string {
  const table = dark ? DARK_HEIGHT_CLASSES : LIGHT_HEIGHT_CLASSES;
  let best = table[4];
  let bestDiff = Infinity;
  for (const entry of table) {
    const diff = Math.abs(entry[0] - px);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = entry;
    }
  }
  return best[1];
}

interface BrandLogoProps {
  dark?: boolean;
  onClick?: () => void;
  override?: Partial<BrandLogoConfig>;
}

export function BrandLogo({ dark = false, onClick, override }: BrandLogoProps) {
  const ctx = useContext(BrandLogoContext);
  const rawLogoUrl = override?.logoUrl?.trim() || ctx.logoUrl;
  const logoAlt = override?.logoAlt?.trim() || ctx.logoAlt;
  const logoDarkBadge = typeof override?.logoDarkBadge === 'boolean' ? override.logoDarkBadge : ctx.logoDarkBadge;
  const logoHeightPx =
    typeof override?.logoHeightPx === 'number' && Number.isFinite(override.logoHeightPx)
      ? Math.max(24, Math.min(64, Math.round(override.logoHeightPx)))
      : ctx.logoHeightPx;

  const useWhiteVariantOnDark = dark && !logoDarkBadge && rawLogoUrl === DEFAULT_LOGO_URL;
  const resolvedSrc = useWhiteVariantOnDark ? DEFAULT_DARK_LOGO_URL : rawLogoUrl;
  const heightClass = resolveLogoHeightClass(logoHeightPx, dark);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${logoAlt} Home`}
      className={`inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A1F] rounded-lg transition-opacity hover:opacity-90 ${
        dark && logoDarkBadge ? 'bg-white px-2.5 py-1' : ''
      }`}
    >
      <img
        src={resolvedSrc}
        alt={logoAlt}
        className={`w-auto max-w-[200px] object-contain shrink-0 ${heightClass}`}
      />
    </button>
  );
}
