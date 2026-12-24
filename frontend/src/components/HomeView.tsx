import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Code2,
  Cpu,
  Download,
  Hammer,
  MessageSquare,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { apiClient, type MayuraCustomizationConfig } from '../services/api';
import { SectionLogo } from './BrandSystem';
import {
  DotMatrixWaveCanvas,
  ScrollInkParagraph,
  SteppedTechnicalAccordion,
  StudioHardwareHero3D,
} from './scene3d/EditorialScenePrimitives';

export type AppNavView =
  | 'home'
  | 'learn'
  | 'practice'
  | 'build'
  | 'code'
  | 'question'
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
  onNavigate: (view: AppNavView, topicId?: string) => void;
  onNewChat: () => void;
}

const ARCHITECTURE_STEPS = [
  {
    code: '01',
    title: 'Deterministic Execution Sandboxes',
    summary:
      'Execute and step through 17 programming languages inside isolated processes—inspecting stack frames, memory pointers, SQL query tables, and compiler errors without risking the host.',
    metric: '17 LANGUAGES · STEP-BY-STEP TRACE',
  },
  {
    code: '02',
    title: 'Retrieval-Grounded AI & ML Analytics',
    summary:
      'Index your study notes, docs, and source files into a strict per-user RAG pipeline with verified citations, while deterministic ML clustering surfaces weak concepts for targeted revision.',
    metric: 'HYBRID VECTOR RAG · WEAKNESS CLUSTERING',
  },
  {
    code: '03',
    title: 'Realistic Interviews & Human Rooms',
    summary:
      'Switch seamlessly between clearly-labelled AI practice panels and real multi-user WebRTC video rooms—complete with consented 30-minute expiring recordings and strict assessment locks.',
    metric: 'WEBRTC ROOMS · 30-MIN AUTO-EXPIRY',
  },
];

