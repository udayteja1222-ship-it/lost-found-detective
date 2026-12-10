import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Bell,
  CheckCircle2,
  Cpu,
  FilePlus2,
  Home,
  LayoutDashboard,
  LogOut,
  SearchCheck,
  Shield,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AiControlCenter } from './components/AiControlCenter.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { NotificationCenter } from './components/NotificationCenter.tsx';
import { ReportForm } from './components/ReportForm.tsx';
import { TopNav } from './components/TopNav.tsx';
import { UserDashboard } from './components/UserDashboard.tsx';
import { VerificationModal } from './components/VerificationModal.tsx';
import {
  auth,
  db,
  handleFirestoreError,
  logOut,
  OperationType,
} from './lib/firebase.ts';
import {
  confirmRecoveryHandover,
  ensureUserProfile,
  fetchAgentActivities,
  fetchAllFoundItems,
  fetchAllLostItems,
  fetchCampusLocations,
  fetchCategories,
  fetchMatchesForUser,
  fetchRecoveryRequests,
  fetchVerificationSubmissions,
} from './services/firestoreService.ts';
import {
  DEFAULT_CAMPUS_LOCATIONS,
  DEFAULT_CATEGORIES,
  type AgentActivity,
  type AiMatch,
  type CampusLocation,
  type FoundItem,
  type ItemCategory,
  type LostItem,
  type NotificationItem,
  type RecoveryRequest,
  type UserProfile,
  type UserRole,
  type VerificationSubmission,
} from './types/detective.ts';

type WorkspaceView =
  | 'landing'
  | 'dashboard'
  | 'report-lost'
  | 'report-found'
  | 'ai-center'
  | 'notifications'
  | 'admin';

function AppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [requestedRole, setRequestedRole] = useState<UserRole>('student');

  const [view, setView] = useState<WorkspaceView>('landing');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingPostLoginView, setPendingPostLoginView] = useState<WorkspaceView | null>(null);
  const [aiConfigured, setAiConfigured] = useState(false);

  const [lostItems, setLostItems] = useState<LostItem[]>([]);
  const [foundItems, setFoundItems] = useState<FoundItem[]>([]);
  const [locations, setLocations] = useState<CampusLocation[]>(DEFAULT_CAMPUS_LOCATIONS);
  const [categories, setCategories] = useState<ItemCategory[]>([]);
  const [activities, setActivities] = useState<AgentActivity[]>([]);
  const [matches, setMatches] = useState<AiMatch[]>([]);
  const [verifications, setVerifications] = useState<VerificationSubmission[]>([]);
  const [recoveries, setRecoveries] = useState<RecoveryRequest[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [loadingData, setLoadingData] = useState(false);
  const [activeMatchForVerify, setActiveMatchForVerify] = useState<AiMatch | null>(null);
  const [toast, setToast] = useState<string>('');

  // Check server AI configuration status
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d: { aiConfigured?: boolean }) => setAiConfigured(Boolean(d.aiConfigured)))
      .catch(() => setAiConfigured(false));
  }, []);

  const loadPublicCatalog = useCallback(async () => {
    try {
      const [l, f, locs, cats, acts] = await Promise.all([
        fetchAllLostItems().catch(() => []),
        fetchAllFoundItems().catch(() => []),
        fetchCampusLocations().catch(() => []),
        fetchCategories().catch(() => []),
        fetchAgentActivities().catch(() => []),
      ]);
      setLostItems(l);
      setFoundItems(f);
      if (locs.length > 0) setLocations(locs);
      setCategories(cats);
      setActivities(acts);
    } catch (err) {
      console.error('Public catalog load error:', err);
    }
  }, []);

  const loadAuthenticatedWorkspace = useCallback(
    async (user: User, roleHint: UserRole) => {
      setLoadingData(true);
      try {
        const userProf = await ensureUserProfile(
          user.uid,
          user.email || '',
          user.displayName || user.email?.split('@')[0] || 'Campus Member',
          user.emailVerified,
          roleHint,
        );
        setProfile(userProf);
        const isAdmin = userProf.role === 'admin';

        const [m, v, r] = await Promise.all([
          fetchMatchesForUser(user.uid, isAdmin).catch(() => []),
          fetchVerificationSubmissions(user.uid, isAdmin).catch(() => []),
          fetchRecoveryRequests(user.uid, isAdmin).catch(() => []),
        ]);
        setMatches(m);
        setVerifications(v);
        setRecoveries(r);
        await loadPublicCatalog();
      } finally {
        setLoadingData(false);
      }
    },
    [loadPublicCatalog],
  );

  // Subscribe to Firebase Auth
  useEffect(() => {
    void loadPublicCatalog();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        void loadAuthenticatedWorkspace(user, requestedRole);
      } else {
        setProfile(null);
        setMatches([]);
        setVerifications([]);
        setRecoveries([]);
        setNotifications([]);
      }
    });
    return unsub;
  }, [loadAuthenticatedWorkspace, loadPublicCatalog, requestedRole]);

  // Real-time scoped notifications listener (gated on authReady + uid)
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!authReady || !uid) return;
    const notifPath = 'notifications';
    const q = query(
      collection(db, notifPath),
      where('recipientUid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setNotifications(snap.docs.map((d) => d.data() as NotificationItem));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, notifPath);
      },
    );
    return unsub;
  }, [authReady, firebaseUser?.uid]);

  const navigateProtected = (target: WorkspaceView) => {
    if (!firebaseUser) {
      setPendingPostLoginView(target);
      setAuthModalOpen(true);
      return;
    }
    setView(target);
  };

  const handleLandingSection = (sectionId: string) => {
    if (view !== 'landing') {
      setView('landing');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleRefreshAll = () => {
    if (firebaseUser) {
      void loadAuthenticatedWorkspace(firebaseUser, requestedRole);
    } else {
      void loadPublicCatalog();
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setView('landing');
    setToast('Signed out cleanly.');
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeCategoryNames =
    categories.length > 0
      ? categories.filter((c) => c.active).map((c) => c.name)
      : DEFAULT_CATEGORIES;

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100">
      {view === 'landing' ? (
        <>
          <TopNav
            isSignedIn={Boolean(firebaseUser)}
            onNavigateLandingSection={handleLandingSection}
            onOpenReportLost={() => navigateProtected('report-lost')}
            onOpenReportFound={() => navigateProtected('report-found')}
            onPrimaryAction={() =>
              firebaseUser ? setView('dashboard') : setAuthModalOpen(true)
            }
          />
          <LandingPage
            lostItems={lostItems}
            foundItems={foundItems}
            activeMatchCount={matches.length}
            aiConfigured={aiConfigured}
            onReportLost={() => navigateProtected('report-lost')}
            onReportFound={() => navigateProtected('report-found')}
            onOpenAuth={() =>
              firebaseUser ? setView('dashboard') : setAuthModalOpen(true)
            }
          />
        </>
      ) : (
        <div className="min-h-screen flex flex-col lg:flex-row">
          {/* Workspace Sidebar */}
          <aside className="lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800/80 bg-[#080D1B] p-5 flex flex-col justify-between gap-6">
            <div className="space-y-6">
              <button
                type="button"
                onClick={() => setView('landing')}
                className="text-lg font-bold tracking-tight text-white text-left whitespace-nowrap"
              >
                Lost &amp; Found Detective
              </button>

              <nav className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                {[
                  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
                  { id: 'report-lost', label: 'Report Lost', icon: FilePlus2 },
                  { id: 'report-found', label: 'Report Found', icon: SearchCheck },
                  { id: 'ai-center', label: 'AI Control Center', icon: Cpu },
                  {
                    id: 'notifications',
                    label: unreadCount > 0 ? `Alerts (${unreadCount})` : 'Notifications',
                    icon: Bell,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setView(item.id as WorkspaceView)}
                      className={`inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        view === item.id
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {item.label}
                    </button>
                  );
                })}

                {profile?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => setView('admin')}
                    className={`inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      view === 'admin'
                        ? 'bg-violet-600 text-white'
                        : 'text-violet-300 hover:bg-slate-800/70'
                    }`}
                  >
                    <Shield className="w-4 h-4 shrink-0" />
                    Admin Console
                  </button>
                )}
              </nav>
            </div>

            <div className="hidden lg:flex flex-col gap-3 border-t border-slate-800/80 pt-4">
              <button
                type="button"
                onClick={() => setView('landing')}
                className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-white"
              >
                <Home className="w-4 h-4" />
                Public Landing Page
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-2 text-xs text-rose-300 hover:text-rose-200"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </aside>

          {/* Main Workspace Viewport */}
          <main className="flex-1 min-w-0 p-6 lg:p-10 max-w-6xl mx-auto w-full space-y-6">
            {toast && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-sm text-emerald-200 flex items-center justify-between gap-4">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  {toast}
                </span>
                <button
                  type="button"
                  onClick={() => setToast('')}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Dismiss
                </button>
              </div>
            )}

            {view === 'dashboard' && profile && (
              <UserDashboard
                profile={profile}
                lostItems={lostItems}
                foundItems={foundItems}
                matches={matches}
                notifications={notifications}
                recoveries={recoveries}
                loading={loadingData}
                onReportLost={() => setView('report-lost')}
                onReportFound={() => setView('report-found')}
                onOpenAiCenter={() => setView('ai-center')}
                onStartVerification={(m) => setActiveMatchForVerify(m)}
                onConfirmHandover={async (rec, party) => {
                  await confirmRecoveryHandover(
                    rec,
                    party,
                    profile.role === 'admin',
                  );
                  setToast('Handover confirmation recorded.');
                  handleRefreshAll();
                }}
                onProfileUpdated={handleRefreshAll}
              />
            )}

            {(view === 'report-lost' || view === 'report-found') && (
              <ReportForm
                mode={view === 'report-lost' ? 'lost' : 'found'}
                categories={activeCategoryNames}
                locations={locations}
                existingLostItems={lostItems}
                existingFoundItems={foundItems}
                onCompleted={({ itemName, matchesFound, analysisMode }) => {
                  setToast(
                    `${itemName} saved (${analysisMode === 'gemini-ai' ? 'Gemini AI' : 'Heuristic Fallback'}). ${matchesFound} potential match(es) identified.`,
                  );
                  handleRefreshAll();
                  setView('dashboard');
                }}
                onCancel={() => setView('dashboard')}
              />
            )}

            {view === 'ai-center' && (
              <AiControlCenter
                aiConfigured={aiConfigured}
                lostItems={lostItems}
                foundItems={foundItems}
                matches={matches}
                activities={activities}
                locations={locations}
                onRefresh={handleRefreshAll}
                onStartVerification={(m) => setActiveMatchForVerify(m)}
              />
            )}

            {view === 'notifications' && (
              <NotificationCenter
                notifications={notifications}
                onUpdated={() => {}}
              />
            )}

            {view === 'admin' && profile?.role === 'admin' && (
              <AdminDashboard
                lostItems={lostItems}
                foundItems={foundItems}
                matches={matches}
                verifications={verifications}
                recoveries={recoveries}
                activities={activities}
                locations={locations}
                categories={categories}
                onRefresh={handleRefreshAll}
              />
            )}
          </main>
        </div>
      )}

      <AuthModal
        open={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingPostLoginView(null);
        }}
        onSuccess={(roleChoice) => {
          setRequestedRole(roleChoice);
          setView(pendingPostLoginView || 'dashboard');
          setPendingPostLoginView(null);
        }}
      />

      <VerificationModal
        match={activeMatchForVerify}
        foundItems={foundItems}
        onClose={() => setActiveMatchForVerify(null)}
        onSubmitted={() => {
          setToast('Verification answers submitted for review.');
          handleRefreshAll();
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
