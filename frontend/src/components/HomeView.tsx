import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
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
import {
  DotMatrixWaveCanvas,
  ScrollInkParagraph,
  SteppedTechnicalAccordion,
} from './scene3d/EditorialScenePrimitives';
import { CodingLaunchDock } from './scene3d/CodingLaunchDock';
import { StudioHardwareScene, type StudioFocusMode } from './scene3d/StudioHardwareScene';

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

const HOME_BAY_STORAGE_KEY = 'gc_home_active_bay_v1';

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
      'Index study notes, docs, and source files into a strict per-user RAG pipeline with verified citations, while deterministic ML clustering surfaces weak concepts for targeted revision.',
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

const DESTINATIONS: Array<{
  id: StudioFocusMode;
  code: string;
  label: string;
  subtitle: string;
  previewLine: string;
  description: string;
  cta: string;
  icon: typeof BookOpen;
}> = [
  {
    id: 'learn',
    code: '01',
    label: 'Learn',
    subtitle: 'Roadmaps & Code Tracing',
    previewLine: '13 tracks · SVG path & live stack tracer',
    description:
      'Structured engineering paths with synchronized line-by-line execution, memory frames, and ML weakness clustering.',
    cta: 'Open Learn & Roadmaps',
    icon: BookOpen,
  },
  {
    id: 'practice',
    code: '02',
    label: 'Practice',
    subtitle: 'Interview Suite & Battles',
    previewLine: 'Calibrated AI panels · Human WebRTC rooms',
    description:
      'Role-calibrated assessments, problem breakdowns, timed coding battles, and real human recruitment interview rooms.',
    cta: 'Open Practice & Interviews',
    icon: ShieldCheck,
  },
  {
    id: 'build',
    code: '03',
    label: 'Build',
    subtitle: 'Playground, SQLite, Git & RAG',
    previewLine: '17 languages · SQLite sandbox · 192D RAG',
    description:
      'Write programs in a 17-language playground, query isolated SQLite schemas, simulate service faults, and inspect RAG citations.',
    cta: 'Open Build Workbench',
    icon: Hammer,
  },
];

