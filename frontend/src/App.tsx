import React, { useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Compass,
  Cpu,
  Globe,
  Hammer,
  LayoutDashboard,
  LogIn,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  Swords,
  Terminal,
  UserCircle2,
  WifiOff,
  X,
} from 'lucide-react';
import type { ExecutionTraceResponse, LearningLevel, ProgrammingLanguage } from '@shared/types';
import { prefersReducedMotion } from '@engine/themeTokens';
import {
  apiClient,
  clearTabSessionFlag,
  detectClientPlatform,
  getAuthToken,
  getRefreshToken,
  hasActiveTabSession,
  onAuthExpired,
  setAuthToken,
  setRefreshToken,
  type AuthenticatedUser,
  type MayuraCustomizationConfig,
  type NotificationItem,
} from './services/api';
import {
  selectClosingCinematic,
  selectOpeningCinematic,
  type CinematicSequenceSpec,
} from './services/cinematicCatalog';
import {
  getClosingQuote,
  getDailyChallenge,
  getOpeningQuote,
  type RotatedQuote,
} from './services/quoteEngine';
import { GCWordmark, SectionLogo } from './components/BrandSystem';
import { Experience3DCinematic } from './components/Experience3DCinematic';
import { SectionEntrance } from './components/SectionEntrance';
import { HomeView, type AppNavView } from './components/HomeView';
import { QuestionStudioView } from './components/QuestionStudioView';
import { CodeExplorerView } from './components/CodeExplorerView';
import { MayuraChatWorkspace } from './components/MayuraChatWorkspace';
import { LearningToolsView } from './components/LearningToolsView';
import { Download3DView } from './components/Download3DView';
import { TutorDrawer } from './components/TutorDrawer';
import { AuthModal } from './components/AuthModal';
import { AuthWelcomeView } from './components/AuthWelcomeView';
import { NotificationCenter } from './components/NotificationCenter';
import { DashboardView, THEME_OPTIONS, type ThemeId } from './components/DashboardView';
import { PlaygroundView } from './components/PlaygroundView';
import { RoadmapsView } from './components/RoadmapsView';
import { InterviewStudioView } from './components/InterviewStudioView';
import { CodingBattleView } from './components/CodingBattleView';
import { OfflineManagerView } from './components/OfflineManagerView';
import { SoftwareMuseumView } from './components/SoftwareMuseumView';
import { LearnHubView } from './components/LearnHubView';
import { PracticeHubView } from './components/PracticeHubView';
import { BuildHubView } from './components/BuildHubView';

type NavView = AppNavView;
type AppRouteView = NavView | 'entrance';

const VALID_NAV_VIEWS = new Set<NavView>([
  'home',
  'learn',
  'practice',
  'build',
  'code',
  'question',
  'chat',
  'tools',
  'download',
  'dashboard',
  'playground',
  'roadmaps',
  'interview',
  'battles',
  'offline',
  'museum',
]);

function parseRouteFromHash(): { view: AppRouteView; topicId?: string } {
  if (typeof window === 'undefined') return { view: 'home' };
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return { view: 'home' };
  const [seg, ...rest] = raw.split('/');
  if (seg === 'entrance') return { view: 'entrance' };
  if (VALID_NAV_VIEWS.has(seg as NavView)) {
    const topic = rest.length ? decodeURIComponent(rest.join('/')) : undefined;
    return { view: seg as NavView, topicId: topic || undefined };
  }
  return { view: 'home' };
}

function buildHashForRoute(nextView: AppRouteView, topicId?: string): string {
  if (nextView === 'learn' && topicId) {
    return `#learn/${encodeURIComponent(topicId)}`;
  }
  return `#${nextView}`;
}

