import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';

interface TopNavProps {
  isSignedIn: boolean;
  onNavigateLandingSection: (sectionId: string) => void;
  onOpenReportLost: () => void;
  onOpenReportFound: () => void;
  onPrimaryAction: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  isSignedIn,
  onNavigateLandingSection,
  onOpenReportLost,
  onOpenReportFound,
  onPrimaryAction,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSection = (id: string) => {
    setMobileOpen(false);
    onNavigateLandingSection(id);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#060913]/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleSection('top')}
          className="text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0 text-left focus-visible:outline-2 focus-visible:outline-blue-500 rounded"
        >
          Lost &amp; Found Detective
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-300"
        >
          <button
            type="button"
            onClick={() => handleSection('top')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-blue-400"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleSection('how-it-works')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-blue-400"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => handleSection('features')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-blue-400"
          >
            Features
          </button>
          <button
            type="button"
            onClick={onOpenReportLost}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-blue-400"
          >
            Report Lost
          </button>
          <button
            type="button"
            onClick={onOpenReportFound}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-blue-400"
          >
            Report Found
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-xs font-semibold text-white shadow-lg shadow-blue-950/50 transition-all whitespace-nowrap shrink-0"
          >
            {isSignedIn ? 'Open Dashboard' : 'Login'}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden p-2 rounded-lg border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-800/80 bg-[#0A0F1F] px-6 py-4 space-y-2">
          <button
            type="button"
            onClick={() => handleSection('top')}
            className="block w-full text-left py-2 text-sm text-slate-300 hover:text-white"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => handleSection('how-it-works')}
            className="block w-full text-left py-2 text-sm text-slate-300 hover:text-white"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => handleSection('features')}
            className="block w-full text-left py-2 text-sm text-slate-300 hover:text-white"
          >
            Features
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenReportLost();
            }}
            className="block w-full text-left py-2 text-sm text-slate-300 hover:text-white"
          >
            Report Lost
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenReportFound();
            }}
            className="block w-full text-left py-2 text-sm text-slate-300 hover:text-white"
          >
            Report Found
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onPrimaryAction();
            }}
            className="w-full mt-2 px-4 py-2.5 rounded-lg bg-blue-600 text-sm font-semibold text-white"
          >
            {isSignedIn ? 'Open Dashboard' : 'Login'}
          </button>
        </div>
      )}
    </header>
  );
};