export const HomeView: React.FC<Props> = ({
  reducedMotion,
  onNavigate,
  onNewChat,
}) => {
  const [lastPos, setLastPos] = useState<{ title?: string; topicId?: string } | null>(null);
  const [activeBay, setActiveBay] = useState<StudioFocusMode>(() => {
    if (typeof window === 'undefined') return 'learn';
    const saved = window.sessionStorage?.getItem(HOME_BAY_STORAGE_KEY);
    return saved === 'practice' || saved === 'build' ? saved : 'learn';
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage?.setItem(HOME_BAY_STORAGE_KEY, activeBay);
      } catch {
        // ignore storage quota errors
      }
    }
  }, [activeBay]);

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

  const selectedMeta = DESTINATIONS.find((d) => d.id === activeBay) || DESTINATIONS[0];

  return (
    <div className="space-y-10 pb-12">
      {/* 1. ARCHITECTURAL STUDIO THRESHOLD & SPATIALLY DOCKED CODING LAUNCH */}
      <section className="overflow-hidden rounded-[2rem] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-sm">
        {/* Shared fine raspberry structural datum carried across from Entrance */}
        <motion.div layoutId="gc-studio-datum" className="h-[2.5px] w-full bg-[#DC415F]" />

        <div className="grid grid-cols-1 items-start gap-8 px-5 py-7 sm:px-9 sm:py-9 lg:grid-cols-12">
          {/* Left Column: Quiet Editorial Introduction + Aligned Bay Preview */}
          <div className="space-y-5 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#DC415F]/25 bg-[#DC415F]/[0.07] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#B82E49]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#DC415F]" />
              GAMER&rsquo;S CODING STUDIO
            </div>

            <h1 className="font-display text-3xl font-bold leading-[1.08] tracking-[-0.03em] text-[var(--ink-primary)] sm:text-[2.6rem]">
              Learn the code. Inspect the machine.
            </h1>

            <p className="max-w-lg text-sm leading-relaxed text-[var(--ink-secondary)]">
              Follow structured roadmaps into a physically grounded engineering studio—trace live execution, practice realistic interviews, and ship code in isolated runtimes.
            </p>

            {/* Primary Navigation Pair into Roadmap & Studio */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-testid="home-open-roadmaps-btn"
                onClick={() => onNavigate('learn')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#DC415F] px-4 py-2.5 text-xs font-bold tracking-wide text-white hover:bg-[#B82E49] transition-colors"
              >
                Explore Roadmaps <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('practice')}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs font-bold text-[var(--ink-primary)] hover:border-[#DC415F]"
              >
                Practice &amp; Interviews
              </button>
            </div>

            {/* Aligned Preview Strip for Active Destination */}
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-xs">
              <div className="flex items-center justify-between font-mono text-[10px] font-bold text-[#DC415F]">
                <span>{selectedMeta.code} · {selectedMeta.subtitle.toUpperCase()}</span>
                <span className="text-[var(--ink-secondary)]">SELECTED BAY</span>
              </div>
              <div className="mt-1 font-medium text-[var(--ink-primary)]">
                {selectedMeta.previewLine}
              </div>
            </div>

            {lastPos?.title && (
              <div className="inline-flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3.5 py-2 text-xs text-[var(--ink-secondary)]">
                <span>
                  Resume: <strong className="text-[var(--ink-primary)]">{lastPos.title}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('learn', lastPos.topicId)}
                  className="font-mono text-[11px] font-bold text-[#DC415F] hover:underline"
                >
                  Continue -&gt;
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Physical Studio Display Housing + Spatially Docked Coding Entry Actuator */}
          <div className="lg:col-span-7">
            <StudioHardwareScene
              activeBay={activeBay}
              reducedMotion={reducedMotion}
              onSelectBay={setActiveBay}
              onEnterBay={(bay) => onNavigate(bay)}
            />
            <CodingLaunchDock
              badgeText={`STUDIO WORKSTATION · ${selectedMeta.code} CONNECTED`}
              label={activeBay === 'learn' ? 'Open Roadmaps & Tracer' : activeBay === 'practice' ? 'Enter Practice Studio' : 'Start Coding in Workbench'}
              sublabel={selectedMeta.description}
              onLaunch={() => onNavigate(activeBay === 'build' ? 'playground' : activeBay)}
              testId="studio-coding-entry-btn"
            />
          </div>
        </div>
      </section>

      {/* 2. EDITORIAL DRAFTING GRID PROSE */}
      <section className="bg-arch-grid rounded-[2rem] border border-[var(--border-hairline)] px-6 py-10 shadow-2xs sm:px-10 sm:py-12">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#DC415F]">
            00 / ENGINEERING WORKFLOW
          </span>
          <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
            WEB · WINDOWS · ANDROID SYNCED
          </span>
        </div>

        <ScrollInkParagraph
          reducedMotion={reducedMotion}
          segments={[
            { text: 'Great engineers understand how instructions travel through', glyph: 'cpu' },
            { text: 'processors, memory frames, indexes, and buses', glyph: 'bus' },
            { text: 'before shipping resilient, verified systems to production.', glyph: 'lock' },
          ]}
        />
      </section>

      {/* 3. ARCHITECTURAL DESTINATION INDEX (LEARN · PRACTICE · BUILD + MUSEUM BAR) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#DC415F]">
              DESTINATION INDEX
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Three connected workspaces inside one studio.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('download')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-bold text-[var(--ink-primary)] hover:border-[#DC415F]"
          >
            <Download className="h-3.5 w-3.5 text-[#DC415F]" />
            Windows &amp; Android Installers
          </button>
        </div>

        {/* Continuous Specification Sheet (hover/focus updates studio housing preview cleanly) */}
        <div className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] overflow-hidden rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] md:grid-cols-3 md:divide-x md:divide-y-0">
          {DESTINATIONS.map((dest) => {
            const Icon = dest.icon;
            const selected = activeBay === dest.id;
            return (
              <button
                key={dest.id}
                type="button"
                onMouseEnter={() => setActiveBay(dest.id)}
                onFocus={() => setActiveBay(dest.id)}
                onClick={() => onNavigate(dest.id)}
                className={`group flex flex-col justify-between p-6 text-left transition-colors ${
                  selected
                    ? 'bg-[var(--bg-canvas)]'
                    : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-canvas)]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
                    <span className="font-mono text-xs font-extrabold text-[#DC415F]">
                      {dest.code} / {dest.label.toUpperCase()}
                    </span>
                    <Icon className={`h-4 w-4 ${selected ? 'text-[#DC415F]' : 'text-[var(--ink-secondary)]'}`} />
                  </div>
                  <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--ink-secondary)]">
                    {dest.subtitle}
                  </div>
                  <h3 className="font-display text-xl font-bold text-[var(--ink-primary)]">
                    {dest.label}
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-sm">
                    {dest.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[var(--border-hairline)] pt-3.5 font-mono text-xs font-bold text-[#DC415F]">
                  <span>{dest.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Software Museum Architectural Strip */}
        <button
          type="button"
          onClick={() => onNavigate('museum')}
          className="group flex w-full flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-4 text-left transition-colors hover:border-[#DC415F]"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
              <Cpu className="h-5 w-5 text-[#DC415F]" />
            </div>
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#DC415F]">
                04 / PERMANENT EXHIBITION · 17 INTERACTIVE GALLERIES
              </div>
              <div className="font-display text-base font-bold text-[var(--ink-primary)] sm:text-lg">
                Software Museum: CPU Pipelines, Stack Frames, NVMe, TCP, B+Trees &amp; Vector RAG
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D1D21] px-4 py-2 font-mono text-[11px] font-bold text-white transition-colors group-hover:bg-[#DC415F]">
            Tour All 17 Exhibits <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>
      </section>

      {/* 4. SYSTEM ARCHITECTURE ACCORDION & HALFTONE SIGNAL STRIP */}
      <section className="overflow-hidden rounded-[2rem] border border-[var(--border-hairline)] bg-[#1D1D21] p-6 text-white shadow-sm sm:p-9">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#DC415F]">
              SYSTEM ARCHITECTURE
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Engineered for verifiable practice, never shallow demos.
            </h2>
            <p className="text-xs leading-relaxed text-zinc-300 sm:text-sm">
              Every user program, RAG citation, ML weakness cluster, interview transcript, and build specification persists under strict authenticated ownership.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={onNewChat}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-bold text-white hover:bg-[#B82E49]"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Open AI Mentor Chats
              </button>
              <button
                type="button"
                onClick={() => onNavigate('code')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2 text-xs font-bold text-zinc-200 hover:bg-white/10"
              >
                <Code2 className="h-3.5 w-3.5" />
                Code Tracer
              </button>
              <button
                type="button"
                onClick={() => onNavigate('playground')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2 text-xs font-bold text-zinc-200 hover:bg-white/10"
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

        <div className="mt-7 border-t border-white/10 pt-4">
          <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-zinc-400">
            <span>EXECUTION SANDBOX · RUNTIME TELEMETRY</span>
            <span className="inline-flex items-center gap-1.5 text-[#F5B0BE]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#DC415F]" /> READY
            </span>
          </div>
          <DotMatrixWaveCanvas reducedMotion={reducedMotion} height={80} />
        </div>
      </section>
    </div>
  );
};
