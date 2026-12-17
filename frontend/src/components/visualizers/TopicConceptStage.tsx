import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Cpu, Database, Globe, Network, Pause, Play, RotateCcw, SkipForward, Sparkles } from 'lucide-react';
import { SPRING_SNAPPY } from '@engine/themeTokens';
import { BrandCustomIcon } from '../BrandSystem';

interface Props {
  theme: 'neural_net' | 'network' | 'database' | 'os_scheduler' | 'web_assembly' | 'custom_flow';
  title: string;
  reducedMotion?: boolean;
}

export const TopicConceptStage: React.FC<Props> = ({ theme, title, reducedMotion = false }) => {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  const maxSteps = 4;

  useEffect(() => {
    setStep(0);
    setPlaying(false);
  }, [theme, title]);

  useEffect(() => {
    if (!playing) return;
    if (step >= maxSteps - 1) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setStep((s) => s + 1), 1300);
    return () => window.clearTimeout(t);
  }, [playing, step]);

  const controls = (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            setStep(0);
          }}
          title="Replay"
          className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            if (step >= maxSteps - 1) setStep(0);
            setPlaying((p) => !p);
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-[#0D9488] px-3 py-1.5 text-xs font-bold text-white"
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {playing ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          disabled={step >= maxSteps - 1}
          onClick={() => {
            setPlaying(false);
            setStep((s) => Math.min(maxSteps - 1, s + 1));
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40"
        >
          Next <SkipForward className="h-3.5 w-3.5" />
        </button>
      </div>
      <span className="font-mono text-xs font-semibold text-[var(--ink-secondary)]">
        Step {step + 1} / {maxSteps}
      </span>
    </div>
  );

  // 1. Artificial Intelligence — Neural Network
  if (theme === 'neural_net') {
    const inputs = [
      { x: 60, y: 60, label: '0.8' },
      { x: 60, y: 140, label: '0.4' },
    ];
    const hidden = [
      { x: 200, y: 40, label: 'H1' },
      { x: 200, y: 100, label: 'H2' },
      { x: 200, y: 160, label: 'H3' },
    ];
    const output = { x: 340, y: 100, label: step >= 3 ? '94%' : '?' };
    const captions = [
      'Inputs (0.8 and 0.4) enter the input neurons.',
      'Weighted signals travel along connections into the hidden layer.',
      'Hidden neurons light up as patterns combine.',
      'Output neuron produces the final AI prediction (94% Match)!',
    ];

    return (
      <div className="space-y-3 rounded-2xl border border-[#0D9488]/30 bg-[#F0FDFA] p-4 dark:bg-[#042F2E]/35">
        <div className="flex items-center gap-2 text-sm font-bold text-[#0F766E] dark:text-[#5EEAD4]">
          <Sparkles className="h-4 w-4" />
          Neural Network Signal Flow
        </div>
        <svg viewBox="0 0 400 200" className="h-48 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          {inputs.map((inp, ii) =>
            hidden.map((hid, hi) => (
              <line
                key={`ih-${ii}-${hi}`}
                x1={inp.x}
                y1={inp.y}
                x2={hid.x}
                y2={hid.y}
                stroke={step >= 1 ? '#0D9488' : '#CBD5E1'}
                strokeWidth={step === 1 ? 2.8 : 1.6}
                strokeDasharray={step === 1 && !reducedMotion ? '5 4' : undefined}
              />
            ))
          )}
          {hidden.map((hid, hi) => (
            <line
              key={`ho-${hi}`}
              x1={hid.x}
              y1={hid.y}
              x2={output.x}
              y2={output.y}
              stroke={step >= 2 ? '#2563EB' : '#CBD5E1'}
              strokeWidth={step >= 2 ? 2.8 : 1.6}
            />
          ))}

          {inputs.map((n, i) => (
            <g key={`i-${i}`}>
              <circle cx={n.x} cy={n.y} r="18" fill={step >= 0 ? '#CCFBF1' : '#fff'} stroke="#0D9488" strokeWidth="2.5" />
              <text x={n.x} y={n.y + 4} textAnchor="middle" className="font-mono text-xs font-bold fill-[#0F766E]">
                {n.label}
              </text>
            </g>
          ))}
          {hidden.map((n, i) => (
            <g key={`h-${i}`}>
              <circle
                cx={n.x}
                cy={n.y}
                r="17"
                fill={step >= 2 ? '#0D9488' : '#FFFFFF'}
                stroke="#0D9488"
                strokeWidth="2.5"
              />
              <text
                x={n.x}
                y={n.y + 4}
                textAnchor="middle"
                className={`font-mono text-xs font-bold ${step >= 2 ? 'fill-white' : 'fill-[#1C1917]'}`}
              >
                {n.label}
              </text>
            </g>
          ))}
          <g>
            <circle
              cx={output.x}
              cy={output.y}
              r="22"
              fill={step >= 3 ? '#2563EB' : '#FFFFFF'}
              stroke="#2563EB"
              strokeWidth="2.5"
            />
            <text
              x={output.x}
              y={output.y + 4}
              textAnchor="middle"
              className={`font-mono text-xs font-bold ${step >= 3 ? 'fill-white' : 'fill-[#1C1917]'}`}
            >
              {output.label}
            </text>
          </g>
        </svg>
        <p className="text-xs font-semibold text-[#0F766E] dark:text-[#99F6E4]">{captions[step]}</p>
        {controls}
      </div>
    );
  }

  // 2. Networking — Packet Travel
  if (theme === 'network') {
    const nodes = [
      { label: 'Your Laptop', x: 55 },
      { label: 'Router 1', x: 160 },
      { label: 'Router 2', x: 265 },
      { label: 'Web Server', x: 365 },
    ];
    const captions = [
      'Your laptop prepares a small request packet (GET /lesson).',
      'Packet travels through Router 1.',
      'Router 2 forwards the packet toward the destination IP.',
      'Server receives the packet and sends back the webpage!',
    ];
    return (
      <div className="space-y-3 rounded-2xl border border-[#2563EB]/30 bg-[#EFF6FF] p-4 dark:bg-[#1E3A8A]/30">
        <div className="flex items-center gap-2 text-sm font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
          <Network className="h-4 w-4" />
          Data Packet Journey Across the Network
        </div>
        <svg viewBox="0 0 420 130" className="h-36 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <line x1="55" y1="65" x2="365" y2="65" stroke="#93C5FD" strokeWidth="3" strokeDasharray="6 4" />
          {nodes.map((n, idx) => (
            <g key={n.label}>
              <rect
                x={n.x - 36}
                y={42}
                width="72"
                height="46"
                rx="10"
                fill={step >= idx ? '#DBEAFE' : '#FFFFFF'}
                stroke={step === idx ? '#2563EB' : '#94A3B8'}
                strokeWidth={step === idx ? 2.8 : 1.8}
              />
              <text x={n.x} y={69} textAnchor="middle" className="font-sans text-[10px] font-bold fill-[#1E3A8A]">
                {n.label}
              </text>
            </g>
          ))}
          <motion.g
            animate={{ x: nodes[step].x - 55 }}
            transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
          >
            <rect x="42" y="14" width="26" height="16" rx="4" fill="#F59E0B" />
            <text x="55" y="25" textAnchor="middle" className="font-mono text-[8px] font-bold fill-white">
              PKT
            </text>
          </motion.g>
        </svg>
        <p className="text-xs font-semibold text-[#1E3A8A] dark:text-[#DBEAFE]">{captions[step]}</p>
        {controls}
      </div>
    );
  }

  // 3. Operating Systems — Process Scheduler
  if (theme === 'os_scheduler') {
    const stages = [
      { ready: ['MusicApp', 'Browser', 'Compiler'], cpu: 'Idle', done: [] as string[], note: 'Processes wait in the Ready Queue for a turn on the CPU.' },
      { ready: ['Browser', 'Compiler'], cpu: 'MusicApp', done: [] as string[], note: 'Scheduler gives MusicApp a fast CPU time slice.' },
      { ready: ['Compiler', 'MusicApp'], cpu: 'Browser', done: [] as string[], note: 'MusicApp rotates back; Browser runs next!' },
      { ready: ['MusicApp'], cpu: 'Compiler', done: ['Browser'], note: 'Browser finishes; Compiler takes its turn seamlessly.' },
    ];
    const cur = stages[step];
    return (
      <div className="space-y-3 rounded-2xl border border-[#D97706]/30 bg-[#FFFBEB] p-4 dark:bg-[#78350F]/30">
        <div className="flex items-center gap-2 text-sm font-bold text-[#92400E] dark:text-[#FCD34D]">
          <Cpu className="h-4 w-4" />
          OS CPU Process Scheduler (Round Robin)
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
            <div className="mb-2 font-bold text-[var(--ink-secondary)]">Ready Queue</div>
            <div className="space-y-1.5">
              {cur.ready.map((p) => (
                <div key={p} className="rounded-lg bg-[var(--bg-muted)] px-2.5 py-1.5 font-mono font-semibold">
                  {p}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border-2 border-[#D97706] bg-white p-3 text-center">
            <div className="mb-2 font-bold text-[#B45309]">CPU Core</div>
            <motion.div
              key={cur.cpu}
              initial={reducedMotion ? false : { scale: 0.88, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="rounded-lg bg-[#FEF3C7] px-3 py-3 font-mono text-sm font-bold text-[#78350F]"
            >
              {cur.cpu}
            </motion.div>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
            <div className="mb-2 font-bold text-[#059669]">Completed</div>
            <div className="space-y-1.5">
              {cur.done.length > 0 ? (
                cur.done.map((p) => (
                  <div key={p} className="inline-flex w-full items-center gap-1.5 rounded-lg bg-[#ECFDF5] px-2.5 py-1.5 font-mono font-bold text-[#065F46]">
                    <BrandCustomIcon kind="check" size={13} /> {p}
                  </div>
                ))
              ) : (
                <div className="italic text-[var(--ink-secondary)]">(in progress)</div>
              )}
            </div>
          </div>
        </div>
        <p className="text-xs font-semibold text-[#92400E] dark:text-[#FDE68A]">{cur.note}</p>
        {controls}
      </div>
    );
  }

  // 4. Databases — Table & Filter Animation
  if (theme === 'database') {
    const rows = [
      { id: 1, name: 'Aarav', score: 92 },
      { id: 2, name: 'Maya', score: 78 },
      { id: 3, name: 'Kai', score: 95 },
    ];
    const visibleRows = step === 0 ? [] : step === 1 ? rows.slice(0, 2) : rows;
    const filterActive = step === 3;
    const captions = [
      '1. CREATE TABLE students (id, name, score).',
      '2. INSERT adds Aarav (92) and Maya (78) as rows.',
      '3. INSERT adds Kai (95).',
      '4. SELECT * WHERE score >= 90 highlights matching rows!',
    ];
    return (
      <div className="space-y-3 rounded-2xl border border-[#0891B2]/30 bg-[#ECFEFF] p-4 dark:bg-[#083344]/40">
        <div className="flex items-center gap-2 text-sm font-bold text-[#164E63] dark:text-[#67E8F9]">
          <Database className="h-4 w-4" />
          Database Table &amp; Row Query
        </div>
        <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-muted)]">
              <tr>
                <th className="px-3 py-2">id</th>
                <th className="px-3 py-2">name</th>
                <th className="px-3 py-2">score</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((r) => {
                const match = filterActive && r.score >= 90;
                return (
                  <tr
                    key={r.id}
                    className={match ? 'bg-[#CFFAFE] font-bold text-[#164E63]' : 'border-b border-[var(--border-hairline)]'}
                  >
                    <td className="px-3 py-2">{r.id}</td>
                    <td className="px-3 py-2">{r.name}</td>
                    <td className="px-3 py-2">{r.score}</td>
                  </tr>
                );
              })}
              {visibleRows.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-3 py-3 italic opacity-60">
                    (Empty table ready for rows)
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-xs font-semibold text-[#164E63] dark:text-[#A5F3FC]">{captions[step]}</p>
        {controls}
      </div>
    );
  }

  // 5. Web Development — Browser Assembly
  if (theme === 'web_assembly') {
    const captions = [
      '1. Empty browser tab ready to build.',
      '2. HTML adds the heading and paragraph structure.',
      '3. CSS adds colors, card padding, and clean borders.',
      '4. JavaScript powers the interactive button!',
    ];
    return (
      <div className="space-y-3 rounded-2xl border border-[#DB2777]/30 bg-[#FDF2F8] p-4 dark:bg-[#500724]/30">
        <div className="flex items-center gap-2 text-sm font-bold text-[#831843] dark:text-[#FBCFE8]">
          <Globe className="h-4 w-4" />
          Webpage Assembly (HTML + CSS + JS)
        </div>
        <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-white p-4 text-[#1C1917]">
          <div className="mb-3 flex items-center gap-1.5 border-b pb-2 text-[10px] text-[#64748B]">
            <span className="h-2 w-2 rounded-full bg-[#EF4444]" />
            <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
            <span className="h-2 w-2 rounded-full bg-[#10B981]" />
            <span className="ml-2 font-mono">gamers-coding.app</span>
          </div>
          {step >= 1 ? (
            <div className={step >= 2 ? 'rounded-xl border-2 border-[#3B82F6] bg-[#EFF6FF] p-4' : 'space-y-1'}>
              <div className="text-base font-bold text-[#1E3A8A]">Hello, Web Builder!</div>
              <p className="text-xs text-[#475569]">HTML builds structure; CSS styles it.</p>
              {step >= 3 && (
                <button
                  type="button"
                  className="mt-2 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-bold text-white"
                >
                  Interactive JS Button!
                </button>
              )}
            </div>
          ) : (
            <div className="py-4 text-center text-xs italic text-[#94A3B8]">Blank Browser Canvas</div>
          )}
        </div>
        <p className="text-xs font-semibold text-[#831843] dark:text-[#FBCFE8]">{captions[step]}</p>
        {controls}
      </div>
    );
  }

  // 6. Custom Topic Flow
  const flowStages = ['Input Data', 'Core Rule / Process', 'Output Result', 'Practice Ready!'];
  return (
    <div className="space-y-3 rounded-2xl border border-[#0D9488]/30 bg-[#F0FDFA] p-4 dark:bg-[#042F2E]/35">
      <div className="text-sm font-bold text-[#0F766E] dark:text-[#5EEAD4]">
        Visual Concept Map: {title}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {flowStages.map((lbl, idx) => (
          <div
            key={lbl}
            className={`rounded-xl border p-3 text-center text-xs font-bold transition-all ${
              idx <= step
                ? 'border-[#0D9488] bg-white text-[#0F766E] shadow-2xs'
                : 'border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] opacity-55'
            }`}
          >
            {lbl}
          </div>
        ))}
      </div>
      {controls}
    </div>
  );
};