export const HomeView: React.FC<Props> = ({
  reducedMotion,
  onNavigate,
  onNewChat,
}) => {
  const [lastPos, setLastPos] = useState<{ title?: string; topicId?: string } | null>(null);

  useEffect(() => {
    let active = true;
    void apiClient
      .getProgress()
      .then((res) => {
        if (!active) return;
        const pos = res.lastPosition as { title?: string; topicId?: string } | undefined;
        if (pos && (pos.title || pos.topicId)) {
          setLastPos(pos);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-12 pb-12">
      {/* 1. HERO: Obsidian Architectural Hardware Scene (Alethia + HOLM) */}
      <section className="overflow-hidden rounded-[2rem] border border-white/15 bg-obsidian-studio px-5 py-8 text-white shadow-2xl sm:px-10 sm:py-12">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#32D583]/35 bg-[#32D583]/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#C8F382]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#32D583]" />
              GAMER&rsquo;S CODING STUDIO · CROSS-PLATFORM
            </div>

            <h1 className="font-display text-3xl font-bold leading-[1.06] tracking-[-0.03em] sm:text-5xl">
              Learn the code. Inspect the machine. Ship real software.
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              An integrated software engineering workspace unifying 14+ language roadmaps, live step-by-step execution visualization, build laboratories, a 17-area 3D Software Museum, and real interview training.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('learn')}
                className="inline-flex items-center gap-2 rounded-full bg-[#C8F382] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#090F0D] transition-transform hover:-translate-y-0.5"
              >
                Start Learning <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('practice')}
                className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/5 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/10"
              >
                Practice &amp; Interviews
              </button>
              <button
                type="button"
                onClick={() => onNavigate('build')}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2.5 text-xs font-bold text-slate-200 hover:border-[#32D583]/60 hover:text-[#C8F382]"
              >
                Build Studio
              </button>
            </div>

            {lastPos?.title && (
              <div className="inline-flex flex-wrap items-center gap-3 rounded-2xl border border-white/15 bg-black/45 px-4 py-2.5 text-xs text-slate-300">
                <span>
                  Active Checkpoint: <strong className="text-white">{lastPos.title}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('learn', lastPos.topicId)}
                  className="font-mono text-[11px] font-bold text-[#C8F382] hover:underline"
                >
                  Resume -&gt;
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-6">
            <StudioHardwareHero3D
              reducedMotion={reducedMotion}
              onInspectMuseum={() => onNavigate('museum')}
            />
          </div>
        </div>
      </section>

      {/* 2. EDITORIAL DRAFTING GRID PROSE (Money in Check Scroll Ink Effect) */}
      <section className="bg-arch-grid rounded-[2rem] border border-[var(--border-hairline)] px-6 py-12 shadow-xs sm:px-12 sm:py-16">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
          <span className="editorial-kicker text-[#0F7E5C] dark:text-[#32D583]">
            00 / ENGINEERING WORKFLOW MANIFESTO
          </span>
          <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
            WEB · WINDOWS · ANDROID SYNCED
          </span>
        </div>

        <ScrollInkParagraph
          reducedMotion={reducedMotion}
          segments={[
            { text: 'Great engineers do not memorize syntax in isolation—they understand how instructions travel through', glyph: 'cpu' },
            { text: 'processors, memory frames, indexes, and distributed buses', glyph: 'bus' },
            { text: 'before shipping resilient, verified systems to production.', glyph: 'lock' },
          ]}
        />
      </section>

      {/* 3. FOUR CORE PILLARS (LEARN · PRACTICE · BUILD · SOFTWARE MUSEUM) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="editorial-kicker text-[#0F7E5C] dark:text-[#32D583]">
              CORE WORKSPACES
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Four tightly coupled engineering environments.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('download')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-bold text-[var(--ink-primary)] hover:border-[#0F7E5C]"
          >
            <Download className="h-3.5 w-3.5 text-[#0F7E5C] dark:text-[#32D583]" />
            Windows &amp; Android Installers
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* LEARN */}
          <button
            type="button"
            onClick={() => onNavigate('learn')}
            className="group flex flex-col justify-between rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-left transition-all hover:-translate-y-0.5 hover:border-[#0F7E5C]"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#0F7E5C] dark:text-[#32D583]">
                  01 / LEARN
                </span>
                <BookOpen className="h-5 w-5 text-[#0F7E5C] dark:text-[#32D583]" />
              </div>
              <h3 className="font-display text-xl font-bold text-[var(--ink-primary)]">
                Roadmaps, Tracing &amp; AI/ML Labs
              </h3>
              <p className="text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-sm">
                Structured paths for 14 programming languages, Web Development, Databases, AI &amp; Data Science—paired with Code Explorer, Predict Output, Code Time Machine, and ML weakness analytics.
              </p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#0F7E5C] dark:text-[#32D583]">
              OPEN LEARN WORKSPACE <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
            </span>
          </button>

          {/* PRACTICE */}
          <button
            type="button"
            onClick={() => onNavigate('practice')}
            className="group flex flex-col justify-between rounded-3xl border border-[#0F7E5C]/25 bg-[#C8F382] p-6 text-left text-[#090F0D] transition-all hover:-translate-y-0.5"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-extrabold">02 / PRACTICE</span>
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="font-display text-xl font-bold">
                Assessments, AI Panels &amp; Human Interviews
              </h3>
              <p className="text-xs leading-relaxed text-[#143322] sm:text-sm">
                Role-specific MCQ, Coding &amp; Presentation assessments with Guided vs Strict modes, adaptive AI practice interviews, live multi-user WebRTC human rooms, and timed battles.
              </p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 font-mono text-xs font-extrabold">
              ENTER PRACTICE ARENA <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
            </span>
          </button>

          {/* BUILD */}
          <button
            type="button"
            onClick={() => onNavigate('build')}
            className="group flex flex-col justify-between rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-left transition-all hover:-translate-y-0.5 hover:border-[#0F7E5C]"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#0F7E5C] dark:text-[#32D583]">
                  03 / BUILD
                </span>
                <Hammer className="h-5 w-5 text-[#0F7E5C] dark:text-[#32D583]" />
              </div>
              <h3 className="font-display text-xl font-bold text-[var(--ink-primary)]">
                Coding, APIs, DBs, System Design &amp; Git
              </h3>
              <p className="text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-sm">
                Build software in a multi-language playground alongside an isolated SQLite Database Studio, API request runner, System Design canvas, Git DAG simulator, and RAG knowledge base.
              </p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#0F7E5C] dark:text-[#32D583]">
              LAUNCH BUILD SUITE <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
            </span>
          </button>

          {/* SOFTWARE MUSEUM */}
          <button
            type="button"
            onClick={() => onNavigate('museum')}
            className="group flex flex-col justify-between rounded-3xl border border-white/15 bg-obsidian-studio p-6 text-left text-white transition-all hover:-translate-y-0.5 hover:border-[#32D583]"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#C8F382]">
                  04 / SOFTWARE MUSEUM
                </span>
                <Cpu className="h-5 w-5 text-[#32D583]" />
              </div>
              <h3 className="font-display text-xl font-bold">
                17 Interactive 3D Systems Galleries
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
                Step inside CPU pipelines, ALU logic gates, Stack/Heap frames, NVMe SSDs, OS rings, TCP packets, B+Trees, Raft consensus, Git DAGs, containers, and neural RAG vectors.
              </p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#C8F382]">
              TOUR ALL 17 EXHIBITS <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
            </span>
          </button>
        </div>
      </section>

      {/* 4. SYSTEM ARCHITECTURE ACCORDION & TELEMETRY WAVE (Alethia Showcase) */}
      <section className="overflow-hidden rounded-[2rem] border border-white/15 bg-[#070B0A] p-6 text-white shadow-xl sm:p-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="editorial-kicker text-[#32D583]">PLATFORM TELEMETRY</div>
            <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Engineered for verifiable practice, never shallow demos.
            </h2>
            <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
              Every user program, RAG citation, ML weakness cluster, interview transcript, and build specification persists under strict authenticated ownership.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={onNewChat}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#32D583]/40 bg-[#32D583]/15 px-4 py-2 text-xs font-bold text-[#C8F382] hover:bg-[#32D583]/25"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Open AI Mentor &amp; RAG
              </button>
              <button
                type="button"
                onClick={() => onNavigate('code')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                <Code2 className="h-3.5 w-3.5" />
                Code Tracer
              </button>
              <button
                type="button"
                onClick={() => onNavigate('playground')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
              >
                <Terminal className="h-3.5 w-3.5" />
                Playground
              </button>
            </div>
          </div>

          <div className="lg:col-span-7">
            <SteppedTechnicalAccordion items={ARCHITECTURE_STEPS} />
          </div>
        </div>

        <div className="mt-8 border-t border-white/10 pt-4">
          <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-slate-400">
            <span>EXECUTION SANDBOX · RUNTIME TELEMETRY</span>
            <span className="inline-flex items-center gap-1.5 text-[#32D583]">
              <SectionLogo section="home" variant="glyph" size={14} /> READY
            </span>
          </div>
          <DotMatrixWaveCanvas reducedMotion={reducedMotion} height={96} />
        </div>
      </section>
    </div>
  );
};
