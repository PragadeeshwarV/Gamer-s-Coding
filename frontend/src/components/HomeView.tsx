import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Compass, LayoutDashboard, RefreshCw, Server, ShieldCheck, Swords, Terminal, WifiOff } from 'lucide-react';
import { apiClient, type MayuraCustomizationConfig } from '../services/api';
import { getDailyChallenge, type RotatedQuote } from '../services/quoteEngine';
import { SectionLogo } from './BrandSystem';
import { MayuraMascot } from './MayuraMascot';

export type AppNavView =
  | 'home'
  | 'learn'
  | 'question'
  | 'code'
  | 'chat'
  | 'tools'
  | 'download'
  | 'dashboard'
  | 'playground'
  | 'roadmaps'
  | 'interview'
  | 'battles'
  | 'offline'
  | 'museum';

interface Props {
  reducedMotion: boolean;
  mayuraConfig?: MayuraCustomizationConfig;
  onNavigate: (
    view: AppNavView,
    topicId?: string
  ) => void;
  onNewChat: () => void;
}

export const HomeView: React.FC<Props> = ({
  reducedMotion,
  mayuraConfig,
  onNavigate,
  onNewChat,
}) => {
  const [lastPos, setLastPos] = useState<{ topicId?: string; title?: string } | null>(null);
  const [dailyChallenge, setDailyChallenge] = useState<RotatedQuote>(() => getDailyChallenge());

  useEffect(() => {
    void apiClient
      .getProgress()
      .then((p) => {
        if (p.lastPosition && typeof p.lastPosition.title === 'string') {
          setLastPos(p.lastPosition as { topicId?: string; title?: string });
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="mx-auto max-w-4xl space-y-8 py-6">
      {/* Welcoming Mayura Header */}
      <section className="flex flex-col items-center text-center space-y-4">
        <MayuraMascot
          state="welcome"
          message="What would you like to explore?"
          size="lg"
          reducedMotion={reducedMotion}
          customization={mayuraConfig}
          className="flex-col sm:flex-row"
        />

        <div className="space-y-2 pt-1">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-4xl">
            What would you like to do today?
          </h1>
          <p className="mx-auto max-w-lg text-sm text-[var(--ink-secondary)] sm:text-base">
            Take it one step at a time. Choose a space below and Mayura will guide you naturally.
          </p>
        </div>
      </section>

      {/* Primary workspace: all major features immediately visible */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <motion.button
          type="button"
          whileHover={reducedMotion ? undefined : { y: -4 }}
          whileTap={reducedMotion ? undefined : { scale: 0.99 }}
          onClick={() => onNavigate('question')}
          className="group flex flex-col justify-between rounded-3xl border border-[#B45309]/25 bg-[var(--bg-surface)] p-5 text-left shadow-xs transition-colors hover:border-[#B45309]"
        >
          <div className="space-y-2.5">
            <SectionLogo section="challenges" size={40} />
            <h2 className="font-display text-base font-bold text-[var(--ink-primary)]">Understand Your Question</h2>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              Decode coding problems or screenshots sentence by sentence before writing code.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#B45309] dark:text-[#FBBF24] group-hover:translate-x-1 transition-transform">
            Open Question Desk <ArrowRight className="h-4 w-4" />
          </span>
        </motion.button>

        <motion.button
          type="button"
          whileHover={reducedMotion ? undefined : { y: -4 }}
          whileTap={reducedMotion ? undefined : { scale: 0.99 }}
          onClick={() => onNavigate('code')}
          className="group flex flex-col justify-between rounded-3xl border border-[#1E40AF]/25 bg-[var(--bg-surface)] p-5 text-left shadow-xs transition-colors hover:border-[#1E40AF]"
        >
          <div className="space-y-2.5">
            <SectionLogo section="code_studio" size={40} />
            <h2 className="font-display text-base font-bold text-[var(--ink-primary)]">Understand Your Code</h2>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              Paste or upload code, folders, or ZIPs and watch every line animate step by step.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#1E40AF] dark:text-[#60A5FA] group-hover:translate-x-1 transition-transform">
            Open Code Studio <ArrowRight className="h-4 w-4" />
          </span>
        </motion.button>

        <motion.button
          type="button"
          whileHover={reducedMotion ? undefined : { y: -4 }}
          whileTap={reducedMotion ? undefined : { scale: 0.99 }}
          onClick={() => onNavigate('learn')}
          className="group flex flex-col justify-between rounded-3xl border border-[#0F766E]/25 bg-[var(--bg-surface)] p-5 text-left shadow-xs transition-colors hover:border-[#0F766E]"
        >
          <div className="space-y-2.5">
            <SectionLogo section="learn" size={40} />
            <h2 className="font-display text-base font-bold text-[var(--ink-primary)]">Learn Anything</h2>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              Explore Binary Trees, Python, AI, Networking, or any topic with simple visual lessons.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#0F766E] dark:text-[#2DD4BF] group-hover:translate-x-1 transition-transform">
            Open Door <ArrowRight className="h-4 w-4" />
          </span>
        </motion.button>

        <motion.button
          type="button"
          whileHover={reducedMotion ? undefined : { y: -4 }}
          whileTap={reducedMotion ? undefined : { scale: 0.99 }}
          onClick={() => onNavigate('interview')}
          className="group flex flex-col justify-between rounded-3xl border border-[#7C3AED]/30 bg-[var(--bg-surface)] p-5 text-left shadow-xs transition-colors hover:border-[#7C3AED]"
        >
          <div className="space-y-2.5">
            <ShieldCheck className="h-10 w-10 text-[#7C3AED] dark:text-[#C4B5FD]" />
            <h2 className="font-display text-base font-bold text-[var(--ink-primary)]">Interview Studio</h2>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              AI mock interviews and human recruitment rooms with camera, mic, evaluation and history.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#7C3AED] dark:text-[#C4B5FD] group-hover:translate-x-1 transition-transform">
            Enter Studio <ArrowRight className="h-4 w-4" />
          </span>
        </motion.button>

        <motion.button
          type="button"
          whileHover={reducedMotion ? undefined : { y: -4 }}
          whileTap={reducedMotion ? undefined : { scale: 0.99 }}
          onClick={() => onNavigate('museum')}
          className="group flex flex-col justify-between rounded-3xl border border-[#0E7490]/30 bg-[var(--bg-surface)] p-5 text-left shadow-xs transition-colors hover:border-[#0E7490]"
        >
          <div className="space-y-2.5">
            <Server className="h-10 w-10 text-[#0E7490] dark:text-[#67E8F9]" />
            <h2 className="font-display text-base font-bold text-[var(--ink-primary)]">Software Museum</h2>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              Explore how CPUs, memory, databases, networks and AI systems actually work.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#0E7490] dark:text-[#67E8F9] group-hover:translate-x-1 transition-transform">
            Explore Exhibits <ArrowRight className="h-4 w-4" />
          </span>
        </motion.button>
      </section>

      {/* Small Continue Learning & New Chat Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-3.5 text-xs">
        {lastPos?.title ? (
          <div className="flex items-center gap-3">
            <SectionLogo section="profile" variant="glyph" size={18} className="text-[#0F766E] dark:text-[#2DD4BF]" />
            <span className="text-[var(--ink-secondary)]">
              Continue learning: <strong className="text-[var(--ink-primary)]">{lastPos.title}</strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('learn', lastPos.topicId)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-3 py-1 font-bold text-white hover:bg-[#115E59]"
            >
              Resume <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <span className="text-[var(--ink-secondary)]">
            Have a quick question? Start a fresh conversation with Mayura anytime.
          </span>
        )}

        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#0F766E]/35 bg-[#F0FDFA] dark:bg-[#042F2E]/50 px-3.5 py-1.5 font-bold text-[#0F766E] dark:text-[#5EEAD4] hover:bg-[#CCFBF1]"
        >
          <SectionLogo section="chat" variant="glyph" size={15} />
          New Chat with Mayura
        </button>
      </section>

      {/* Daily Challenge Strip */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D97706]/25 bg-[var(--bg-surface)] px-4 py-3.5 sm:px-5 text-xs">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <SectionLogo section="challenges" size={22} className="mt-0.5 shrink-0" />
          <div className="min-w-0">
            <div className="font-bold uppercase tracking-wider text-[10px] text-[#B45309] dark:text-[#FBBF24]">
              Today&rsquo;s Daily Challenge
            </div>
            <p className="mt-0.5 text-xs font-medium text-[var(--ink-primary)]">
              {dailyChallenge.text}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDailyChallenge(getDailyChallenge())}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[#D97706]"
        >
          <RefreshCw className="h-3 w-3" /> New Challenge
        </button>
      </section>

      {/* Complete Career, Practice & Offline Studios */}
      <section className="space-y-3">
        <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
          Practice, Career &amp; Sync Studios
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              id: 'interview' as const,
              title: 'Adaptive Interview & Prep',
              desc: 'Multi-round AI panel (Mayura, Lion, Owl, Fox, Elephant) + role-specific Prep Mode.',
              icon: <ShieldCheck className="h-4 w-4 text-[#0F766E]" />,
            },
            {
              id: 'roadmaps' as const,
              title: '13 Learning Roadmaps',
              desc: 'Structured paths for C, C++, Python, Java, JS, Web, DSA, DBMS, SQL, AI, ML, GenAI & Backend.',
              icon: <Compass className="h-4 w-4 text-[#1E40AF]" />,
            },
            {
              id: 'playground' as const,
              title: 'Code Playground',
              desc: 'Run Python, C, C++, Java & JS with custom input, test cases, and saved revisions.',
              icon: <Terminal className="h-4 w-4 text-[#0F766E]" />,
            },
            {
              id: 'battles' as const,
              title: 'Coding Battles',
              desc: 'Timed test-evaluated coding matches via Invite Code or AI Practice mode.',
              icon: <Swords className="h-4 w-4 text-[#B45309]" />,
            },
            {
              id: 'dashboard' as const,
              title: 'Dashboard & Themes',
              desc: 'Track XP, badges, Mayura accessories, 7 studio themes, reviews & synced profile.',
              icon: <LayoutDashboard className="h-4 w-4 text-[#0F766E]" />,
            },
            {
              id: 'offline' as const,
              title: 'Offline Learning',
              desc: 'Download roadmaps and glossary packs for offline study with automatic reconnect sync.',
              icon: <WifiOff className="h-4 w-4 text-[#475569]" />,
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-left hover:border-[#0F766E] transition-colors"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 font-display text-sm font-bold text-[var(--ink-primary)]">
                  {item.icon}
                  <span>{item.title}</span>
                </div>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{item.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
