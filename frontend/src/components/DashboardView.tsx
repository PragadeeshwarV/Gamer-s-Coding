import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  Code2,
  LogIn,
  LogOut,
  MessageSquarePlus,
  Palette,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Star,
  Swords,
  Trophy,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import {
  apiClient,
  type AuthenticatedUser,
  type DashboardSummary,
  type FeedbackItem,
  type MayuraCustomizationConfig,
} from '../services/api';
import { MayuraMascot } from './MayuraMascot';
import { MiniStudioHeader3D } from './scene3d/AnimeStudioScenes';

export type ThemeId = 'light' | 'dark' | 'monokai' | 'dracula' | 'nord' | 'solarized' | 'oceanic';

export const THEME_OPTIONS: Array<{ id: ThemeId; label: string; swatch: string; isDark: boolean }> = [
  { id: 'light', label: 'Warm Parchment', swatch: '#FAF8F5', isDark: false },
  { id: 'dark', label: 'Studio Night', swatch: '#0B0F17', isDark: true },
  { id: 'monokai', label: 'Monokai Code', swatch: '#272822', isDark: true },
  { id: 'dracula', label: 'Dracula Violet', swatch: '#282A36', isDark: true },
  { id: 'nord', label: 'Nordic Slate', swatch: '#2E3440', isDark: true },
  { id: 'solarized', label: 'Solarized Cream', swatch: '#FDF6E3', isDark: false },
  { id: 'oceanic', label: 'Oceanic Teal', swatch: '#102030', isDark: true },
];

interface Props {
  reducedMotion: boolean;
  user: AuthenticatedUser | null;
  themeId: ThemeId;
  mayuraConfig: MayuraCustomizationConfig;
  onChangeTheme: (tid: ThemeId) => void;
  onChangeMayuraConfig: (cfg: MayuraCustomizationConfig) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onUserUpdated: (u: AuthenticatedUser) => void;
  onNavigateView: (view: string) => void;
  onOpenProgramInPlayground: (programId: string) => void;
}

