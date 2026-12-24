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
import { StudioWorkbenchScene3D, type StudioBayId } from './scene3d/AnimeStudioScenes';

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

const DESTINATIONS: Array<{
  id: StudioBayId;
  code: string;
  label: string;
  subtitle: string;
  description: string;
  cta: string;
  icon: typeof BookOpen;
}> = [
  {
    id: 'learn',
    code: '01',
    label: 'Learn Studio',
    subtitle: 'Architectural Drafting · Roadmaps & Tracing',
    description:
      'Structured paths across 14 programming languages, Web, Databases, and AI/ML—paired with synchronized step-by-step execution visualizers and weakness clustering.',
    cta: 'Open Learn Drafting Studio',
    icon: BookOpen,
  },
  {
    id: 'practice',
    code: '02',
    label: 'Practice Studio',
    subtitle: 'Interview Suite · Assessments & Battles',
    description:
      'Role-calibrated MCQ, coding, presentation & HR simulations clearly labelled as AI practice, alongside live multi-user WebRTC human interview rooms and timed coding battles.',
    cta: 'Enter Interview & Practice Studio',
    icon: ShieldCheck,
  },
  {
    id: 'build',
    code: '03',
    label: 'Build Workbench',
    subtitle: 'Systems Bench · SQLite, Git & RAG',
    description:
      'Author programs in a 17-language playground, query an isolated SQLite sandbox, simulate service failures, manage Git DAG branches, and query per-user vector RAG.',
    cta: 'Open Engineering Workbench',
    icon: Hammer,
  },
];

export const HomeView: React.FC<Props> = ({
  reducedMotion,
  onNavigate,
  onNewChat,
}) => {
  const [lastPos, setLastPos] = useState<{ title?: string; topicId?: string } | null>(null);
  const [activeBay, setActiveBay] = useState<StudioBayId>('practice');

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
      {/* 1. STUDIO INTERIOR PANORAMA HERO (3D Anime-Inspired Architectural Coding Room) */}
      <section className="overflow-hidden rounded-[2rem] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl">
        {/* Shared calibration datum bar carried over from Login */}
        <motion.div layoutId="gc-studio-datum" className="h-[3px] w-full bg-[#DC415F]" />

        <div className="grid grid-cols-1 items-center gap-8 px-5 py-8 sm:px-10 sm:py-11 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#DC415F]/30 bg-[#DC415F]/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#DC415F]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#DC415F]" />
              GAMER&rsquo;S CODING STUDIO · EDITION 2026
            </div>

            <h1 className="font-display text-3xl font-bold leading-[1.05] tracking-[-0.03em] text-[var(--ink-primary)] sm:text-5xl">
              Learn the code. Inspect the machine.
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-base">
              Three connected engineering bays inside one architectural studio: understand execution step by step, rehearse real interviews, and build verifiable systems.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('learn')}
                className="inline-flex items-center gap-2 rounded-full bg-[#DC415F] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white transition-transform hover:-translate-y-0.5 hover:bg-[#B82E49]"
              >
                Start Learning <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('practice')}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)] hover:border-[#DC415F] hover:text-[#DC415F]"
              >
                Practice &amp; Interviews
              </button>
              <button
                type="button"
                onClick={() => onNavigate('build')}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] px-4 py-2.5 text-xs font-bold text-[var(--ink-secondary)] hover:border-[#DC415F] hover:text-[var(--ink-primary)]"
              >
                Build Workbench
              </button>
            </div>

            {lastPos?.title && (
              <div className="inline-flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-4 py-2.5 text-xs text-[var(--ink-secondary)]">
                <span>
                  Active Checkpoint: <strong className="text-[var(--ink-primary)]">{lastPos.title}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('learn', lastPos.topicId)}
                  className="font-mono text-[11px] font-bold text-[#DC415F] hover:underline"
                >
                  Resume -&gt;
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <StudioWorkbenchScene3D
              activeBay={activeBay}
              reducedMotion={reducedMotion}
              onSelectBay={setActiveBay}
              onEnterBay={(bay) => onNavigate(bay)}
            />
          </div>
        </div>
      </section>

      {/* 2. EDITORIAL DRAFTING GRID PROSE (Money in Check Scroll Ink Effect) */}
      <section className="bg-arch-grid rounded-[2rem] border border-[var(--border-hairline)] px-6 py-12 shadow-xs sm:px-12 sm:py-16">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
          <span className="editorial-kicker text-[#DC415F]">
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

      {/* 3. ARCHITECTURAL DESTINATION INDEX (LEARN · PRACTICE · BUILD + MUSEUM BAR) */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="editorial-kicker text-[#DC415F]">STUDIO FLOOR DIRECTORY</div>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Three connected destinations inside one system.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('download')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-bold text-[var(--ink-primary)] hover:border-[#DC415F]"
          >
            <Download className="h-3.5 w-3.5 text-[#DC415F]" />
            Windows &amp; Android Installers
          </button>
        </div>

        {/* Continuous Specification Sheet (3 structured architectural columns, not generic cards) */}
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
                <div className="space-y-4">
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

                <div className="mt-6 flex items-center justify-between border-t border-[var(--border-hairline)] pt-4 font-mono text-xs font-bold text-[#DC415F]">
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
          className="group flex w-full flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[#16161B] px-6 py-5 text-left text-white transition-colors hover:border-[#DC415F]"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5">
              <Cpu className="h-5 w-5 text-[#DC415F]" />
            </div>
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#F5B0BE]">
                04 / PERMANENT EXHIBITION · 17 INTERACTIVE GALLERIES
              </div>
              <div className="font-display text-lg font-bold">
                Software Museum: CPU Pipelines, Stack Frames, NVMe, TCP, B+Trees &amp; Vector RAG
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DC415F] px-4 py-2 font-mono text-[11px] font-bold text-white transition-transform group-hover:translate-x-0.5">
            Tour All 17 Exhibits <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>
      </section>

      {/* 4. SYSTEM ARCHITECTURE ACCORDION & TELEMETRY WAVE */}
      <section className="overflow-hidden rounded-[2rem] border border-white/10 bg-[#16161B] p-6 text-white shadow-xl sm:p-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="editorial-kicker text-[#DC415F]">PLATFORM TELEMETRY</div>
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

        <div className="mt-8 border-t border-white/10 pt-4">
          <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-zinc-400">
            <span>EXECUTION SANDBOX · RUNTIME TELEMETRY</span>
            <span className="inline-flex items-center gap-1.5 text-[#F5B0BE]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#DC415F]" /> READY
            </span>
          </div>
          <DotMatrixWaveCanvas reducedMotion={reducedMotion} height={88} />
        </div>
      </section>
    </div>
  );
};