export function App() {
  const initialHash = parseRouteFromHash();
  const [view, setView] = useState<AppRouteView>(() => {
    const hasSession = Boolean((getAuthToken() || getRefreshToken()) && hasActiveTabSession());
    if (typeof window !== 'undefined' && window.location.hash) {
      return initialHash.view;
    }
    return hasSession ? 'home' : 'entrance';
  });
  const [learnTopicId, setLearnTopicId] = useState<string | undefined>(initialHash.topicId);
  const pendingPostLoginRouteRef = useRef<{ view: NavView; topicId?: string } | null>(
    initialHash.view !== 'entrance' && window.location.hash
      ? { view: initialHash.view, topicId: initialHash.topicId }
      : null
  );
  const [level, setLevel] = useState<LearningLevel>('beginner');
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => prefersReducedMotion());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPreference = () => setReducedMotion(mq.matches);
    syncPreference();
    mq.addEventListener?.('change', syncPreference);
    return () => mq.removeEventListener?.('change', syncPreference);
  }, []);
  const [themeId, setThemeId] = useState<ThemeId>(() => {
    if (typeof window === 'undefined') return 'light';
    const saved = window.localStorage.getItem('gamers-coding-theme') as ThemeId | null;
    return saved && THEME_OPTIONS.some((t) => t.id === saved) ? saved : 'light';
  });
  const themeMode: 'light' | 'dark' =
    THEME_OPTIONS.find((t) => t.id === themeId)?.isDark ? 'dark' : 'light';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Authenticated Account, Sync, Mayura Customization & Notifications
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(() =>
    Boolean(getAuthToken() || getRefreshToken())
  );
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [strictInterviewLocked, setStrictInterviewLocked] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [mayuraConfig, setMayuraConfig] = useState<MayuraCustomizationConfig>({
    accessory: 'none',
    effect: 'none',
    background: 'default',
    unlocked: ['none'],
  });
  const [playgroundInit, setPlaygroundInit] = useState<{
    programId?: string | null;
    code?: string | null;
    language?: string | null;
  }>({});

  // Shared context & persistent conversation for Mayura AI Tutor
  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorInitialPrompt, setTutorInitialPrompt] = useState<string | undefined>(undefined);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem('gamers_coding_active_conv');
  });
  const [ctxCode, setCtxCode] = useState('');
  const [ctxLang, setCtxLang] = useState<ProgrammingLanguage>('python');
  const [ctxTrace, setCtxTrace] = useState<ExecutionTraceResponse | null>(null);
  const [ctxStepIdx, setCtxStepIdx] = useState(0);
  const [ctxProblemTitle, setCtxProblemTitle] = useState<string | undefined>(undefined);
  const [ctxLessonTitle, setCtxLessonTitle] = useState<string | undefined>(undefined);

  // Dynamic 3D Closing overlay state (opt-in only; never blocks entrance or back-navigation)
  const [openingSelection] = useState(() => selectOpeningCinematic());
  const [activeCinematicSeq, setActiveCinematicSeq] = useState<CinematicSequenceSpec | null>(null);
  const [activeCinematicQuote] = useState<RotatedQuote>(() => getOpeningQuote());
  const [openingChallenge] = useState<RotatedQuote>(() => getDailyChallenge());

  const refreshNotifications = () => {
    if (!getAuthToken()) return;
    void apiClient
      .listNotifications()
      .then((res) => {
        setNotifications(res.notifications || []);
        setUnreadNotifications(res.unreadCount || 0);
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', themeMode === 'dark');
      if (themeId === 'light' || themeId === 'dark') {
        document.documentElement.removeAttribute('data-theme');
      } else {
        document.documentElement.setAttribute('data-theme', themeId);
      }
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('gamers-coding-theme', themeId);
    }
  }, [themeId, themeMode]);

  const commitHistoryRoute = (nextView: AppRouteView, topicId?: string, replace = false) => {
    try {
      const targetHash = buildHashForRoute(nextView, topicId);
      const state = { view: nextView, topicId };
      if (replace) {
        window.history.replaceState(state, '', targetHash);
      } else {
        window.history.pushState(state, '', targetHash);
      }
    } catch {
      // ignore sandbox history restriction
    }
  };

  const applyAuthenticatedUser = (
    u: AuthenticatedUser,
    targetAfterLogin?: NavView,
    preserveCurrentView = false
  ) => {
    setUser(u);
    setAuthNotice(null);
    if (u.profile?.themeId && THEME_OPTIONS.some((t) => t.id === u.profile.themeId)) {
      setThemeId(u.profile.themeId as ThemeId);
    }
    if (u.profile?.mayuraConfig) {
      setMayuraConfig(u.profile.mayuraConfig);
    }
    if (!preserveCurrentView) {
      const next =
        targetAfterLogin ||
        pendingPostLoginRouteRef.current?.view ||
        (view === 'entrance' ? 'home' : view);
      const nextTopic =
        targetAfterLogin ? learnTopicId : pendingPostLoginRouteRef.current?.topicId ?? learnTopicId;
      pendingPostLoginRouteRef.current = null;
      setLearnTopicId(nextTopic);
      setView(next);
      commitHistoryRoute(next, nextTopic);
    }
    refreshNotifications();
  };

  useEffect(() => {
    const unsubExpired = onAuthExpired(() => {
      setUser(null);
      setNotifications([]);
      setUnreadNotifications(0);
      setNotificationsOpen(false);
      setTutorOpen(false);
      setMobileMenuOpen(false);
      setStrictInterviewLocked(false);
      setAuthNotice('Your session expired or was revoked. Please sign in again.');
      setView('entrance');
      commitHistoryRoute('entrance', undefined, true);
    });

    if (typeof window !== 'undefined') {
      // Stamp initial history entry so browser Back/Forward always has valid state
      const parsed = parseRouteFromHash();
      const startView: AppRouteView =
        window.location.hash ? parsed.view : (getAuthToken() || getRefreshToken()) && hasActiveTabSession() ? 'home' : 'entrance';
      commitHistoryRoute(startView, parsed.topicId, true);

      const sp = new URLSearchParams(window.location.search);
      const ghCode = sp.get('code');
      const isGh = sp.get('github_oauth') === '1';

      if (isGh && ghCode) {
        const redirectUri = `${window.location.origin}/?github_oauth=1`;
        window.history.replaceState({}, '', window.location.pathname);
        setAuthChecking(true);

        void apiClient
          .exchangeGithubCode({
            code: ghCode,
            redirectUri,
            platform: detectClientPlatform(),
          })
          .then((res) => {
            setAuthToken(res.token);
            setRefreshToken(res.refreshToken ?? null);
            applyAuthenticatedUser(res.user, 'dashboard');
          })
          .catch((err) => {
            setAuthNotice(err instanceof Error ? err.message : 'GitHub sign in failed.');
          })
          .finally(() => setAuthChecking(false));

        return () => unsubExpired();
      }
    }

    if ((getAuthToken() || getRefreshToken()) && hasActiveTabSession()) {
      setAuthChecking(true);

      void apiClient
        .getMe()
        .then((res) => {
          // Restore exact hash route (including #entrance or nested #build/#roadmaps)
          applyAuthenticatedUser(res.user, undefined, true);
        })
        .catch(() => {
          clearTabSessionFlag();
          setAuthToken(null);
          setRefreshToken(null);
          setUser(null);
          setView('entrance');
          commitHistoryRoute('entrance', undefined, true);
        })
        .finally(() => {
          setAuthChecking(false);
        });
    } else {
      clearTabSessionFlag();
      setAuthToken(null);
      setRefreshToken(null);
      setUser(null);
      setAuthChecking(false);
    }

    return () => unsubExpired();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const handleChangeTheme = (nextTheme: ThemeId) => {
    setThemeId(nextTheme);
    void apiClient.updateTheme(nextTheme).catch(() => {});
  };

  const handleLogout = () => {
    void apiClient.logout().catch(() => {});
    setAuthToken(null);
    setRefreshToken(null);
    setUser(null);
    setNotifications([]);
    setUnreadNotifications(0);
    setNotificationsOpen(false);
    setTutorOpen(false);
    setMobileMenuOpen(false);
    setStrictInterviewLocked(false);
    pendingPostLoginRouteRef.current = null;
    setView('entrance');
    commitHistoryRoute('entrance', undefined, true);
  };

  const handleSelectConversation = (id: string | null) => {
    setActiveConversationId(id);
    if (typeof window !== 'undefined') {
      if (id) window.localStorage.setItem('gamers_coding_active_conv', id);
      else window.localStorage.removeItem('gamers_coding_active_conv');
    }
  };

  const handleStartNewChat = async () => {
    try {
      const created = await apiClient.createConversation({ title: 'New Chat' });
      handleSelectConversation(created.id);
    } catch {
      handleSelectConversation(null);
    }
    navigateWithTopic('chat');
  };

  const openTutor = (prompt?: string, lessonTitle?: string) => {
    if (strictInterviewLocked) return;
    if (lessonTitle) setCtxLessonTitle(lessonTitle);
    setTutorInitialPrompt(prompt);
    setTutorOpen(true);
  };

  useEffect(() => {
    const syncFromHistory = (ev?: PopStateEvent) => {
      if (strictInterviewLocked) return;
      const st = ev?.state as { view?: AppRouteView; topicId?: string } | null;
      const parsed = parseRouteFromHash();
      const targetView = st?.view || parsed.view;
      const targetTopic = st?.view ? st.topicId : parsed.topicId;
      setLearnTopicId(targetTopic);
      setView(targetView);
      setMobileMenuOpen(false);
    };
    const onHashChange = () => syncFromHistory();
    window.addEventListener('popstate', syncFromHistory);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('popstate', syncFromHistory);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [strictInterviewLocked]);

  const navigateWithTopic = (nextView: AppRouteView, topicId?: string) => {
    if (strictInterviewLocked && nextView !== 'interview') return;
    setLearnTopicId(topicId);
    setView(nextView);
    setMobileMenuOpen(false);
    commitHistoryRoute(nextView, topicId, false);
  };

  // Primary navigation follows LEARN · PRACTICE · BUILD · SOFTWARE MUSEUM + Dashboard.
  const navItems: Array<{ id: NavView; label: string; icon: React.ReactNode }> = [
    { id: 'learn', label: 'Learn', icon: <BookOpen className="h-3.5 w-3.5" /> },
    { id: 'practice', label: 'Practice', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
    { id: 'build', label: 'Build', icon: <Hammer className="h-3.5 w-3.5" /> },
    { id: 'museum', label: 'Software Museum', icon: <Cpu className="h-3.5 w-3.5" /> },
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
  ];

  const studioQuickItems: Array<{ id: NavView; label: string; icon: React.ReactNode }> = [
    { id: 'question', label: 'Question Studio', icon: <SectionLogo section="challenges" variant="glyph" size={16} /> },
    { id: 'code', label: 'Code Tracer', icon: <SectionLogo section="code_studio" variant="glyph" size={16} /> },
    { id: 'roadmaps', label: 'Roadmaps', icon: <Compass className="h-3.5 w-3.5" /> },
    { id: 'playground', label: 'Playground', icon: <Terminal className="h-3.5 w-3.5" /> },
    { id: 'interview', label: 'Interview Studio', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
    { id: 'battles', label: 'Coding Battles', icon: <Swords className="h-3.5 w-3.5" /> },
    { id: 'chat', label: 'AI Mentor Chats', icon: <SectionLogo section="chat" variant="glyph" size={16} /> },
    { id: 'tools', label: 'Notes & Glossary', icon: <SectionLogo section="notes" variant="glyph" size={16} /> },
    { id: 'offline', label: 'Offline Packs', icon: <WifiOff className="h-3.5 w-3.5" /> },
    { id: 'download', label: 'Installers', icon: <SectionLogo section="projects" variant="glyph" size={16} /> },
  ];

  const activeExecutionSummary = ctxTrace
    ? {
        success: ctxTrace.success,
        language: ctxTrace.language,
        totalSteps: ctxTrace.totalSteps,
        stdout: ctxTrace.events[ctxTrace.events.length - 1]?.stdout || [],
        error: ctxTrace.error,
      }
    : null;

  if (authChecking) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--bg-canvas)] px-4 text-[var(--ink-primary)]">
          <GCWordmark />
          <div className="text-sm font-medium text-[var(--ink-secondary)]">
            Restoring your authenticated session&hellip;
          </div>
        </div>
        {activeCinematicSeq && (
          <Experience3DCinematic
            sequence={activeCinematicSeq}
            quote={activeCinematicQuote}
            dailyChallenge={activeCinematicSeq.mode === 'opening' ? openingChallenge : null}
            isFirstVisit={openingSelection.isFirstVisit}
            reducedMotion={reducedMotion}
            onClose={() => setActiveCinematicSeq(null)}
          />
        )}
      </MotionConfig>
    );
  }

  if (!user || view === 'entrance') {
    return (
      <MotionConfig reducedMotion="user">
        <AuthWelcomeView
          reducedMotion={reducedMotion}
          authNotice={authNotice}
          signedInUser={user}
          onAuthenticated={(u) => applyAuthenticatedUser(u)}
          onResumeStudio={(dest) => navigateWithTopic(dest || 'home')}
          onSignOut={handleLogout}
        />
        {activeCinematicSeq && (
          <Experience3DCinematic
            sequence={activeCinematicSeq}
            quote={activeCinematicQuote}
            dailyChallenge={activeCinematicSeq.mode === 'opening' ? openingChallenge : null}
            isFirstVisit={openingSelection.isFirstVisit}
            reducedMotion={reducedMotion}
            onClose={() => setActiveCinematicSeq(null)}
          />
        )}
      </MotionConfig>
    );
  }

  // Contextual return bar + SectionEntrance viewKey for visible route transitions
  const returnMeta: Record<Exclude<NavView, 'home'>, { parent: NavView; parentLabel: string; currentLabel: string }> = {
    learn: { parent: 'home', parentLabel: 'Studio Home', currentLabel: 'Learn Studio' },
    practice: { parent: 'home', parentLabel: 'Studio Home', currentLabel: 'Practice Floor' },
    build: { parent: 'home', parentLabel: 'Studio Home', currentLabel: 'Build Workbench' },
    museum: { parent: 'home', parentLabel: 'Studio Home', currentLabel: 'Software Museum' },
    dashboard: { parent: 'home', parentLabel: 'Studio Home', currentLabel: 'Account Dashboard' },
    download: { parent: 'home', parentLabel: 'Studio Home', currentLabel: 'Desktop & Android Releases' },
    code: { parent: 'learn', parentLabel: 'Learn Studio', currentLabel: 'Code Time Machine' },
    roadmaps: { parent: 'learn', parentLabel: 'Learn Studio', currentLabel: 'Learning Roadmaps' },
    tools: { parent: 'learn', parentLabel: 'Learn Studio', currentLabel: 'Notes, Bookmarks & Glossary' },
    chat: { parent: 'learn', parentLabel: 'Learn Studio', currentLabel: 'AI Mentor Chat' },
    question: { parent: 'practice', parentLabel: 'Practice Floor', currentLabel: 'Question Studio' },
    interview: { parent: 'practice', parentLabel: 'Practice Floor', currentLabel: 'Interview Room' },
    battles: { parent: 'practice', parentLabel: 'Practice Floor', currentLabel: 'Coding Battles' },
    playground: { parent: 'build', parentLabel: 'Build Workbench', currentLabel: 'Code Playground' },
    offline: { parent: 'build', parentLabel: 'Build Workbench', currentLabel: 'Offline Packs' },
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Simple, Calm Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 pt-[env(safe-area-inset-top)] backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <button
            type="button"
            disabled={strictInterviewLocked}
            onClick={() => navigateWithTopic('home')}
            className="flex items-center text-left focus:outline-none disabled:cursor-default"
          >
            <GCWordmark />
          </button>

          {/* Desktop Navigation — locked during Strict Interview Mode */}
          {strictInterviewLocked ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] px-3 py-1.5 text-xs font-bold text-[#92400E] dark:bg-[#451A03]/40 dark:text-[#FDE68A]">
              Strict Interview Mode Active — Other Platform Sections Locked
            </div>
          ) : (
            <nav className="hidden items-center gap-1 xl:flex">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateWithTopic(item.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                    view === item.id
                      ? 'bg-[#DC415F] text-white shadow-2xs'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </nav>
          )}

          {/* Right Controls: New Chat, Level (inside workspaces), Motion, Theme */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {!strictInterviewLocked && (
              <>
                <button
                  type="button"
                  onClick={() => void handleStartNewChat()}
                  aria-label="New Chat"
                  title="New Chat"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] px-3 py-2 text-xs font-bold text-white shadow-2xs hover:bg-[#DC415F] dark:bg-[#27272A] dark:hover:bg-[#DC415F]"
                >
                  <SectionLogo section="chat" variant="glyph" size={16} />
                  <span className="hidden 2xl:inline">New Chat</span>
                </button>

                {view !== 'home' && (
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value as LearningLevel)}
                    aria-label="Learning level"
                    className="hidden xl:block rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setNotificationsOpen(true)}
                  aria-label="Open notifications"
                  title="Notifications"
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)] hover:text-[#DC415F]"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC415F] px-1 text-[9px] font-bold text-white">
                      {unreadNotifications > 9 ? '9+' : unreadNotifications}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => (user ? navigateWithTopic('dashboard') : setAuthModalOpen(true))}
                  aria-label={user ? 'Open account dashboard' : 'Sign in'}
                  title={user ? `Signed in as ${user.fullName}` : 'Sign in or register'}
                  className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#DC415F]"
                >
                  {user ? <UserCircle2 className="h-4 w-4 text-[#DC415F]" /> : <LogIn className="h-3.5 w-3.5 text-[#DC415F]" />}
                  <span className="hidden 2xl:inline max-w-[90px] truncate">{user ? user.fullName : 'Sign In'}</span>
                </button>
              </>
            )}

            <button
              type="button"
              disabled={strictInterviewLocked}
              onClick={() => navigateWithTopic('entrance')}
              data-testid="nav-entrance-btn"
              title="Return to Dotted Globe Entrance"
              aria-label="Return to Entrance"
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[#DC415F] hover:text-[#DC415F] disabled:opacity-40"
            >
              <Globe className="h-3.5 w-3.5" />
              <span className="hidden 2xl:inline">Entrance</span>
            </button>

            <button
              type="button"
              onClick={() => handleChangeTheme(themeMode === 'dark' ? 'light' : 'dark')}
              title={themeMode === 'dark' ? 'Light theme' : 'Dark theme'}
              aria-label="Toggle theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]"
            >
              {themeMode === 'dark' ? <Sun className="h-4 w-4 text-[#FBBF24]" /> : <Moon className="h-4 w-4" />}
            </button>

            {!strictInterviewLocked && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen((o) => !o)}
                aria-label="Toggle navigation menu"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] xl:hidden"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>

        {/* Mobile Drawer Nav */}
        {mobileMenuOpen && !strictInterviewLocked && (
          <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 space-y-2 xl:hidden">
            <div className="flex flex-col gap-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateWithTopic(item.id)}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${
                    view === item.id
                      ? 'bg-[#DC415F] text-white'
                      : 'text-[var(--ink-primary)] hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setView('chat');
                  setMobileMenuOpen(false);
                }}
                className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${
                  view === 'chat'
                    ? 'bg-[#DC415F] text-white'
                    : 'text-[var(--ink-primary)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                <SectionLogo section="chat" variant="glyph" size={16} />
                AI Mentor Chats
              </button>
              {studioQuickItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateWithTopic(item.id)}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${
                    view === item.id
                      ? 'bg-[#DC415F] text-white'
                      : 'text-[var(--ink-primary)] hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
              {!user && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAuthModalOpen(true);
                  }}
                  className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-[#0F766E] hover:bg-[var(--bg-muted)]"
                >
                  <LogIn className="h-4 w-4" />
                  Sign In / Create Account
                </button>
              )}
            </div>
            <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2">
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as LearningLevel)}
                className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 py-2 text-xs font-semibold text-[var(--ink-primary)]"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
              <button
                type="button"
                onClick={() => navigateWithTopic('entrance')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-2 text-xs font-semibold text-[#DC415F]"
              >
                <Globe className="h-3.5 w-3.5" />
                Entrance
              </button>
            </div>
          </div>
        )}

        {/* Secondary Desktop Studio Strip (Roadmaps, Playground, Interview, Battles, Offline, Dashboard) */}
        {!strictInterviewLocked && (
        <div className="hidden border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 lg:block">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-1.5 px-6 py-1.5">
            {studioQuickItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateWithTopic(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  view === item.id
                    ? 'bg-[#DC415F] text-white'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
        </div>
        )}
      </header>

      {/* Main Content with Unique Section Entrances */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {view !== 'home' && !strictInterviewLocked && (
          <div
            data-testid="hub-return-bar"
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs shadow-xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="hub-return-btn"
                onClick={() => navigateWithTopic(returnMeta[view].parent)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DC415F]/35 bg-[#DC415F]/10 px-3 py-1.5 font-semibold text-[#B82E49] hover:bg-[#DC415F] hover:text-white transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to {returnMeta[view].parentLabel}
              </button>
              <span className="text-[var(--ink-secondary)]">/</span>
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--ink-primary)]">
                {returnMeta[view].currentLabel}
              </span>
            </div>
            {returnMeta[view].parent !== 'home' && (
              <button
                type="button"
                data-testid="hub-return-home-btn"
                onClick={() => navigateWithTopic('home')}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--ink-primary)]"
              >
                Studio Home
              </button>
            )}
          </div>
        )}

        {view === 'home' && (
          <HomeView
            reducedMotion={reducedMotion}
            mayuraConfig={mayuraConfig}
            onNavigate={navigateWithTopic}
            onNewChat={() => void handleStartNewChat()}
          />
        )}

        {view === 'learn' && (
          <SectionEntrance kind="door" viewKey={view} reducedMotion={reducedMotion}>
            <LearnHubView
              level={level}
              reducedMotion={reducedMotion}
              themeMode={themeMode}
              initialTopicId={learnTopicId}
              initialTab={learnTopicId ? 'topics' : 'roadmaps'}
              onOpenTutor={(q, lTitle) => openTutor(q, lTitle)}
              onOpenInPlayground={(codeStr, langStr) => {
                setPlaygroundInit({ code: codeStr, language: langStr });
                navigateWithTopic('build');
              }}
              onRefreshNotifications={refreshNotifications}
              onStepContextChange={(c, lang, tr, idx, lTitle) => {
                setCtxCode(c);
                setCtxLang(lang);
                setCtxTrace(tr);
                setCtxStepIdx(idx);
                setCtxLessonTitle(lTitle);
              }}
            />
          </SectionEntrance>
        )}

        {view === 'practice' && (
          <SectionEntrance kind="question_paper" viewKey={view} reducedMotion={reducedMotion}>
            <PracticeHubView
              level={level}
              reducedMotion={reducedMotion}
              themeMode={themeMode}
              myUserId={user.id}
              onStrictChange={(locked) => {
                setStrictInterviewLocked(locked);
                if (locked) {
                  setTutorOpen(false);
                  setNotificationsOpen(false);
                  setMobileMenuOpen(false);
                }
              }}
              onRefreshNotifications={refreshNotifications}
              onOpenTutor={(q) => openTutor(q)}
              onOpenTracer={(c, lang) => {
                setCtxCode(c);
                setCtxLang(lang);
                navigateWithTopic('code');
              }}
              onOpenRoadmaps={() => navigateWithTopic('roadmaps')}
              onStepContextChange={(c, lang, tr, idx, title) => {
                setCtxCode(c);
                setCtxLang(lang);
                setCtxTrace(tr);
                setCtxStepIdx(idx);
                setCtxProblemTitle(title);
              }}
            />
          </SectionEntrance>
        )}

        {view === 'build' && (
          <SectionEntrance kind="code_window" viewKey={view} reducedMotion={reducedMotion}>
            <BuildHubView
              reducedMotion={reducedMotion}
              themeMode={themeMode}
              initialProgramId={playgroundInit.programId}
              initialCode={playgroundInit.code}
              initialLanguage={playgroundInit.language}
              onRefreshNotifications={refreshNotifications}
            />
          </SectionEntrance>
        )}

        {view === 'code' && (
          <SectionEntrance kind="code_window" viewKey={view} reducedMotion={reducedMotion}>
            <CodeExplorerView
              level={level}
              reducedMotion={reducedMotion}
              themeMode={themeMode}
              initialCode={ctxCode || undefined}
              initialLanguage={ctxLang}
              onOpenTutor={(q) => openTutor(q)}
              onStepContextChange={(c, lang, tr, idx) => {
                setCtxCode(c);
                setCtxLang(lang);
                setCtxTrace(tr);
                setCtxStepIdx(idx);
              }}
            />
          </SectionEntrance>
        )}

        {view === 'question' && (
          <SectionEntrance kind="question_paper" viewKey={view} reducedMotion={reducedMotion}>
            <QuestionStudioView
              level={level}
              reducedMotion={reducedMotion}
              themeMode={themeMode}
              onOpenTutor={(q) => openTutor(q)}
              onStepContextChange={(c, lang, tr, idx, title) => {
                setCtxCode(c);
                setCtxLang(lang);
                setCtxTrace(tr);
                setCtxStepIdx(idx);
                setCtxProblemTitle(title);
              }}
            />
          </SectionEntrance>
        )}

        {view === 'chat' && (
          <SectionEntrance kind="chat_space" viewKey={view} reducedMotion={reducedMotion}>
            <MayuraChatWorkspace
              level={level}
              reducedMotion={reducedMotion}
              code={ctxCode}
              language={ctxLang}
              currentStep={ctxTrace?.events[ctxStepIdx] || null}
              executionSummary={activeExecutionSummary}
              problemTitle={ctxProblemTitle}
              lessonTitle={ctxLessonTitle}
              activeConversationId={activeConversationId}
              onSelectConversation={handleSelectConversation}
            />
          </SectionEntrance>
        )}

        {view === 'tools' && (
          <SectionEntrance kind="notebook" viewKey={view} reducedMotion={reducedMotion}>
            <LearningToolsView
              reducedMotion={reducedMotion}
              onOpenLesson={(topicId) => navigateWithTopic('learn', topicId)}
              onOpenTutor={(q, lTitle) => openTutor(q, lTitle)}
            />
          </SectionEntrance>
        )}

        {view === 'download' && (
          <SectionEntrance kind="door" viewKey={view} reducedMotion={reducedMotion}>
            <Download3DView
              reducedMotion={reducedMotion}
              onUseWeb={() => navigateWithTopic('home')}
            />
          </SectionEntrance>
        )}

        {view === 'dashboard' && (
          <SectionEntrance kind="notebook" viewKey={view} reducedMotion={reducedMotion}>
            <DashboardView
              reducedMotion={reducedMotion}
              user={user}
              themeId={themeId}
              mayuraConfig={mayuraConfig}
              onChangeTheme={handleChangeTheme}
              onChangeMayuraConfig={setMayuraConfig}
              onOpenAuth={() => setAuthModalOpen(true)}
              onLogout={handleLogout}
              onUserUpdated={applyAuthenticatedUser}
              onNavigateView={(v) => navigateWithTopic(v as NavView)}
              onOpenProgramInPlayground={(programId) => {
                setPlaygroundInit({ programId });
                navigateWithTopic('playground');
              }}
            />
          </SectionEntrance>
        )}

        {view === 'playground' && (
          <SectionEntrance kind="code_window" viewKey={view} reducedMotion={reducedMotion}>
            <PlaygroundView
              reducedMotion={reducedMotion}
              themeMode={themeMode}
              initialProgramId={playgroundInit.programId}
              initialCode={playgroundInit.code}
              initialLanguage={playgroundInit.language}
              onRefreshNotifications={refreshNotifications}
            />
          </SectionEntrance>
        )}

        {view === 'roadmaps' && (
          <SectionEntrance kind="door" viewKey={view} reducedMotion={reducedMotion}>
            <RoadmapsView
              reducedMotion={reducedMotion}
              onOpenInPlayground={(codeStr, langStr) => {
                setPlaygroundInit({ code: codeStr, language: langStr });
                navigateWithTopic('playground');
              }}
              onRefreshNotifications={refreshNotifications}
            />
          </SectionEntrance>
        )}

        {view === 'interview' && (
          <SectionEntrance kind="question_paper" viewKey={view} reducedMotion={reducedMotion}>
            <InterviewStudioView
              reducedMotion={reducedMotion}
              themeMode={themeMode}
              myUserId={user.id}
              onStrictChange={(locked) => {
                setStrictInterviewLocked(locked);
                if (locked) {
                  setTutorOpen(false);
                  setNotificationsOpen(false);
                  setMobileMenuOpen(false);
                }
              }}
              onRefreshNotifications={refreshNotifications}
            />
          </SectionEntrance>
        )}

        {view === 'battles' && (
          <SectionEntrance kind="code_window" viewKey={view} reducedMotion={reducedMotion}>
            <CodingBattleView
              reducedMotion={reducedMotion}
              themeMode={themeMode}
              onRefreshNotifications={refreshNotifications}
              onOpenTracer={(c, lang) => {
                setCtxCode(c);
                setCtxLang(lang);
                navigateWithTopic('code');
              }}
              onOpenRoadmaps={() => navigateWithTopic('roadmaps')}
            />
          </SectionEntrance>
        )}

        {view === 'offline' && (
          <SectionEntrance kind="notebook" viewKey={view} reducedMotion={reducedMotion}>
            <OfflineManagerView reducedMotion={reducedMotion} />
          </SectionEntrance>
        )}

        {view === 'museum' && (
          <SectionEntrance kind="museum" viewKey={view} reducedMotion={reducedMotion}>
            <SoftwareMuseumView reducedMotion={reducedMotion} />
          </SectionEntrance>
        )}
      </main>

      <AuthModal
        isOpen={authModalOpen}
        reducedMotion={reducedMotion}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={applyAuthenticatedUser}
      />

      <NotificationCenter
        isOpen={notificationsOpen}
        reducedMotion={reducedMotion}
        notifications={notifications}
        unreadCount={unreadNotifications}
        onClose={() => setNotificationsOpen(false)}
        onMarkRead={(id) => {
          void apiClient.markNotificationRead(id).then(refreshNotifications);
        }}
        onMarkAllRead={() => {
          void apiClient.markAllNotificationsRead().then(refreshNotifications);
        }}
        onNavigateView={(v) => navigateWithTopic(v as NavView)}
      />

      {/* Contextual Slide-Over Mayura AI Tutor Drawer */}
      <TutorDrawer
        isOpen={tutorOpen}
        onClose={() => setTutorOpen(false)}
        level={level}
        code={ctxCode}
        language={ctxLang}
        currentStep={ctxTrace?.events[ctxStepIdx] || null}
        executionSummary={activeExecutionSummary}
        problemTitle={ctxProblemTitle}
        lessonTitle={ctxLessonTitle}
        initialPrompt={tutorInitialPrompt}
        activeConversationId={activeConversationId}
        onSelectConversation={handleSelectConversation}
      />

      {activeCinematicSeq && (
        <Experience3DCinematic
          sequence={activeCinematicSeq}
          quote={activeCinematicQuote}
          dailyChallenge={activeCinematicSeq.mode === 'opening' ? openingChallenge : null}
          isFirstVisit={openingSelection.isFirstVisit}
          reducedMotion={reducedMotion}
          onClose={() => setActiveCinematicSeq(null)}
        />
      )}
    </div>
    </MotionConfig>
  );
}

export default App;
