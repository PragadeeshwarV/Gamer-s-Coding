import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Code2,
  Cpu,
  Download,
  MessageSquare,
  Terminal,
} from 'lucide-react';
import { apiClient, type MayuraCustomizationConfig } from '../services/api';
import { ScrollInkParagraph } from './scene3d/EditorialScenePrimitives';
import { CodingLaunchDock } from './scene3d/CodingLaunchDock';
import { StudioHardwareScene, type StudioFocusMode } from './scene3d/StudioHardwareScene';
import { SystemArchitectureShowcase } from './scene3d/SystemArchitectureShowcase';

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
    title: 'Isolated execution sandboxes',
    summary:
      'Execute and trace 17 programming languages inside isolated processes — inspecting stack frames, memory pointers, SQL query tables, and compiler errors without risking the host.',
    metric: '17 languages · step-by-step trace',
  },
  {
    code: '02',
    title: 'Retrieval-grounded AI and ML analytics',
    summary:
      'Index study notes, documentation, and source files into a strict per-user RAG pipeline with verified citations, while deterministic clustering identifies weak concepts for revision.',
    metric: 'Per-user vector search · weakness clustering',
  },
  {
    code: '03',
    title: 'Structured interviews and live rooms',
    summary:
      'Move between clearly labelled AI practice panels and real multi-user WebRTC video rooms — complete with consented 30-minute expiring recordings and optional strict mode.',
    metric: 'WebRTC rooms · 30-minute retention window',
  },
];

