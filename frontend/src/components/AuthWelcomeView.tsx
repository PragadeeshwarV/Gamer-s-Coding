import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Code2,
  Compass,
  Download,
  Lock,
  Mic,
  Server,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  detectClientPlatform,
  getApiBase,
  setCustomApiBase,
  type AuthenticatedUser,
} from '../services/api';
import { SPRING_SNAPPY } from '@engine/themeTokens';
import { AuthFormCard, type AuthTab } from './AuthFormCard';
import { GCLogo } from './BrandSystem';
import { Download3DView } from './Download3DView';
import { MayuraMascot } from './MayuraMascot';

interface Props {
  reducedMotion: boolean;
  initialTab?: AuthTab;
  authNotice?: string | null;
  onAuthenticated: (user: AuthenticatedUser) => void;
}

const HIGHLIGHTS = [
  {
    icon: Code2,
    title: 'Multi-Language Playground & Visual Tracer',
    desc: 'Write, run, and step through code in 17+ languages with saved revisions.',
  },
  {
    icon: Mic,
    title: 'Adaptive Multi-Round AI Interview Simulator',
    desc: 'Voice, live coding, MCQ, behavioural rounds, consented recording & 30-min replay.',
  },
  {
    icon: Compass,
    title: 'Structured Career Roadmaps & AI Mentor',
    desc: 'Guided lessons, RAG-grounded AI tutoring chats, bookmarks, and synced study notes.',
  },
  {
    icon: Trophy,
    title: 'XP, Streaks, Coding Battles & Offline Packs',
    desc: 'Every milestone stays tied to your account across Web, Windows, and Android.',
  },
];

export const AuthWelcomeView: React.FC<Props> = ({
  reducedMotion,
  initialTab = 'login',
  authNotice,
  onAuthenticated,
}) => {
  const [showDownloads, setShowDownloads] = useState(false);
  const [showServerCfg, setShowServerCfg] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() => getApiBase());
  const [serverSavedMsg, setServerSavedMsg] = useState<string | null>(null);
  const platform = detectClientPlatform();

  const handleSaveServerUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomApiBase(serverUrlInput);
    setServerSavedMsg(
      serverUrlInput.trim()
        ? `Backend URL updated to ${serverUrlInput.trim()}`
        : 'Backend URL reset to default origin.'
    );
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] transition-colors duration-200">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <GCLogo size={38} />
            <div>
              <div className="font-display text-lg font-extrabold tracking-tight text-[var(--ink-primary)]">
                Gamer&rsquo;s Coding
              </div>
              <div className="text-[11px] font-medium text-[var(--ink-secondary)]">
                Visual Coding Studio &amp; Adaptive Interview Platform
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(platform === 'android' || platform === 'desktop') && (
              <button
                type="button"
                onClick={() => setShowServerCfg((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#0F766E]"
              >
                <Server className="h-3.5 w-3.5 text-[#0F766E]" />
                Backend URL
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowDownloads((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--ink-primary)] hover:border-[#0F766E]"
            >
              {showDownloads ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5 text-[#0F766E]" />
                  Back to Sign In
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5 text-[#0F766E]" />
                  Get Windows &amp; Android Apps
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        {showServerCfg && (
          <motion.form
            initial={reducedMotion ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            onSubmit={handleSaveServerUrl}
            className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-xs"
          >
            <label className="flex-1 min-w-[220px]">
              <span className="mb-1 block text-[11px] font-bold text-[var(--ink-secondary)]">
                Backend Server URL (for Windows Desktop / Android APK)
              </span>
              <input
                type="url"
                value={serverUrlInput}
                onChange={(e) => setServerUrlInput(e.target.value)}
                placeholder="https://gamers-coding-production.up.railway.app"
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--ink-primary)]"
              />
            </label>
            <button
              type="submit"
              className="mt-4 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#115E59]"
            >
              Save Server URL
            </button>
            {serverSavedMsg && (
              <span className="mt-4 text-xs font-medium text-[#0F766E]">{serverSavedMsg}</span>
            )}
          </motion.form>
        )}

        {authNotice && (
          <div className="mb-5 rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] px-4 py-3 text-xs font-medium text-[#92400E]">
            {authNotice}
          </div>
        )}

        {showDownloads ? (
          <Download3DView
            reducedMotion={reducedMotion}
            onUseWeb={() => setShowDownloads(false)}
          />
        ) : (
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            <motion.section
              initial={reducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING_SNAPPY}
              className="space-y-6 lg:col-span-7"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-[#0F766E]/25 bg-[#0F766E]/10 px-3 py-1 text-[11px] font-bold text-[#0F766E]">
                <Lock className="h-3.5 w-3.5" />
                Account Required • Strictly Isolated Cloud &amp; Cross-Device Storage
              </div>

              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <MayuraMascot
                  state="welcome"
                  size="lg"
                  reducedMotion={reducedMotion}
                  interactive
                  message="Sign in or create your personal Gamer's Coding account to unlock AI Mentor, Code Playground, Roadmaps, and Adaptive Interviews."
                />
                <div className="space-y-2">
                  <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
                    Learn to Code with Clarity &amp; Real-World Practice
                  </h1>
                  <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                    Every program, note, AI conversation, roadmap milestone, and interview report stays securely saved to your personal account across Web, Windows Desktop, and Android.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {HIGHLIGHTS.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <motion.div
                      key={item.title}
                      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ ...SPRING_SNAPPY, delay: reducedMotion ? 0 : 0.05 * idx }}
                      className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-2xs"
                    >
                      <div className="mb-2 inline-flex rounded-xl bg-[#0F766E]/10 p-2 text-[#0F766E]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <h3 className="text-xs font-bold text-[var(--ink-primary)]">{item.title}</h3>
                      <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                        {item.desc}
                      </p>
                    </motion.div>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--ink-secondary)]">
                <Sparkles className="h-4 w-4 shrink-0 text-[#B45309]" />
                <span>
                  Protected by bcrypt password hashing, rotating refresh sessions, and strict user-ID ownership checks across every API.
                </span>
              </div>
            </motion.section>

            <motion.section
              initial={reducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...SPRING_SNAPPY, delay: reducedMotion ? 0 : 0.08 }}
              className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-lg lg:col-span-5"
            >
              <AuthFormCard
                initialTab={initialTab}
                onAuthenticated={onAuthenticated}
                title="Sign In or Register"
                subtitle="Authenticate to access your personal workspace and synced progress."
              />
            </motion.section>
          </div>
        )}
      </main>
    </div>
  );
};
