import React, { useState, useEffect } from 'react';
import { Menu, X, PhoneCall, ShieldCheck, MessageSquare } from 'lucide-react';
import { DivireLogo } from './DivireLogo.js';
import { useSiteContent } from '../context/SiteContentContext.js';

interface NavbarProps {
  onOpenAdmin: () => void;
}

const NAV_ITEMS = [
  { id: 'home', label: 'Home' },
  { id: 'enquiry-section', label: 'Fill Form' },
  { id: 'visit-us', label: 'Visit Us' },
  { id: 'contact-details', label: 'Contact Us' },
] as const;

export const Navbar: React.FC<NavbarProps> = ({ onOpenAdmin }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { content } = useSiteContent();

  const phone = content?.contact?.phone || '+91 83074-81063';
  const cleanPhone = phone.replace(/[^0-9+]/g, '');
  const whatsappUrl =
    content?.socialLinks?.whatsapp ||
    `https://wa.me/${phone.replace(/[^0-9]/g, '')}`;

  const scrollTo = (id: string) => {
    setMobileMenuOpen(false);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-50 w-full bg-white shadow-xs border-b border-neutral-100 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 min-h-[4.25rem] sm:min-h-[5rem] lg:min-h-[5.5rem] py-1.5">
          {/* Official Divire Ads TV Logo */}
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              scrollTo('home');
            }}
            aria-label="Divire Ads TV Home"
            className="focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#28651B] rounded-xl transition-transform active:scale-98 min-w-0 shrink"
          >
            <DivireLogo variant="compact" />
          </a>

          {/* Dark Green Horizontal Navigation Bar on the Right (1024px+ Laptops & Desktops) */}
          <div className="hidden lg:flex items-center shrink-0">
            <nav
              className="bg-[#28651B] text-white lg:px-4 xl:px-6 lg:py-2 xl:py-2.5 rounded-full flex items-center lg:gap-4 xl:gap-7 shadow-sm transition-all"
              aria-label="Main Navigation"
            >
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollTo(item.id)}
                  className="lg:text-[13px] xl:text-sm font-medium hover:text-[#D9A51B] transition-colors whitespace-nowrap cursor-pointer"
                >
                  {item.label}
                </button>
              ))}

              <div className="h-4 w-px bg-white/20 shrink-0" aria-hidden="true" />

              {/* Call Now Button */}
              <a
                href={`tel:${cleanPhone}`}
                className="flex items-center gap-1.5 text-xs font-semibold text-[#1C4813] bg-[#D9A51B] hover:bg-[#C49214] lg:px-3 xl:px-3.5 py-1.5 rounded-full transition-transform active:scale-95 whitespace-nowrap shadow-xs shrink-0"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>{phone}</span>
              </a>
            </nav>

            {/* Quick Admin Portal Button */}
            <button
              type="button"
              onClick={onOpenAdmin}
              title="Admin Portal"
              className="ml-2 xl:ml-3 p-2 text-neutral-400 hover:text-[#28651B] hover:bg-neutral-100 rounded-full transition-colors cursor-pointer shrink-0"
              aria-label="Open Admin Dashboard"
            >
              <ShieldCheck className="w-5 h-5" />
            </button>
          </div>

          {/* Mobile & Tablet Controls (< 1024px) */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 lg:hidden shrink-0">
            {/* Tablet Call Button (visible on 640px - 1023px) */}
            <a
              href={`tel:${cleanPhone}`}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C4813] bg-[#D9A51B] hover:bg-[#C49214] px-3.5 py-2 rounded-full transition-transform active:scale-95 whitespace-nowrap shadow-xs"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>{phone}</span>
            </a>

            {/* Compact Mobile Call Icon (visible on 400px - 639px) */}
            <a
              href={`tel:${cleanPhone}`}
              aria-label={`Call ${phone}`}
              title={`Call ${phone}`}
              className="hidden min-[400px]:inline-flex sm:hidden items-center justify-center w-9 h-9 rounded-full text-[#1C4813] bg-[#D9A51B] hover:bg-[#C49214] transition-transform active:scale-95 shadow-xs"
            >
              <PhoneCall className="w-4 h-4" />
            </a>

            <button
              type="button"
              onClick={onOpenAdmin}
              title="Admin Portal"
              className="p-2 text-neutral-500 hover:text-[#28651B] hover:bg-neutral-100 rounded-lg cursor-pointer transition-colors"
              aria-label="Admin Portal"
            >
              <ShieldCheck className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="p-2 rounded-lg text-neutral-700 hover:text-[#28651B] hover:bg-neutral-100 focus:outline-hidden focus:ring-2 focus:ring-[#28651B] cursor-pointer transition-colors"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation-drawer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Dropdown Menu */}
      {mobileMenuOpen && (
        <nav
          id="mobile-navigation-drawer"
          aria-label="Mobile Navigation"
          className="lg:hidden bg-white border-t border-neutral-100 border-b border-neutral-200 px-3 sm:px-6 pt-3 pb-5 shadow-lg animate-in slide-in-from-top-2 duration-150"
        >
          <div className="bg-[#28651B] rounded-2xl p-3.5 sm:p-4 text-white space-y-1.5 shadow-inner">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollTo(item.id)}
                className="block w-full text-left py-2.5 px-3.5 rounded-xl text-sm font-medium hover:bg-white/10 active:bg-white/15 hover:text-[#D9A51B] transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}

            <div className="pt-3 mt-2 border-t border-white/15 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={`tel:${cleanPhone}`}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center gap-2 w-full text-center text-sm font-semibold text-[#1C4813] bg-[#D9A51B] hover:bg-[#C49214] py-2.5 px-4 rounded-xl shadow-xs transition-colors"
              >
                <PhoneCall className="w-4 h-4 shrink-0" />
                <span>Call {phone}</span>
              </a>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center gap-2 w-full text-center text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 py-2.5 px-4 rounded-xl transition-colors"
              >
                <MessageSquare className="w-4 h-4 text-[#D9A51B] shrink-0" />
                <span>WhatsApp Us</span>
              </a>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
};