export const DashboardView: React.FC<Props> = ({
  reducedMotion,
  user,
  themeId,
  mayuraConfig,
  onChangeTheme,
  onChangeMayuraConfig,
  onOpenAuth,
  onLogout,
  onUserUpdated,
  onNavigateView,
  onOpenProgramInPlayground,
}) => {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [feedbackList, setFeedbackList] = useState<FeedbackItem[]>([]);
  const [sessions, setSessions] = useState<Array<{ id: string; platform: string; deviceLabel: string; current: boolean; createdAt: string | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Profile editor fields
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [education, setEducation] = useState(user?.profile.education || '');
  const [skillsText, setSkillsText] = useState((user?.profile.skills || []).join(', '));
  const [interestsText, setInterestsText] = useState((user?.profile.careerInterests || []).join(', '));
  const [bio, setBio] = useState(user?.profile.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Feedback form
  const [fbCategory, setFbCategory] = useState<'app' | 'lesson' | 'mayura' | 'interview' | 'bug' | 'feature'>('app');
  const [fbRating, setFbRating] = useState(5);
  const [fbTitle, setFbTitle] = useState('');
  const [fbComment, setFbComment] = useState('');

  // Local offline cache size indicator
  const [offlinePacksCount, setOfflinePacksCount] = useState(0);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [dash, fb] = await Promise.all([apiClient.getDashboard(), apiClient.listFeedback()]);
      setSummary(dash);
      setFeedbackList(fb.feedback || []);
      if (dash.user) {
        setFullName(dash.user.fullName);
        setEducation(dash.user.profile.education);
        setSkillsText((dash.user.profile.skills || []).join(', '));
        setInterestsText((dash.user.profile.careerInterests || []).join(', '));
        setBio(dash.user.profile.bio);
        const sess = await apiClient.listAuthSessions().catch(() => ({ sessions: [] }));
        setSessions(sess.sessions || []);
      }
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem('gamers_coding_offline_packs_v1');
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          setOfflinePacksCount(Object.keys(parsed).length);
        }
      }
    } catch {
      // ignore offline load error cleanly
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [user?.id]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    setSavingProfile(true);
    try {
      const res = await apiClient.updateProfile({
        fullName: fullName.trim() || user.fullName,
        education: education.trim(),
        bio: bio.trim(),
        skills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
        careerInterests: interestsText.split(',').map((s) => s.trim()).filter(Boolean),
      });
      onUserUpdated(res.user);
      setStatusBanner('Profile saved and synchronized across platforms.');
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleEquipMayura = async (slot: 'accessory' | 'effect' | 'background', itemId: string) => {
    try {
      const res = await apiClient.updateMayuraCustomization({ [slot]: itemId });
      onChangeMayuraConfig(res.mayuraConfig);
      setStatusBanner(`Updated AI Mentor ${slot} preset.`);
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Unlock this achievement first.');
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbTitle.trim() || !fbComment.trim()) return;
    try {
      const saved = await apiClient.submitFeedback({
        category: fbCategory,
        rating: fbRating,
        title: fbTitle,
        comment: fbComment,
      });
      setFeedbackList((prev) => [saved, ...prev]);
      setFbTitle('');
      setFbComment('');
      setStatusBanner('Review / feedback saved permanently.');
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Failed to save feedback.');
    }
  };

  const unlockedSet = new Set(summary?.achievements.unlockedMayuraItems || ['none']);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Studio Account Control Surface */}
      <MiniStudioHeader3D
        kind="control"
        kicker="ACCOUNT & STUDIO CONTROL"
        title={user ? user.fullName : 'Account Control Ledger'}
        subtitle={
          user
            ? `${user.email} · ${user.emailVerified ? 'Verified' : 'Unverified'} · Synced: Web / Windows / Android`
            : 'Sign in to synchronize programs, RAG indexes, roadmaps, and interview records.'
        }
        reducedMotion={reducedMotion}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
        <div className="font-mono text-xs text-[var(--ink-secondary)]">
          CROSS-PLATFORM ACCOUNT STATE &amp; CONTROLS
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#DC415F]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync Now
          </button>
          {user ? (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-[#DC415F] hover:bg-rose-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#B82E49]"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign In
            </button>
          )}
        </div>
      </div>

      {statusBanner && (
        <div className="rounded-xl border border-[#DC415F]/40 bg-[#DC415F]/10 px-4 py-2.5 text-xs font-semibold text-[#DC415F]">
          {statusBanner}
        </div>
      )}

      {/* Environment Launch Matrix (LEARN · PRACTICE · BUILD · SOFTWARE MUSEUM) */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="editorial-kicker text-[#DC415F]">
            WORKSPACES &amp; TOOLS
          </span>
          <span className="font-mono text-[11px] text-[var(--ink-secondary)]">DIRECT STUDIO JUMP</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { code: '01', view: 'learn', title: 'Learn Studio', desc: 'Drafting surface with 14+ language roadmaps, DSA lessons & ML gap analytics.' },
            { code: '02', view: 'practice', title: 'Practice & Interview Studio', desc: 'Calibrated AI interview panels, live human WebRTC rooms & timed battles.' },
            { code: '03', view: 'build', title: 'Build Workbench', desc: 'Multi-language playground, SQLite sandbox, System Design, Git DAG & RAG.' },
            { code: '04', view: 'code', title: 'Understand Your Code', desc: 'Synchronized editor, stack/heap memory map, variables and live output.' },
            { code: '05', view: 'question', title: 'Understand Your Question', desc: 'Upload screenshots or paste prompts into guided problem specifications.' },
            { code: '06', view: 'museum', title: 'Software Museum', desc: '17 interactive 3D architecture exhibits from silicon ALU gates to RAG.' },
          ].map((item) => (
            <button
              key={item.view}
              type="button"
              onClick={() => onNavigateView(item.view)}
              className="group rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-left transition-colors hover:border-[#DC415F]"
            >
              <div className="flex items-center justify-between font-mono text-[10px] font-bold text-[#DC415F]">
                <span>{item.code}</span>
                <span className="opacity-70 group-hover:opacity-100">OPEN -&gt;</span>
              </div>
              <div className="mt-1.5 font-display text-sm font-bold text-[var(--ink-primary)]">{item.title}</div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">{item.desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Key Metrics Row */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Total XP', value: summary?.progress.xp ?? 0, view: 'roadmaps' },
          { label: 'Roadmaps Active', value: summary?.roadmaps.length ?? 0, view: 'roadmaps' },
          { label: 'Saved Programs', value: summary?.savedPrograms.length ?? 0, view: 'playground' },
          { label: 'Notes & Chats', value: (summary?.counts.notes ?? 0) + (summary?.counts.chats ?? 0), view: 'tools' },
          { label: 'Interviews', value: summary?.counts.interviews ?? 0, view: 'interview' },
          { label: 'Offline Packs', value: offlinePacksCount, view: 'offline' },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigateView(card.view)}
            className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-left hover:border-[#DC415F] transition-colors"
          >
            <div className="text-[11px] font-semibold text-[var(--ink-secondary)]">{card.label}</div>
            <div className="mt-1 font-display text-2xl font-extrabold text-[var(--ink-primary)]">
              {card.value}
            </div>
          </button>
        ))}
      </section>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Custom Themes & AI Studio Accent */}
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-5">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-[var(--ink-primary)]">
              <Palette className="h-4 w-4 text-[#DC415F]" />
              Studio Colorway &amp; Accent Presets
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Synchronized surface palette and AI Studio frame presets.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {THEME_OPTIONS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTheme(t.id)}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold transition-all ${
                  themeId === t.id
                    ? 'border-[#DC415F] ring-2 ring-[#DC415F]/25 bg-[var(--bg-muted)] text-[var(--ink-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)]'
                }`}
              >
                <span
                  className="h-4 w-4 shrink-0 rounded-full border border-black/20"
                  style={{ backgroundColor: t.swatch }}
                />
                <span className="truncate">{t.label}</span>
              </button>
            ))}
          </div>

          <div className="border-t border-[var(--border-hairline)] pt-4 space-y-2.5">
            <div className="text-xs font-bold text-[var(--ink-primary)] flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#DC415F]" />
              Unlocked Studio Ring Presets
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(summary?.achievements.mayuraCatalog || []).map((item) => {
                const isUnlocked = item.id === 'none' || unlockedSet.has(item.id);
                const isActive =
                  mayuraConfig[item.slot as keyof MayuraCustomizationConfig] === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!isUnlocked}
                    onClick={() =>
                      void handleEquipMayura(
                        item.slot as 'accessory' | 'effect' | 'background',
                        isActive ? (item.slot === 'background' ? 'default' : 'none') : item.id
                      )
                    }
                    className={`rounded-xl border p-2.5 text-left text-xs transition-colors ${
                      isActive
                        ? 'border-[#DC415F] bg-[#DC415F]/10'
                        : isUnlocked
                        ? 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[#DC415F]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <div className="font-bold text-[var(--ink-primary)] flex items-center justify-between">
                      <span>{item.label}</span>
                      {isActive && <CheckCircle2 className="h-3.5 w-3.5 text-[#DC415F]" />}
                    </div>
                    <div className="text-[10px] text-[var(--ink-secondary)] mt-0.5">{item.requirement}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Achievements */}
        <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-[var(--ink-primary)]">
              <Trophy className="h-4 w-4 text-[#D97706]" />
              Achievement Badges ({summary?.achievements.unlockedIds.length ?? 0}/
              {summary?.achievements.badges.length ?? 0})
            </h2>
          </div>

          <div className="grid max-h-[340px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {(summary?.achievements.badges || []).map((b) => (
              <div
                key={b.id}
                className={`rounded-2xl border p-3 text-xs ${
                  b.unlocked
                    ? 'border-[#D97706]/40 bg-[#FFFBEB]/60 dark:bg-[#78350F]/20'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] opacity-65'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-[var(--ink-primary)]">
                  <Award className={`h-3.5 w-3.5 ${b.unlocked ? 'text-[#D97706]' : 'text-[var(--ink-secondary)]'}`} />
                  <span>{b.title}</span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">{b.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Saved Programs & Recent Interview Reports */}
        <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-[var(--ink-primary)]">
              <Code2 className="h-4 w-4 text-[#1E40AF]" />
              Saved Programs &amp; Interview Reports
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onNavigateView('battles')}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)]"
              >
                <Swords className="h-3 w-3 text-[#D97706]" /> Battles
              </button>
              <button
                type="button"
                onClick={() => onNavigateView('offline')}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)]"
              >
                <WifiOff className="h-3 w-3 text-[#DC415F]" /> Offline
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
              Recent Programs
            </div>
            {summary?.savedPrograms.length ? (
              summary.savedPrograms.slice(0, 4).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOpenProgramInPlayground(p.id)}
                  className="flex w-full items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-left text-xs hover:border-[#DC415F]"
                >
                  <span className="font-semibold text-[var(--ink-primary)]">{p.title}</span>
                  <span className="rounded bg-[var(--bg-muted)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                    {p.language}
                  </span>
                </button>
              ))
            ) : (
              <p className="text-xs text-[var(--ink-secondary)]">No saved playground programs yet.</p>
            )}
          </div>

          <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
              Interview Reports
            </div>
            {summary?.recentReports.length ? (
              summary.recentReports.slice(0, 4).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onNavigateView('interview')}
                  className="flex w-full items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-left text-xs hover:border-[#DC415F]"
                >
                  <span className="font-semibold text-[var(--ink-primary)]">{r.role}</span>
                  <span className={`font-bold ${r.passed ? 'text-[#059669]' : 'text-[#D97706]'}`}>
                    {r.overallScore}/100 · {r.passed ? 'Passed' : 'Practice'}
                  </span>
                </button>
              ))
            ) : (
              <p className="text-xs text-[var(--ink-secondary)]">No completed interview reports yet.</p>
            )}
          </div>
        </section>

        {/* Account Profile & Active Sessions */}
        <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-[var(--ink-primary)]">
            <UserCheck className="h-4 w-4 text-[#DC415F]" />
            Profile &amp; Cross-Platform Security
          </h2>

          <form onSubmit={handleSaveProfile} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full name"
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
              />
              <input
                value={education}
                onChange={(e) => setEducation(e.target.value)}
                placeholder="Education (e.g. B.Tech CS)"
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
              />
            </div>
            <input
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="Skills (comma-separated: Python, SQL, React)"
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
            />
            <input
              value={interestsText}
              onChange={(e) => setInterestsText(e.target.value)}
              placeholder="Career interests (e.g. Backend Developer, AI Engineer)"
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
            />
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Short bio or learning goals..."
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--ink-primary)]"
            />
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2 font-bold text-white hover:bg-[#B82E49]"
            >
              <Save className="h-3.5 w-3.5" />
              {user ? 'Save & Sync Profile' : 'Sign In to Save Profile'}
            </button>
          </form>

          {sessions.length > 0 && (
            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--ink-secondary)]">
                <Shield className="h-3.5 w-3.5 text-[#DC415F]" />
                Active Signed-In Devices
              </div>
              {sessions.slice(0, 4).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl bg-[var(--bg-canvas)] px-3 py-1.5 text-[11px]"
                >
                  <span className="text-[var(--ink-primary)]">
                    {s.platform.toUpperCase()} · {s.deviceLabel} {s.current ? '(This device)' : ''}
                  </span>
                  {!s.current && (
                    <button
                      type="button"
                      onClick={() => void apiClient.revokeAuthSession(s.id).then(() => void loadAll())}
                      className="text-red-500 hover:underline font-semibold"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Reviews & Feedback Section */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-[var(--ink-primary)]">
          <MessageSquarePlus className="h-4 w-4 text-[#DC415F]" />
          Reviews, Feedback &amp; Bug Reports
        </h2>

        <form onSubmit={handleSubmitFeedback} className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <select
            value={fbCategory}
            onChange={(e) => setFbCategory(e.target.value as typeof fbCategory)}
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)]"
          >
            <option value="app">App Review</option>
            <option value="lesson">Lesson Feedback</option>
            <option value="mayura">AI Mentor Feedback</option>
            <option value="interview">Interview Simulator</option>
            <option value="bug">Bug Report</option>
            <option value="feature">Feature Suggestion</option>
          </select>

          <select
            value={fbRating}
            onChange={(e) => setFbRating(Number(e.target.value))}
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)]"
          >
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} Star{n > 1 ? 's' : ''}
              </option>
            ))}
          </select>

          <input
            value={fbTitle}
            onChange={(e) => setFbTitle(e.target.value)}
            placeholder="Feedback title"
            required
            className="md:col-span-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)]"
          />

          <textarea
            rows={2}
            value={fbComment}
            onChange={(e) => setFbComment(e.target.value)}
            placeholder="Share your review, bug details, or suggestion..."
            required
            className="md:col-span-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)]"
          />

          <button
            type="submit"
            className="rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-bold text-white hover:bg-[#B82E49]"
          >
            Submit Feedback
          </button>
        </form>

        {feedbackList.length > 0 && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {feedbackList.slice(0, 6).map((f) => (
              <div
                key={f.id}
                className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs"
              >
                <div className="flex items-center justify-between font-bold text-[var(--ink-primary)]">
                  <span>{f.title}</span>
                  <span className="inline-flex items-center gap-0.5 text-[#D97706]">
                    <Star className="h-3 w-3 fill-current" /> {f.rating}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">{f.comment}</p>
                <div className="mt-1 text-[10px] uppercase tracking-wider text-[#DC415F]">
                  {f.category} · {f.status}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
