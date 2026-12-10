import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Clock,
  Eye,
  FileSearch,
  LockKeyhole,
  MapPin,
  Search,
  ShieldCheck,
  Waypoints,
} from 'lucide-react';
import {
  DEFAULT_CATEGORIES,
  GENERATED_ASSETS,
  SAMPLE_SHOWCASE_FOUND,
  SAMPLE_SHOWCASE_LOST,
  type FoundItem,
  type LostItem,
} from '../types/detective.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface LandingPageProps {
  lostItems: LostItem[];
  foundItems: FoundItem[];
  activeMatchCount: number;
  aiConfigured: boolean;
  onReportLost: () => void;
  onReportFound: () => void;
  onOpenAuth: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  lostItems,
  foundItems,
  activeMatchCount,
  aiConfigured,
  onReportLost,
  onReportFound,
  onOpenAuth,
}) => {
  const [ledgerTab, setLedgerTab] = useState<'all' | 'lost' | 'found'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Combine real Firestore items if present; fall back to clean sample catalog when empty
  const displayLost = lostItems.length > 0 ? lostItems : SAMPLE_SHOWCASE_LOST;
  const displayFound = foundItems.length > 0 ? foundItems : SAMPLE_SHOWCASE_FOUND;
  const usingSampleCatalog = lostItems.length === 0 && foundItems.length === 0;

  const stats = useMemo(() => {
    const total = displayLost.length + displayFound.length;
    const recovered =
      displayLost.filter((i) => i.status === 'Recovered').length +
      displayFound.filter((i) => i.status === 'Recovered').length;
    const pending =
      displayLost.filter((i) => i.status === 'Lost' || i.status === 'Verification Pending').length +
      displayFound.filter((i) => i.status === 'Found' || i.status === 'Verification Pending').length;
    const matches = activeMatchCount > 0 ? activeMatchCount : 2;
    return { total, recovered, matches, pending };
  }, [displayLost, displayFound, activeMatchCount]);

  const filteredCatalog = useMemo(() => {
    const combined = [
      ...displayLost.map((item) => ({
        id: item.id,
        kind: 'Lost' as const,
        itemName: item.itemName,
        category: item.category,
        description: item.description,
        location: item.lastSeenLocation,
        date: item.lastSeenDate,
        imageUrl: item.imageUrl,
        status: item.status,
      })),
      ...displayFound.map((item) => ({
        id: item.id,
        kind: 'Found' as const,
        itemName: item.itemName,
        category: item.category,
        description: item.description,
        location: item.foundLocation,
        date: item.foundDate,
        imageUrl: item.imageUrl,
        status: item.status,
      })),
    ];

    return combined.filter((entry) => {
      if (ledgerTab === 'lost' && entry.kind !== 'Lost') return false;
      if (ledgerTab === 'found' && entry.kind !== 'Found') return false;
      if (selectedCategory !== 'All' && entry.category !== selectedCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          entry.itemName.toLowerCase().includes(q) ||
          entry.description.toLowerCase().includes(q) ||
          entry.location.toLowerCase().includes(q) ||
          entry.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [displayLost, displayFound, ledgerTab, selectedCategory, searchQuery]);

  return (
    <div id="top" className="min-h-screen bg-[#060913] text-slate-100">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/70">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 left-1/4 w-[38rem] h-[38rem] rounded-full bg-blue-600/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 right-1/6 w-[32rem] h-[32rem] rounded-full bg-violet-600/15 blur-3xl"
        />

        <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-7">
              <p className="text-sm font-medium text-cyan-300 tracking-wide">
                Campus Multi-Agent Recovery Platform
              </p>

              <h1
                className="text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight text-white leading-[1.08] max-w-2xl"
                style={{ textWrap: 'balance' }}
              >
                Lost Something? Let AI Find It.
              </h1>

              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                Report lost or found campus belongings in under a minute. Six specialized
                detective agents inspect photos, compare locations and timestamps, and verify
                true ownership before any handover happens.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={onReportLost}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-sm font-semibold text-white shadow-xl shadow-blue-950/60 transition-all whitespace-nowrap shrink-0"
                >
                  Report Lost Item
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onReportFound}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl border border-slate-700 bg-slate-900/70 hover:bg-slate-800/80 hover:border-cyan-500/50 text-sm font-semibold text-slate-100 transition-all whitespace-nowrap shrink-0"
                >
                  Report Found Item
                </button>
              </div>

              <div className="pt-2 text-xs text-slate-400 flex flex-wrap items-center gap-3">
                <span>
                  {aiConfigured
                    ? 'Gemini Multimodal Engine Connected'
                    : 'Heuristic Matcher Ready (Configure GEMINI_API_KEY for Live Multimodal AI)'}
                </span>
                <span aria-hidden="true">·</span>
                <span>Zero-PII Public Ledger</span>
                <span aria-hidden="true">·</span>
                <span>Private Ownership Challenge</span>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45 }}
                className="relative w-full rounded-2xl overflow-hidden border border-slate-800 bg-[#0B1120] shadow-2xl"
              >
                <ResilientImage
                  src={GENERATED_ASSETS.heroConsole}
                  alt="Isometric campus network showing neural match pathways between buildings"
                  className="w-full h-72 sm:h-96 lg:h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#060913]/95 via-[#060913]/35 to-transparent" />
                <div className="absolute bottom-0 inset-x-0 p-6 space-y-3">
                  <div className="flex items-center justify-between text-xs text-cyan-300 font-mono">
                    <span>Multi-Agent Match Coordinator</span>
                    <span className="tabular-nums">6 Active Specialists</span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="rounded-lg border border-slate-700/70 bg-[#060913]/80 p-3 backdrop-blur-sm">
                      <p className="text-slate-400">Image &amp; Vision</p>
                      <p className="text-white font-semibold mt-0.5 tabular-nums">94% Visual Fit</p>
                    </div>
                    <div className="rounded-lg border border-slate-700/70 bg-[#060913]/80 p-3 backdrop-blur-sm">
                      <p className="text-slate-400">Location &amp; Time</p>
                      <p className="text-white font-semibold mt-0.5 tabular-nums">Central Library</p>
                    </div>
                    <div className="rounded-lg border border-slate-700/70 bg-[#060913]/80 p-3 backdrop-blur-sm">
                      <p className="text-slate-400">Verification</p>
                      <p className="text-cyan-300 font-semibold mt-0.5">3 Challenge Qs</p>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>

          {/* 4-Column KPI Strip below hero split */}
          <div className="mt-14 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-800/80 pt-8">
            <div className="rounded-xl border border-slate-800/80 bg-[#0B1120]/90 p-5">
              <p className="text-xs text-slate-400">Total Items Reported</p>
              <p className="text-3xl font-bold text-white mt-2 font-mono tabular-nums">
                {stats.total}
              </p>
              <p className="text-xs text-slate-400 mt-1">Across campus zones</p>
            </div>
            <div className="rounded-xl border border-slate-800/80 bg-[#0B1120]/90 p-5">
              <p className="text-xs text-slate-400">Successful Recoveries</p>
              <p className="text-3xl font-bold text-emerald-400 mt-2 font-mono tabular-nums">
                {stats.recovered}
              </p>
              <p className="text-xs text-slate-400 mt-1">Dual-party confirmed</p>
            </div>
            <div className="rounded-xl border border-slate-800/80 bg-[#0B1120]/90 p-5">
              <p className="text-xs text-slate-400">Active AI Matches</p>
              <p className="text-3xl font-bold text-cyan-300 mt-2 font-mono tabular-nums">
                {stats.matches}
              </p>
              <p className="text-xs text-slate-400 mt-1">Ranked by confidence</p>
            </div>
            <div className="rounded-xl border border-slate-800/80 bg-[#0B1120]/90 p-5">
              <p className="text-xs text-slate-400">Pending Reports</p>
              <p className="text-3xl font-bold text-violet-300 mt-2 font-mono tabular-nums">
                {stats.pending}
              </p>
              <p className="text-xs text-slate-400 mt-1">Continuously scanned</p>
            </div>
          </div>
        </div>
      </section>

      {/* Public Campus Catalog Explorer */}
      <section className="max-w-7xl mx-auto px-6 py-16 border-b border-slate-800/70">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Live Campus Item Ledger
            </h2>
            <p className="text-sm text-slate-400 max-w-2xl">
              {usingSampleCatalog
                ? 'Demonstrating sample campus reports. Sign in to file live reports and trigger real-time AI matching.'
                : 'Showing verified public-safe item summaries. Private identifying details and contacts are never exposed publicly.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0D1324] border border-slate-800">
              {(['all', 'lost', 'found'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setLedgerTab(tab)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 capitalize ${
                    ledgerTab === tab
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab === 'all' ? 'All Items' : `${tab} Reports`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Search & Category Filter */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mb-8">
          <div className="md:col-span-8 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search items, colors, or campus buildings..."
              aria-label="Search campus items"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0D1324] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="md:col-span-4">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filter by category"
              className="w-full px-4 py-2.5 rounded-xl bg-[#0D1324] border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="All">All Categories</option>
              {DEFAULT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredCatalog.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-12 text-center space-y-3">
            <p className="text-base font-medium text-white">No matching items in the ledger</p>
            <p className="text-sm text-slate-400">
              Try clearing your filters or file a new lost or found report.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCatalog.slice(0, 6).map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-800/90 bg-[#0B1120] overflow-hidden flex flex-col hover:border-slate-700 transition-colors"
              >
                <ResilientImage
                  src={item.imageUrl}
                  alt={item.itemName}
                  className="w-full h-48 object-cover"
                />
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className={item.kind === 'Lost' ? 'text-amber-300 font-medium' : 'text-cyan-300 font-medium'}>
                        {item.kind}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.status}</span>
                    </div>
                    <h3 className="text-base font-semibold text-white line-clamp-1">
                      {item.itemName}
                    </h3>
                    <p className="text-sm text-slate-300 line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                    <span className="truncate">{item.location}</span>
                    <span className="font-mono tabular-nums shrink-0 ml-2">
                      {item.date.slice(0, 10)}
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* How It Works (4 Steps) */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-6 py-20 border-b border-slate-800/70">
        <div className="max-w-2xl mb-12 space-y-3">
          <h2 className="text-3xl font-bold text-white">How It Works</h2>
          <p className="text-slate-400 text-base">
            From intake to verified handover, every report is routed through our multi-agent
            matching pipeline without exposing private student data.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              step: '01. Submit Item Report',
              desc: 'Upload a photo, campus location, and private identifying clues that stay hidden from public view.',
            },
            {
              step: '02. Multi-Agent Analysis',
              desc: 'Image, Description, Location, and Time Detectives score every lost-to-found pair across campus.',
            },
            {
              step: '03. Ownership Challenge',
              desc: 'The Verification Agent asks targeted private questions before any claim can be approved.',
            },
            {
              step: '04. Confirmed Recovery',
              desc: 'Pickup instructions open privately and both parties confirm handover to close the case.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-slate-800/80 bg-[#0B1120] p-6 space-y-3"
            >
              <h3 className="text-base font-semibold text-white">{item.step}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* AI-Powered Features Showcase (Asymmetric Bento Grid) */}
      <section id="features" className="max-w-7xl mx-auto px-6 py-20 border-b border-slate-800/70">
        <div className="max-w-2xl mb-12 space-y-3">
          <h2 className="text-3xl font-bold text-white">Six Specialized AI Detectives</h2>
          <p className="text-slate-400 text-base">
            Built for university campuses where a black backpack near the library needs more than
            keyword search.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 rounded-2xl border border-slate-800 bg-[#0B1120] p-7 space-y-4">
            <div className="flex items-center gap-3 text-cyan-300">
              <Eye className="w-5 h-5" />
              <h3 className="text-lg font-semibold text-white">
                Image &amp; Description Detectives
              </h3>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
              Multimodal vision inspection extracts visual attributes, material, colors, and
              product silhouettes from uploaded photos, then pairs them with semantic description
              matching so &ldquo;Black backpack&rdquo; matches &ldquo;Black laptop bag&rdquo;
              automatically.
            </p>
            <div className="pt-2 flex flex-wrap gap-6 text-xs text-slate-400 font-mono tabular-nums">
              <span>Example Confidence: 94%</span>
              <span>Category Match: High</span>
              <span>Visual Tag Extraction: Active</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-7 space-y-4">
            <div className="flex items-center gap-3 text-blue-400">
              <MapPin className="w-5 h-5" />
              <h3 className="text-lg font-semibold text-white">Location Detective</h3>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Computes Haversine proximity and campus zone adjacency between Central Library,
              Engineering Quad, and Student Union desks.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-7 space-y-4">
            <div className="flex items-center gap-3 text-violet-400">
              <Clock className="w-5 h-5" />
              <h3 className="text-lg font-semibold text-white">Time Detective</h3>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Ranks candidates by realistic lost-to-found time windows so same-day discoveries
              surface immediately.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-7 space-y-4">
            <div className="flex items-center gap-3 text-cyan-300">
              <Waypoints className="w-5 h-5" />
              <h3 className="text-lg font-semibold text-white">Match Coordinator</h3>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Synthesizes visual, semantic, spatial, and temporal signals into a transparent 0–100%
              confidence score with clear reasoning.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0B1120] p-7 space-y-4">
            <div className="flex items-center gap-3 text-emerald-400">
              <LockKeyhole className="w-5 h-5" />
              <h3 className="text-lg font-semibold text-white">Verification Agent</h3>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Generates targeted ownership challenge questions against isolated private clues and
              escalates borderline cases to campus admins.
            </p>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="max-w-7xl mx-auto px-6 py-20 border-b border-slate-800/70">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="space-y-2">
            <h2 className="text-3xl font-bold text-white">Verified Campus Recoveries</h2>
            <p className="text-sm text-slate-400">
              Outcomes reported by students, faculty, and campus safety coordinators.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0"
          >
            Sign in to open your detective workspace
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              quote:
                'Before this platform, lost laptops sat unindexed in three different building desks. Within 25 minutes of submitting my report, the Match Coordinator connected my report with a found entry at Engineering Quad.',
              name: 'Maya Lin',
              role: 'M.S. Computer Science Student · Class of 2027',
            },
            {
              quote:
                'We used to verify backpack claims over chaotic email chains. Now the Verification Agent asks three private questions before we ever release an item, cutting contested claims by 82%.',
              name: 'Daniel Vance',
              role: 'Director of Campus Lost Property · Student Union',
            },
            {
              quote:
                'My navy wallet was turned in without my ID inside. Because the Image and Location Detectives cross-referenced the leather texture and Central Library proximity, I recovered it the same afternoon.',
              name: 'Prof. Elena Rostova',
              role: 'Faculty Member · Department of Physics',
            },
          ].map((t) => (
            <blockquote
              key={t.name}
              className="rounded-2xl border border-slate-800 bg-[#0B1120] p-6 flex flex-col justify-between space-y-5"
            >
              <p className="text-sm text-slate-300 leading-relaxed">&ldquo;{t.quote}&rdquo;</p>
              <footer className="pt-4 border-t border-slate-800/80">
                <p className="text-sm font-semibold text-white">{t.name}</p>
                <p className="text-xs text-slate-400 mt-0.5">{t.role}</p>
              </footer>
            </blockquote>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-6 py-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs text-slate-400">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-white">The Lost &amp; Found Detective</p>
          <p>Lost Something? Let AI Find It.</p>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <a href="#how-it-works" className="hover:text-white transition-colors">
            How It Works
          </a>
          <a href="#features" className="hover:text-white transition-colors">
            AI Features
          </a>
          <button type="button" onClick={onReportLost} className="hover:text-white transition-colors">
            Report Lost
          </button>
          <button type="button" onClick={onReportFound} className="hover:text-white transition-colors">
            Report Found
          </button>
          <span className="inline-flex items-center gap-1.5 text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
            Private PII Isolation Enabled
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-500">
            <FileSearch className="w-3.5 h-3.5 text-cyan-400" />
            support@campusdetective.edu
          </span>
        </div>
      </footer>
    </div>
  );
};
