import React, { useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { cinematicAudio } from '@engine/cinematicAudio';
import { soundEngine } from '@engine/soundEngine';
import {
  Bell,
  Compass,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  Swords,
  Terminal,
  UserCircle2,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import type { ExecutionTraceResponse, LearningLevel, ProgrammingLanguage } from '@shared/types';
import { prefersReducedMotion } from '@engine/themeTokens';
import {
  apiClient,
  detectClientPlatform,
  getAuthToken,
  getRefreshToken,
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
import { LearnAnythingView } from './components/LearnAnythingView';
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

type NavView = AppNavView;

export function App() {
  const [view, setView] = useState<NavView>('home');
  const [learnTopicId, setLearnTopicId] = useState<string | undefined>(undefined);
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

  // Dynamic 3D Opening & Closing Cinematics + Rotating Quotes
  const [openingSelection] = useState(() => selectOpeningCinematic());
  const [activeCinematicSeq, setActiveCinematicSeq] = useState<CinematicSequenceSpec | null>(
    () => openingSelection.sequence
  );
  const [activeCinematicQuote, setActiveCinematicQuote] = useState<RotatedQuote>(() => getOpeningQuote());
  const [openingChallenge] = useState<RotatedQuote>(() => getDailyChallenge());
  const [audioMuted, setAudioMuted] = useState<boolean>(() => cinematicAudio.isMuted());

  const handleToggleAudioMute = () => {
    const nextMuted = !audioMuted;
    cinematicAudio.setMuted(nextMuted);
    soundEngine.setMuted(nextMuted);
    setAudioMuted(nextMuted);
    if (!nextMuted) {
      cinematicAudio.unlockOnUserGesture();
    }
  };

  const openClosingCinematic = () => {
    cinematicAudio.unlockOnUserGesture();
    cinematicAudio.beginClosingSequence();
    setActiveCinematicSeq(selectClosingCinematic());
    setActiveCinematicQuote(getClosingQuote());
    setMobileMenuOpen(false);
  };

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

  const applyAuthenticatedUser = (u: AuthenticatedUser, redirectToDashboard = false) => {
    setUser(u);
    setAuthNotice(null);
    if (u.profile?.themeId && THEME_OPTIONS.some((t) => t.id === u.profile.themeId)) {
      setThemeId(u.profile.themeId as ThemeId);
    }
    if (u.profile?.mayuraConfig) {
      setMayuraConfig(u.profile.mayuraConfig);
    }
    if (redirectToDashboard) {
      setView('dashboard');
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
      setView('home');
    });

    if (typeof window !== 'undefined') {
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
            applyAuthenticatedUser(res.user, true);
          })
          .catch((err) => {
            setAuthNotice(err instanceof Error ? err.message : 'GitHub sign in failed.');
          })
          .finally(() => setAuthChecking(false));

        return () => unsubExpired();
      }
    }

    if (getAuthToken() || getRefreshToken()) {
      setAuthChecking(true);

      void apiClient.logout().catch(() => {}).finally(() => {
        setAuthToken(null);
        setRefreshToken(null);
        setUser(null);
        setAuthChecking(false);
      });
    } else {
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
    setView('home');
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
    setView('chat');
    setMobileMenuOpen(false);
  };

  const openTutor = (prompt?: string, lessonTitle?: string) => {
    if (strictInterviewLocked) return;
    if (lessonTitle) setCtxLessonTitle(lessonTitle);
    setTutorInitialPrompt(prompt);
    setTutorOpen(true);
  };

  const navigateWithTopic = (nextView: NavView, topicId?: string) => {
    if (strictInterviewLocked && nextView !== 'interview') return;
    setLearnTopicId(topicId);
    setView(nextView);
    setMobileMenuOpen(false);
  };

  // Primary navigation follows the product hierarchy. All major features are
  // reachable directly, including Interview Studio and Software Museum.
  const navItems: Array<{ id: NavView; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
    { id: 'question', label: 'Understand Your Question', icon: <SectionLogo section="challenges" variant="glyph" size={16} /> },
    { id: 'code', label: 'Understand Your Code', icon: <SectionLogo section="code_studio" variant="glyph" size={16} /> },
    { id: 'learn', label: 'Learn Anything', icon: <SectionLogo section="learn" variant="glyph" size={16} /> },
    { id: 'interview', label: 'Interview Studio', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
    { id: 'museum', label: 'Software Museum', icon: <Compass className="h-3.5 w-3.5" /> },
  ];

  const studioQuickItems: Array<{ id: NavView; label: string; icon: React.ReactNode }> = [
    { id: 'chat', label: 'Saved Learning / History', icon: <SectionLogo section="chat" variant="glyph" size={16} /> },
    { id: 'dashboard', label: 'Profile & Settings', icon: <UserCircle2 className="h-3.5 w-3.5" /> },
    { id: 'tools', label: 'Notes & Glossary', icon: <SectionLogo section="notes" variant="glyph" size={16} /> },
    { id: 'playground', label: 'Visual Coding Studio', icon: <Terminal className="h-3.5 w-3.5" /> },
    { id: 'roadmaps', label: 'Roadmaps', icon: <Compass className="h-3.5 w-3.5" /> },
    { id: 'battles', label: 'Coding Battles', icon: <Swords className="h-3.5 w-3.5" /> },
    { id: 'offline', label: 'Offline Packs', icon: <WifiOff className="h-3.5 w-3.5" /> },
    { id: 'download', label: 'Get App', icon: <SectionLogo section="projects" variant="glyph" size={16} /> },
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

  if (!user) {
    return (
      <MotionConfig reducedMotion="user">
        <AuthWelcomeView
          reducedMotion={reducedMotion}
          authNotice={authNotice}
          onAuthenticated={(u) => applyAuthenticatedUser(u, true)}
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

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Simple, Calm Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-xs">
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
            <nav className="hidden items-center gap-1 lg:flex">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateWithTopic(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                    view === item.id
                      ? 'bg-[#0D9488] text-white'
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
          <div className="flex items-center gap-2">
            {!strictInterviewLocked && (
              <>
                <button
                  type="button"
                  onClick={() => void handleStartNewChat()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-bold text-white shadow-2xs hover:bg-[#115E59]"
                >
                  <SectionLogo section="chat" variant="glyph" size={16} />
                  <span className="hidden sm:inline">New Chat</span>
                </button>

                {view !== 'home' && (
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value as LearningLevel)}
                    aria-label="Learning level"
                    className="hidden sm:block rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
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
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)] hover:text-[#0F766E]"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0F766E] px-1 text-[9px] font-bold text-white">
                      {unreadNotifications > 9 ? '9+' : unreadNotifications}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => (user ? navigateWithTopic('dashboard') : setAuthModalOpen(true))}
                  aria-label={user ? 'Open account dashboard' : 'Sign in'}
                  title={user ? `Signed in as ${user.fullName}` : 'Sign in or register'}
                  className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#0F766E]"
                >
                  {user ? <UserCircle2 className="h-4 w-4 text-[#0F766E]" /> : <LogIn className="h-3.5 w-3.5 text-[#0F766E]" />}
                  <span className="hidden xl:inline max-w-[90px] truncate">{user ? user.fullName : 'Sign In'}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={openClosingCinematic}
              title="Exit Session"
              aria-label="Exit Session"
              className="hidden sm:inline-flex h-9 items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[#0F766E]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Exit</span>
            </button>

            <button
              type="button"
              onClick={handleToggleAudioMute}
              data-testid="audio-mute-toggle"
              title={audioMuted ? 'Unmute audio' : 'Mute audio'}
              aria-label={audioMuted ? 'Unmute audio' : 'Mute audio'}
              aria-pressed={audioMuted}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)] hover:text-[#0F766E]"
            >
              {audioMuted ? <VolumeX className="h-4 w-4 text-[var(--ink-secondary)]" /> : <Volume2 className="h-4 w-4 text-[#0D9488]" />}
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
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] lg:hidden"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>

        {/* Mobile Drawer Nav */}
        {mobileMenuOpen && !strictInterviewLocked && (
          <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 space-y-2 lg:hidden">
            <div className="flex flex-col gap-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateWithTopic(item.id)}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${
                    view === item.id
                      ? 'bg-[#0D9488] text-white'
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
                    ? 'bg-[#0D9488] text-white'
                    : 'text-[var(--ink-primary)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                <SectionLogo section="chat" variant="glyph" size={16} />
                Mayura Chat History
              </button>
              {studioQuickItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateWithTopic(item.id)}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${
                    view === item.id
                      ? 'bg-[#0D9488] text-white'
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
                onClick={openClosingCinematic}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-2 text-xs font-semibold text-[#0F766E]"
              >
                Exit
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
                    ? 'bg-[#0F766E] text-white'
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
        {view === 'home' && (
          <HomeView
            reducedMotion={reducedMotion}
            mayuraConfig={mayuraConfig}
            onNavigate={navigateWithTopic}
            onNewChat={() => void handleStartNewChat()}
          />
        )}

        {view === 'learn' && (
          <SectionEntrance kind="door" reducedMotion={reducedMotion}>
            <LearnAnythingView
              level={level}
              reducedMotion={reducedMotion}
              themeMode={themeMode}
              initialTopicId={learnTopicId}
              onOpenTutor={(q, lTitle) => openTutor(q, lTitle)}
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

        {view === 'code' && (
          <SectionEntrance kind="code_window" reducedMotion={reducedMotion}>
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
          <SectionEntrance kind="question_paper" reducedMotion={reducedMotion}>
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
          <SectionEntrance kind="chat_space" reducedMotion={reducedMotion}>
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
          <SectionEntrance kind="notebook" reducedMotion={reducedMotion}>
            <LearningToolsView
              reducedMotion={reducedMotion}
              onOpenLesson={(topicId) => navigateWithTopic('learn', topicId)}
              onOpenTutor={(q, lTitle) => openTutor(q, lTitle)}
            />
          </SectionEntrance>
        )}

        {view === 'download' && (
          <SectionEntrance kind="door" reducedMotion={reducedMotion}>
            <Download3DView
              reducedMotion={reducedMotion}
              onUseWeb={() => navigateWithTopic('home')}
            />
          </SectionEntrance>
        )}

        {view === 'dashboard' && (
          <SectionEntrance kind="notebook" reducedMotion={reducedMotion}>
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
          <SectionEntrance kind="code_window" reducedMotion={reducedMotion}>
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
          <SectionEntrance kind="door" reducedMotion={reducedMotion}>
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
          <SectionEntrance kind="question_paper" reducedMotion={reducedMotion}>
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
          <SectionEntrance kind="code_window" reducedMotion={reducedMotion}>
            <CodingBattleView
              reducedMotion={reducedMotion}
              themeMode={themeMode}
              onRefreshNotifications={refreshNotifications}
            />
          </SectionEntrance>
        )}

        {view === 'offline' && (
          <SectionEntrance kind="notebook" reducedMotion={reducedMotion}>
            <OfflineManagerView />
          </SectionEntrance>
        )}

        {view === 'museum' && (
          <SectionEntrance kind="museum" reducedMotion={reducedMotion}>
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
