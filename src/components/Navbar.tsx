import { useState } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface NavbarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  isAuthenticated: boolean;
  isAdmin: boolean;
}

const AD_FORMAT_LINKS = [
  { label: 'Banner Ads (6 Slots)', path: '/banner-ads' },
  { label: 'Small Banner Ads', path: '/small-banner-ads' },
  { label: 'Sponsored Reminder Ads', path: '/sponsored-ads' },
  { label: 'Video Ads', path: '/video-ads' },
];

const SERVICE_LINKS = [
  { label: 'AI Video Creation', path: '/ai-video-creation' },
  { label: 'YouTube & Instagram Ads', path: '/social-ads' },
];

export function Navbar({ currentPath, onNavigate, isAuthenticated, isAdmin }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<'formats' | 'services' | null>(null);

  const go = (path: string) => {
    setMobileOpen(false);
    setOpenMenu(null);
    onNavigate(path);
  };

  return (
    <header
      className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-neutral-200"
      onMouseLeave={() => setOpenMenu(null)}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <BrandLogo onClick={() => go('/')} />

        {/* Zone 2: Concise single-line navigation */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-neutral-600">
          <button
            type="button"
            onClick={() => go('/')}
            className={`hover:text-[#0D0E12] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentPath === '/' ? 'text-[#0D0E12] font-semibold' : ''
            }`}
          >
            Home
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'formats' ? null : 'formats'))}
              onMouseEnter={() => setOpenMenu('formats')}
              className={`inline-flex items-center gap-1 hover:text-[#0D0E12] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                AD_FORMAT_LINKS.some((l) => l.path === currentPath) ? 'text-[#0D0E12] font-semibold' : ''
              }`}
            >
              <span>Ad Formats</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {openMenu === 'formats' && (
              <div className="absolute left-0 top-full pt-2 w-56 z-50">
                <div className="bg-white border border-neutral-200 rounded-xl shadow-lg py-2">
                  {AD_FORMAT_LINKS.map((item) => (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => go(item.path)}
                      className="block w-full text-left px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 hover:text-[#FF5A1F] cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                  <div className="border-t border-neutral-100 mt-1 pt-1">
                    <button
                      type="button"
                      onClick={() => go('/advertise')}
                      className="block w-full text-left px-4 py-2 text-xs font-semibold text-[#0D0E12] hover:bg-neutral-50 cursor-pointer"
                    >
                      Advertise With Us →
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'services' ? null : 'services'))}
              onMouseEnter={() => setOpenMenu('services')}
              className={`inline-flex items-center gap-1 hover:text-[#0D0E12] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                SERVICE_LINKS.some((l) => l.path === currentPath) ? 'text-[#0D0E12] font-semibold' : ''
              }`}
            >
              <span>Services</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {openMenu === 'services' && (
              <div className="absolute left-0 top-full pt-2 w-56 z-50">
                <div className="bg-white border border-neutral-200 rounded-xl shadow-lg py-2">
                  {SERVICE_LINKS.map((item) => (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => go(item.path)}
                      className="block w-full text-left px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 hover:text-[#FF5A1F] cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => go('/pricing')}
            className={`hover:text-[#0D0E12] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentPath === '/pricing' ? 'text-[#0D0E12] font-semibold' : ''
            }`}
          >
            Pricing
          </button>

          <button
            type="button"
            onClick={() => go('/about')}
            className={`hover:text-[#0D0E12] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentPath === '/about' ? 'text-[#0D0E12] font-semibold' : ''
            }`}
          >
            About Us
          </button>

          <button
            type="button"
            onClick={() => go('/contact')}
            className={`hover:text-[#0D0E12] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentPath === '/contact' ? 'text-[#0D0E12] font-semibold' : ''
            }`}
          >
            Contact
          </button>

          <button
            type="button"
            onClick={() => go(isAdmin ? '/admin' : isAuthenticated ? '/dashboard' : '/login')}
            className="hover:text-[#FF5A1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer text-[#0D0E12] font-semibold"
          >
            {isAdmin ? 'Admin Portal' : isAuthenticated ? 'Dashboard' : 'Login'}
          </button>
        </nav>

        {/* Zone 3: 1 Primary CTA */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => go(isAuthenticated ? '/dashboard' : '/advertise')}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#E04810] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
          >
            Advertise Now
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-neutral-200 text-[#0D0E12] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-white border-b border-neutral-200 px-4 py-4 space-y-1 max-h-[80vh] overflow-y-auto">
          {[
            { label: 'Home', path: '/' },
            { label: 'Advertise With Us', path: '/advertise' },
            ...AD_FORMAT_LINKS,
            ...SERVICE_LINKS,
            { label: 'Pricing', path: '/pricing' },
            { label: 'About Us', path: '/about' },
            { label: 'Contact Us', path: '/contact' },
          ].map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => go(item.path)}
              className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                currentPath === item.path ? 'bg-neutral-100 text-[#0D0E12] font-semibold' : 'text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 border-t border-neutral-200 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => go(isAdmin ? '/admin' : isAuthenticated ? '/dashboard' : '/login')}
              className="w-full px-4 py-2.5 rounded-lg border border-neutral-300 text-sm font-semibold text-[#0D0E12]"
            >
              {isAdmin ? 'Admin Portal' : isAuthenticated ? 'Advertiser Dashboard' : 'Login / Register'}
            </button>
            <button
              type="button"
              onClick={() => go('/advertise')}
              className="w-full px-4 py-2.5 rounded-lg bg-[#FF5A1F] text-white text-sm font-semibold"
            >
              Advertise Now
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