const DESTINATIONS: Array<{
  id: StudioFocusMode;
  label: string;
  subtitle: string;
  previewLine: string;
  description: string;
  cta: string;
}> = [
  {
    id: 'learn',
    label: 'Learn',
    subtitle: 'Roadmaps, interactive lessons & live tracing',
    previewLine: '13 structured tracks with line-by-line execution tracing',
    description:
      'Follow language and computer science paths that connect directly to visual stack frames, memory references, and weakness analytics.',
    cta: 'Open Learn',
  },
  {
    id: 'practice',
    label: 'Practice',
    subtitle: 'Interview simulator, coding battles & problem breakdown',
    previewLine: 'Role-calibrated AI practice, human WebRTC rooms & timed challenges',
    description:
      'Work through multi-round interview pipelines, upload problem screenshots for analysis, and benchmark code in timed or untimed sessions.',
    cta: 'Open Practice',
  },
  {
    id: 'build',
    label: 'Build',
    subtitle: 'Multi-language playground, SQLite sandbox & offline library',
    previewLine: 'Isolated execution, persistent revisions, Git & IndexedDB packs',
    description:
      'Write programs across 17 languages, query practice SQLite schemas, inspect RAG retrieval citations, and study downloaded offline packs.',
    cta: 'Open Build',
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
    <div className="space-y-16 pb-16">
      {/* 1. OPEN EDITORIAL HERO & STUDIO WORKSTATION */}
      <section className="grid grid-cols-1 items-start gap-10 pt-2 lg:grid-cols-12 lg:gap-12">
        <div className="space-y-6 lg:col-span-5 lg:pt-4">
          <p className="text-sm font-medium text-[var(--ink-secondary)]">
            Gamer&rsquo;s Coding Studio
          </p>

          <h1 className="text-4xl font-medium leading-[1.12] tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[2.85rem]">
            Learn the code. Inspect the machine.
          </h1>

          <p className="max-w-md text-base leading-relaxed text-[var(--ink-secondary)]">
            Follow structured roadmaps into a working engineering studio — trace live execution, practice realistic interviews, and build code in isolated runtimes.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              data-testid="home-open-roadmaps-btn"
              onClick={() => onNavigate('learn')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#B42343] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#941934]"
            >
              Explore Roadmaps <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('practice')}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-2.5 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:border-[#B42343]"
            >
              Practice &amp; Interviews
            </button>
          </div>

          <div className="border-t border-[var(--border-hairline)] pt-4 text-sm">
            <div className="font-medium text-[var(--ink-primary)]">{selectedMeta.label}</div>
            <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">{selectedMeta.previewLine}</div>
            {lastPos?.title && (
              <div className="mt-3 text-xs text-[var(--ink-secondary)]">
                Continue where you left off:{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('learn', lastPos.topicId)}
                  className="font-medium text-[#B42343] hover:underline"
                >
                  {lastPos.title}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          <StudioHardwareScene
            activeBay={activeBay}
            reducedMotion={reducedMotion}
            onSelectBay={setActiveBay}
            onEnterBay={(bay) => onNavigate(bay)}
          />
          <CodingLaunchDock
            badgeText={`${selectedMeta.label} workspace connected`}
            label={
              activeBay === 'learn'
                ? 'Open Roadmaps & Tracer'
                : activeBay === 'practice'
                ? 'Enter Practice Studio'
                : 'Start Coding in Workbench'
            }
            sublabel={selectedMeta.description}
            onLaunch={() => onNavigate(activeBay === 'build' ? 'playground' : activeBay)}
            testId="studio-coding-entry-btn"
          />
        </div>
      </section>

      {/* 2. EDITORIAL STATEMENT ON WHITESPACE */}
      <section className="border-y border-[var(--border-hairline)] py-12 sm:py-16">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
          <span>Engineering workflow</span>
          <span>Synchronized across Web, Windows, and Android</span>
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

      {/* 3. LEARN · PRACTICE · BUILD — ASYMMETRIC EDITORIAL INDEX (NO BOXED 3-CARD GRID) */}
      <section className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl space-y-2">
            <h2 className="text-2xl font-medium tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Three workspaces designed for clarity
            </h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              Select a workspace to preview it on the workstation monitor above, or open it directly.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('download')}
            className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ink-primary)] hover:text-[#B42343]"
          >
            <Download className="h-4 w-4 text-[#B42343]" />
            Windows &amp; Android installers
          </button>
        </div>

        <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
          {DESTINATIONS.map((dest) => {
            const selected = activeBay === dest.id;
            return (
              <button
                key={dest.id}
                type="button"
                onMouseEnter={() => setActiveBay(dest.id)}
                onFocus={() => setActiveBay(dest.id)}
                onClick={() => onNavigate(dest.id)}
                className="group grid w-full grid-cols-1 items-baseline gap-3 py-6 text-left transition-colors md:grid-cols-12 md:gap-8"
              >
                <div className="md:col-span-3">
                  <span
                    className={`text-xl font-medium tracking-tight transition-colors sm:text-2xl ${
                      selected
                        ? 'text-[#B42343]'
                        : 'text-[var(--ink-primary)] group-hover:text-[#B42343]'
                    }`}
                  >
                    {dest.label}
                  </span>
                </div>
                <div className="md:col-span-3 text-sm font-medium text-[var(--ink-primary)]">
                  {dest.subtitle}
                </div>
                <div className="md:col-span-4 text-sm leading-relaxed text-[var(--ink-secondary)]">
                  {dest.description}
                </div>
                <div className="md:col-span-2 flex items-center justify-start md:justify-end">
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#B42343]">
                    {dest.cta}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <div className="space-y-1">
            <div className="text-base font-medium text-[var(--ink-primary)]">
              Software Museum — 17 Interactive Hardware &amp; Systems Exhibits
            </div>
            <p className="text-sm text-[var(--ink-secondary)]">
              Inspect CPU pipelines, stack frames, NVMe controllers, TCP flow, B+Trees, and vector search.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('museum')}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:border-[#B42343] hover:text-[#B42343]"
          >
            <Cpu className="h-4 w-4" />
            Explore all 17 exhibits
          </button>
        </div>
      </section>

      {/* 4. SYSTEM ARCHITECTURE: MATTE EDITORIAL SECTION (NO OUTER CARD BOX) */}
      <section className="-mx-4 bg-[#161618] px-4 py-14 text-[#F4F3EF] sm:-mx-6 sm:px-10 sm:py-16 lg:rounded-xl lg:mx-0">
        <div className="mb-10 flex flex-col justify-between gap-6 border-b border-white/10 pb-8 lg:flex-row lg:items-end">
          <div className="max-w-xl space-y-3">
            <p className="text-xs font-medium text-zinc-400">System architecture</p>
            <h2 className="text-2xl font-medium tracking-tight text-white sm:text-3xl">
              Engineered for verifiable practice, never shallow demos.
            </h2>
            <p className="text-sm leading-relaxed text-zinc-300">
              Every user program, RAG citation, ML weakness cluster, interview transcript, and build specification persists under strict authenticated ownership.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-2 rounded-lg bg-[#B42343] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#941934]"
            >
              <MessageSquare className="h-4 w-4" />
              Open AI Mentor Chats
            </button>
            <button
              type="button"
              onClick={() => onNavigate('code')}
              className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-4 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/10"
            >
              <Code2 className="h-4 w-4" />
              Code Tracer
            </button>
            <button
              type="button"
              onClick={() => onNavigate('playground')}
              className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-4 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/10"
            >
              <Terminal className="h-4 w-4" />
              Playground
            </button>
          </div>
        </div>

        <SystemArchitectureShowcase items={ARCHITECTURE_STEPS} reducedMotion={reducedMotion} />
      </section>
    </div>
  );
};
