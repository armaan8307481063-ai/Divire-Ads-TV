import React, { useState, useEffect } from 'react';
import { ArrowUp } from 'lucide-react';
import { Navbar } from './components/Navbar.js';
import { HeroSection } from './components/HeroSection.js';
import { BrandTaglineStrip } from './components/BrandTaglineStrip.js';
import { ContactEnquirySection } from './components/ContactEnquirySection.js';
import { VisitUsSection } from './components/VisitUsSection.js';
import { Footer } from './components/Footer.js';
import { LegalModals } from './components/LegalModals.js';
import { AdminDashboardApp } from './components/admin/AdminDashboardApp.js';
import { SiteContentProvider } from './context/SiteContentContext.js';
import { FirebaseProvider } from './context/FirebaseContext.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';

export default function App() {
  const [isAdminView, setIsAdminView] = useState(() => {
    return (
      window.location.pathname === '/admin' ||
      window.location.pathname.startsWith('/admin/') ||
      window.location.hash === '#admin'
    );
  });
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Synchronize route changes for /admin or #admin
  useEffect(() => {
    const handleLocationChange = () => {
      const isAdmin =
        window.location.pathname === '/admin' ||
        window.location.pathname.startsWith('/admin/') ||
        window.location.hash === '#admin';
      setIsAdminView(isAdmin);
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, []);

  // Scroll to top button visibility listener
  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 400);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const openAdmin = () => {
    setIsAdminView(true);
    window.history.pushState({}, '', '/admin');
  };

  const closeAdmin = () => {
    setIsAdminView(false);
    window.history.pushState({}, '', '/');
  };

  const scrollToEnquiry = () => {
    const el = document.getElementById('enquiry-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // If viewing the Admin Panel route
  if (isAdminView) {
    return (
      <ErrorBoundary>
        <FirebaseProvider>
          <SiteContentProvider>
            <AdminDashboardApp onExit={closeAdmin} />
          </SiteContentProvider>
        </FirebaseProvider>
      </ErrorBoundary>
    );
  }

  // Otherwise, render the complete public website
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <SiteContentProvider>
          <div className="min-h-screen flex flex-col bg-white text-neutral-900 overflow-x-clip selection:bg-[#D9A51B]/30 selection:text-[#28651B]">
        {/* Top Header & Sticky Navigation */}
        <Navbar onOpenAdmin={openAdmin} />

        {/* Main Content Area */}
        <main className="flex-1">
          {/* Hero Section */}
          <HeroSection onFillFormClick={scrollToEnquiry} />

          {/* Brand Tagline Strip */}
          <BrandTaglineStrip />

          {/* Contact and Enquiry Section */}
          <ContactEnquirySection />

          {/* Visit Us / Google Maps Section */}
          <VisitUsSection />
        </main>

        {/* Footer */}
        <Footer
          onOpenPrivacy={() => setLegalModal('privacy')}
          onOpenTerms={() => setLegalModal('terms')}
          onOpenAdmin={openAdmin}
        />

        {/* Floating Scroll To Top Button */}
        {showScrollTop && (
          <aside aria-label="Floating Actions">
            <button
              type="button"
              onClick={scrollToTop}
              aria-label="Scroll to top of page"
              className="fixed bottom-6 right-4 sm:bottom-8 sm:right-6 z-40 bg-white hover:bg-neutral-50 text-neutral-700 hover:text-[#28651B] p-2.5 rounded-full shadow-md border border-neutral-200 transition-colors duration-200 active:scale-95 cursor-pointer"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </aside>
        )}

        {/* Legal Modals (Privacy Policy / Terms of Service) */}
        <LegalModals
          type={legalModal}
          onClose={() => setLegalModal(null)}
        />
      </div>
    </SiteContentProvider>
    </FirebaseProvider>
    </ErrorBoundary>
  );
}
