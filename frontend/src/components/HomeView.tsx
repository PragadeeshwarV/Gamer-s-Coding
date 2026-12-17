import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Code2,
  Compass,
  Flame,
  History,
  Layers,
  Play,
  Sparkles,
} from 'lucide-react';
import { SPRING_SNAPPY } from '@engine/themeTokens';
import { apiClient } from '../services/api';

interface Props {
  reducedMotion: boolean;
  onNavigate: (view: 'home' | 'question' | 'code' | 'playgrounds' | 'tools') => void;
  onLoadCodeSample: (code: string) => void;
}

const HERO_STEPS = [
  { line: 1, code: 'a = 10', a: 10, b: null as number | null, c: null as number | null, note: 'Created box `a` and placed 10 inside.' },
  { line: 2, code: 'b = 5', a: 10, b: 5, c: null as number | null, note: 'Created box `b` and placed 5 inside.' },
  { line: 3, code: 'c = a + b', a: 10, b: 5, c: 15, note: 'Added 10 + 5 = 15, then stored 15 in box `c`.' },
  { line: 4, code: 'a = 20', a: 20, b: 5, c: 15, note: 'Updated `a` from 10 to 20 (`c` stays 15!).' },
];

export const HomeView: React.FC<Props> = ({ reducedMotion, onNavigate, onLoadCodeSample }) => {
  const [heroIdx, setHeroIdx] = useState(0);
  const [sessions, setSessions] = useState<Array<{ id: string; title: string; mode: string; content: string }>>([]);
  const [progress, setProgress] = useState<{ xp: number; streakDays: number; tracesRun: number } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setHeroIdx((i) => (i + 1) % HERO_STEPS.length);
    }, 2200);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    void apiClient.listSessions().then((r) => setSessions(r.sessions.slice(0, 4))).catch(() => {});
    void apiClient.getProgress().then((p) => setProgress(p)).catch(() => {});
  }, []);

  const step = HERO_STEPS[heroIdx];

  return (
    <div className="space-y-8">
      {/* Hero Section: Warm Paper Editorial + Live Interactive Execution Preview */}
      <section className="grid grid-cols-1 gap-6 rounded-3xl border border-[#E5DFD5] bg-white p-6 shadow-xs lg:grid-cols-12 lg:p-8">
        <div className="flex flex-col justify-center space-y-5 lg:col-span-6">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1E3A8A]">
            <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
            Don’t just read code. Watch it happen.
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-[#1C1917] sm:text-4xl">
            See every variable, loop, and pointer come alive.
          </h1>

          <p className="text-base leading-relaxed text-[#57534E]">
            Built for 6th-grade beginners, computer science students, LeetCode learners, and engineers exploring unfamiliar codebases. Paste a question or code—watch real execution step by step.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('question')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white shadow-xs hover:bg-[#1D4ED8]"
            >
              <Compass className="h-4 w-4" />
              Understand a Question
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('code')}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] px-5 py-3 text-sm font-semibold text-[#1C1917] hover:bg-[#F3EFE9]"
            >
              <Code2 className="h-4 w-4 text-[#D97706]" />
              Understand My Code
            </button>
          </div>
        </div>

        {/* Live Moving Visual Execution Preview */}
        <div className="rounded-2xl border border-[#E5DFD5] bg-[#FAF8F5] p-5 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#57534E]">
              Live Execution Preview
            </span>
            <button
              type="button"
              onClick={() => {
                onLoadCodeSample('a = 10\nb = 5\nc = a + b\na = 20\nprint("c =", c, "a =", a)');
                onNavigate('code');
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#2563EB] border border-[#DBEAFE] hover:bg-[#EFF6FF]"
            >
              <Play className="h-3 w-3" /> Edit &amp; Run Yourself
            </button>
          </div>

          <div className="space-y-1.5 rounded-xl border border-[#E5DFD5] bg-white p-3 font-mono text-xs">
            {HERO_STEPS.map((hs, idx) => (
              <div
                key={hs.line}
                onClick={() => setHeroIdx(idx)}
                className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 transition-colors ${
                  idx === heroIdx ? 'bg-[#EFF6FF] font-bold text-[#1E3A8A]' : 'text-[#57534E] hover:bg-[#FAF8F5]'
                }`}
              >
                <span>
                  <span className="mr-2 opacity-50">{hs.line}</span>
                  {hs.code}
                </span>
                {idx === heroIdx && <span className="text-[10px] text-[#2563EB]">● active</span>}
              </div>
            ))}
          </div>

          {/* Animated Variable Boxes */}
          <div className="mt-4 grid grid-cols-3 gap-3">
            {[
              { name: 'a', val: step.a },
              { name: 'b', val: step.b },
              { name: 'c', val: step.c },
            ].map((box) => (
              <div
                key={box.name}
                className={`rounded-xl border bg-white p-3 text-center transition-all ${
                  box.val !== null ? 'border-[#93C5FD] shadow-2xs' : 'border-dashed border-[#D6D3D1] opacity-50'
                }`}
              >
                <div className="text-[11px] font-bold text-[#2563EB]">var {box.name}</div>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={String(box.val)}
                    initial={reducedMotion ? false : { y: -10, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 10, opacity: 0 }}
                    transition={SPRING_SNAPPY}
                    className="mt-1 font-mono text-xl font-extrabold text-[#1C1917]"
                  >
                    {box.val === null ? '—' : box.val}
                  </motion.div>
                </AnimatePresence>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-2 text-xs font-medium text-[#1E3A8A]">
            {step.note}
          </div>
        </div>
      </section>

      {/* Two Primary Experiences */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <button
          type="button"
          onClick={() => onNavigate('question')}
          className="group rounded-2xl border border-[#E5DFD5] bg-white p-6 text-left shadow-xs transition-all hover:border-[#2563EB] hover:shadow-md"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
            <Compass className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-[#1C1917]">A. Understand a Question</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
            Paste any LeetCode or textbook prompt. Decode every sentence, learn terms like <em>Node</em> and <em>Pointer</em> visually, walk through animated examples, and build your solution step by step.
          </p>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] group-hover:translate-x-1 transition-transform">
            Open Question &amp; LeetCode Studio <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('code')}
          className="group rounded-2xl border border-[#E5DFD5] bg-white p-6 text-left shadow-xs transition-all hover:border-[#D97706] hover:shadow-md"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFFBEB] text-[#D97706]">
            <Code2 className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-[#1C1917]">B. Understand My Code</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
            Paste code, upload files, or inspect large multi-file projects. Watch Stack &amp; Heap memory, conditionals, loops, recursion trees, and errors explained from absolute zero.
          </p>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#D97706] group-hover:translate-x-1 transition-transform">
            Open Execution &amp; Codebase Studio <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>
      </section>

      {/* Popular Concepts & Playgrounds Strip */}
      <section className="rounded-2xl border border-[#E5DFD5] bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-[#1C1917]">
              <Layers className="h-4 w-4 text-[#9333EA]" />
              Explore Interactive Concept Playgrounds
            </h3>
            <p className="text-xs text-[#57534E]">Hands-on sandboxes for every foundational data structure and algorithm</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('playgrounds')}
            className="text-xs font-bold text-[#2563EB] hover:underline"
          >
            Open All 10 Playgrounds →
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
          {[
            'Variables',
            'Loops',
            'Arrays',
            'Linked List',
            'Stack & Queue',
            'Binary Tree',
            'Recursion',
            'Sorting',
            'Binary Search',
            'Memory Map',
          ].map((label) => (
            <button
              key={label}
              type="button"
              onClick={() => onNavigate('playgrounds')}
              className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] px-3 py-2.5 text-left text-xs font-semibold text-[#1C1917] hover:border-[#9333EA] hover:bg-[#FAF5FF]"
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Bottom Grid: Recent Sessions & Learning Progress */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-[#E5DFD5] bg-white p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
            <History className="h-4 w-4 text-[#2563EB]" />
            Recent Learning Sessions
          </h3>
          <div className="mt-3 space-y-2">
            {sessions.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onLoadCodeSample(s.content);
                  onNavigate('code');
                }}
                className="flex w-full items-center justify-between rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] px-3 py-2 text-left text-xs hover:bg-[#EFF6FF]"
              >
                <span className="font-semibold text-[#1C1917]">{s.title}</span>
                <span className="rounded bg-white px-2 py-0.5 text-[10px] uppercase text-[#57534E]">
                  {s.mode}
                </span>
              </button>
            ))}
            {sessions.length === 0 && (
              <p className="text-xs text-[#78716C]">
                Run or save any trace in Understand My Code to resume it anytime from here.
              </p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5DFD5] bg-white p-5 flex flex-col justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
              <Flame className="h-4 w-4 text-[#D97706]" />
              Your Learning Momentum
            </h3>
            <p className="mt-1 text-xs text-[#57534E]">
              {progress
                ? `${progress.xp} XP earned • ${progress.streakDays} day streak • ${progress.tracesRun} visual traces completed`
                : 'Track XP, complete challenges, and unlock visual coding badges.'}
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('tools')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1C1917] px-4 py-2 text-xs font-semibold text-white"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Challenges, Glossary &amp; Notes
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
