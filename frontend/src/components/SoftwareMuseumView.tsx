/**
 * Software Museum — Gamer's Coding
 *
 * Five interactive exhibits that explain how software works at a beginner level.
 * Each exhibit uses the existing design system (Tailwind CSS variables, Framer Motion,
 * SPRING_SNAPPY from themeTokens) and matches the professional tone of the rest of the app.
 *
 * Exhibits:
 *   1. How a CPU Executes Code   — fetch → decode → execute pipeline, step by step
 *   2. How Memory Works          — stack vs heap, with visual allocation / deallocation
 *   3. How Databases Store Data  — B-tree page structure and a simple SELECT simulation
 *   4. How Networks Communicate  — HTTP request/response with DNS, TCP handshake
 *   5. How AI Systems Learn      — gradient descent with an interactive loss curve
 *
 * Design decisions:
 *   - No cartoon graphics, no game mechanics, no confetti, no floating objects.
 *   - Every animation has a purpose: it illustrates the concept, not just decorates.
 *   - Reduced-motion respected throughout.
 *   - Self-contained state only — no backend calls needed.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Binary,
  Brain,
  ChevronLeft,
  ChevronRight,
  CircuitBoard,
  Database,
  Network,
  Play,
  RotateCcw,
  Server,
} from 'lucide-react';
import { SPRING_GENTLE, SPRING_SNAPPY } from '@engine/themeTokens';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ExhibitMeta {
  id: string;
  title: string;
  tagline: string;
  icon: React.ReactNode;
  accentColor: string; // Tailwind class fragment for borders/badges
  accentHex: string;
}

// ---------------------------------------------------------------------------
// Exhibit catalogue
// ---------------------------------------------------------------------------

const EXHIBITS: ExhibitMeta[] = [
  {
    id: 'cpu',
    title: 'How a CPU Executes Code',
    tagline: 'The fetch–decode–execute cycle, one instruction at a time',
    icon: <CircuitBoard className="h-5 w-5" />,
    accentColor: 'border-[#1D4ED8]/30 text-[#1D4ED8] dark:text-[#93C5FD]',
    accentHex: '#1D4ED8',
  },
  {
    id: 'memory',
    title: 'How Memory Works',
    tagline: 'Stack frames grow and shrink; the heap holds everything else',
    icon: <Binary className="h-5 w-5" />,
    accentColor: 'border-[#7C3AED]/30 text-[#7C3AED] dark:text-[#C4B5FD]',
    accentHex: '#7C3AED',
  },
  {
    id: 'database',
    title: 'How Databases Store Data',
    tagline: 'B-tree pages, rows, and how a SELECT finds your record',
    icon: <Database className="h-5 w-5" />,
    accentColor: 'border-[#0891B2]/30 text-[#0891B2] dark:text-[#67E8F9]',
    accentHex: '#0891B2',
  },
  {
    id: 'network',
    title: 'How Networks Communicate',
    tagline: 'DNS lookup → TCP handshake → HTTP request → response',
    icon: <Network className="h-5 w-5" />,
    accentColor: 'border-[#059669]/30 text-[#059669] dark:text-[#6EE7B7]',
    accentHex: '#059669',
  },
  {
    id: 'ai',
    title: 'How AI Systems Learn',
    tagline: 'Gradient descent: nudging weights down the loss curve',
    icon: <Brain className="h-5 w-5" />,
    accentColor: 'border-[#D97706]/30 text-[#D97706] dark:text-[#FCD34D]',
    accentHex: '#D97706',
  },
];

// ---------------------------------------------------------------------------
// Exhibit 1 — CPU
// ---------------------------------------------------------------------------

type CpuPhase = 'idle' | 'fetch' | 'decode' | 'execute' | 'writeback' | 'done';

const CPU_PROGRAM = [
  { asm: 'LOAD  R1, #5', description: 'Load the constant 5 into register R1', result: 'R1 = 5' },
  { asm: 'LOAD  R2, #3', description: 'Load the constant 3 into register R2', result: 'R2 = 3' },
  { asm: 'ADD   R3, R1, R2', description: 'Add R1 and R2, put the result in R3', result: 'R3 = 8' },
  { asm: 'STORE R3, MEM[0]', description: 'Write R3\'s value to memory address 0', result: 'MEM[0] = 8' },
  { asm: 'HALT', description: 'Stop execution', result: 'CPU halted' },
];

const CPU_PHASES: { phase: CpuPhase; label: string; detail: string }[] = [
  { phase: 'fetch', label: 'Fetch', detail: 'The Program Counter (PC) points to the next instruction. The CPU reads that instruction from memory into the Instruction Register (IR).' },
  { phase: 'decode', label: 'Decode', detail: 'The Control Unit breaks the instruction into parts: the operation (opcode) and the operands (registers or constants it needs).' },
  { phase: 'execute', label: 'Execute', detail: 'The Arithmetic Logic Unit (ALU) performs the operation — loading a value, adding numbers, or comparing results.' },
  { phase: 'writeback', label: 'Write Back', detail: 'The result is written back to a register or main memory. The Program Counter advances to the next instruction.' },
];

function CpuExhibit({ reducedMotion }: { reducedMotion: boolean }) {
  const [instrIdx, setInstrIdx] = useState(0);
  const [phaseIdx, setPhaseIdx] = useState(-1); // -1 = idle
  const [registers, setRegisters] = useState({ R1: '—', R2: '—', R3: '—' });
  const [mem, setMem] = useState<string>('—');
  const [running, setRunning] = useState(false);
  const timerRef = useRef<number | null>(null);

  const reset = useCallback(() => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    setInstrIdx(0);
    setPhaseIdx(-1);
    setRegisters({ R1: '—', R2: '—', R3: '—' });
    setMem('—');
    setRunning(false);
  }, []);

  const advancePhase = useCallback(() => {
    // Keep all state transitions at the callback level (never inside an updater)
    // so React StrictMode's double-invocation of updaters cannot apply side
    // effects twice.
    const next = phaseIdx + 1;
    if (next < CPU_PHASES.length) {
      setPhaseIdx(next);
      return;
    }

    const instr = CPU_PROGRAM[instrIdx];
    if (instr) {
      const updated = { ...registers };
      if (instr.result.startsWith('R1')) updated.R1 = instr.result.split('= ')[1];
      else if (instr.result.startsWith('R2')) updated.R2 = instr.result.split('= ')[1];
      else if (instr.result.startsWith('R3')) updated.R3 = instr.result.split('= ')[1];
      setRegisters(updated);
      if (instr.result.startsWith('MEM')) setMem(instr.result.split('= ')[1]);
    }
    setPhaseIdx(-1); // idle between instructions
    if (instrIdx + 1 >= CPU_PROGRAM.length) {
      setRunning(false);
    } else {
      setInstrIdx(instrIdx + 1);
    }
  }, [phaseIdx, instrIdx, registers]);

  useEffect(() => {
    if (!running) return;
    const delay = reducedMotion ? 180 : 820;
    timerRef.current = window.setTimeout(advancePhase, delay);
    return () => { if (timerRef.current !== null) clearTimeout(timerRef.current); };
  }, [running, phaseIdx, advancePhase, reducedMotion]);

  const currentPhase = phaseIdx >= 0 ? CPU_PHASES[phaseIdx] : null;
  const currentInstr = CPU_PROGRAM[instrIdx];
  const isDone = instrIdx >= CPU_PROGRAM.length - 1 && phaseIdx === -1 && registers.R3 !== '—';

  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--ink-secondary)] leading-relaxed max-w-2xl">
        Every program, no matter how complex, is broken into tiny instructions. The CPU runs the same four-step cycle billions of times per second to execute them all.
      </p>

      {/* Controls */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={running || isDone}
          onClick={() => {
            // Show the fetch phase immediately so the button never feels dead.
            setPhaseIdx(0);
            setRunning(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
        >
          <Play className="h-3.5 w-3.5" />
          {isDone ? 'Program Complete' : running ? 'Running…' : 'Run Program'}
        </button>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-4 py-2 text-xs font-bold text-[var(--ink-primary)]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Instruction memory */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="mb-3 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">Program Memory</div>
          <div className="space-y-1">
            {CPU_PROGRAM.map((instr, i) => (
              <div
                key={i}
                className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 font-mono text-xs transition-colors ${
                  i === instrIdx && running
                    ? 'bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-[#93C5FD]'
                    : i < instrIdx
                    ? 'text-[var(--ink-secondary)] line-through opacity-50'
                    : 'text-[var(--ink-primary)]'
                }`}
              >
                <span className="w-5 text-right text-[9px] text-[var(--ink-secondary)]">{i}</span>
                <span>{instr.asm}</span>
                {i === instrIdx && running && (
                  <span className="ml-auto text-[9px] font-bold uppercase text-[#1D4ED8]">← PC</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* CPU pipeline + registers */}
        <div className="space-y-3">
          {/* Cycle phases */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="mb-3 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">CPU Pipeline Cycle</div>
            <div className="grid grid-cols-4 gap-1.5">
              {CPU_PHASES.map((p, i) => (
                <div
                  key={p.phase}
                  className={`rounded-lg border px-2 py-2 text-center text-[10px] font-bold transition-all ${
                    phaseIdx === i
                      ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-[#93C5FD]'
                      : 'border-[var(--border-hairline)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {p.label}
                </div>
              ))}
            </div>
            <AnimatePresence mode="wait">
              {currentPhase && (
                <motion.div
                  key={currentPhase.phase}
                  initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={SPRING_SNAPPY}
                  className="mt-3 rounded-xl bg-[#1D4ED8]/5 p-3 text-[11px] text-[var(--ink-primary)] leading-relaxed"
                >
                  <span className="font-bold text-[#1D4ED8] dark:text-[#93C5FD]">{currentPhase.label}: </span>
                  {currentPhase.detail}
                </motion.div>
              )}
              {!currentPhase && currentInstr && running && (
                <motion.div
                  key="instr"
                  initial={reducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2 }}
                  className="mt-3 text-[11px] text-[var(--ink-secondary)]"
                >
                  Executing: <span className="font-mono font-bold text-[var(--ink-primary)]">{currentInstr.asm}</span>
                </motion.div>
              )}
              {isDone && (
                <motion.div
                  key="done"
                  initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={SPRING_GENTLE}
                  className="mt-3 rounded-xl border border-[#059669]/30 bg-[#ECFDF5] p-3 text-[11px] font-semibold text-[#065F46] dark:bg-[#022c22] dark:text-[#6EE7B7]"
                >
                  All instructions executed. The program ran to completion.
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Registers & Memory */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="mb-3 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">Registers &amp; Memory</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.entries(registers).map(([k, v]) => (
                <div key={k} className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 py-1.5 text-center">
                  <div className="font-mono text-[10px] text-[var(--ink-secondary)]">{k}</div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[var(--ink-primary)]">{v}</div>
                </div>
              ))}
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 py-1.5 text-center">
                <div className="font-mono text-[10px] text-[var(--ink-secondary)]">MEM[0]</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-[var(--ink-primary)]">{mem}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Exhibit 2 — Memory (Stack & Heap)
// ---------------------------------------------------------------------------

interface StackFrame { fn: string; vars: Array<{ name: string; value: string }> }
interface HeapBlock { id: number; label: string; size: number; freed: boolean }

const MEMORY_STEPS: Array<{
  label: string;
  code: string;
  explanation: string;
  stack: StackFrame[];
  heap: HeapBlock[];
}> = [
  {
    label: 'Program starts',
    code: 'def main():\n    x = 10',
    explanation: 'main() is called. A new stack frame is created for it. The local variable x = 10 lives in that frame.',
    stack: [{ fn: 'main()', vars: [{ name: 'x', value: '10' }] }],
    heap: [],
  },
  {
    label: 'Allocate on heap',
    code: 'data = [1, 2, 3]  # list',
    explanation: 'Lists in Python are heap-allocated objects. The variable "data" in the stack frame holds a reference (pointer) to the actual list object on the heap.',
    stack: [{ fn: 'main()', vars: [{ name: 'x', value: '10' }, { name: 'data', value: '→ heap[0]' }] }],
    heap: [{ id: 0, label: 'list [1,2,3]', size: 3, freed: false }],
  },
  {
    label: 'Call a function',
    code: 'def double(n):\n    result = n * 2',
    explanation: 'Calling double() pushes a new frame onto the call stack. main() is paused; control passes to double(). Both frames exist simultaneously.',
    stack: [
      { fn: 'double(n=10)', vars: [{ name: 'n', value: '10' }, { name: 'result', value: '20' }] },
      { fn: 'main()', vars: [{ name: 'x', value: '10' }, { name: 'data', value: '→ heap[0]' }] },
    ],
    heap: [{ id: 0, label: 'list [1,2,3]', size: 3, freed: false }],
  },
  {
    label: 'Function returns',
    code: '    return result\n# back in main()',
    explanation: 'double() finishes. Its stack frame is popped and destroyed. main() resumes. The return value is passed back through the stack.',
    stack: [{ fn: 'main()', vars: [{ name: 'x', value: '10' }, { name: 'data', value: '→ heap[0]' }, { name: 'y', value: '20' }] }],
    heap: [{ id: 0, label: 'list [1,2,3]', size: 3, freed: false }],
  },
  {
    label: 'Memory freed (GC)',
    code: 'del data\n# garbage collected',
    explanation: 'The reference to the list is removed. Python\'s garbage collector detects no more references exist and frees the heap block. In C/C++ you would call free() manually.',
    stack: [{ fn: 'main()', vars: [{ name: 'x', value: '10' }, { name: 'y', value: '20' }] }],
    heap: [{ id: 0, label: 'list [1,2,3]', size: 3, freed: true }],
  },
];

function MemoryExhibit({ reducedMotion }: { reducedMotion: boolean }) {
  const [step, setStep] = useState(0);
  const current = MEMORY_STEPS[step];

  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--ink-secondary)] leading-relaxed max-w-2xl">
        Every running program uses two regions of memory. The <strong className="text-[var(--ink-primary)]">stack</strong> holds function call frames in a strict last-in-first-out order. The <strong className="text-[var(--ink-primary)]">heap</strong> holds objects that need to outlive a single function call.
      </p>

      {/* Step selector */}
      <div className="flex flex-wrap items-center gap-2">
        {MEMORY_STEPS.map((s, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setStep(i)}
            className={`rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              i === step
                ? 'border-[#7C3AED] bg-[#7C3AED]/10 text-[#7C3AED] dark:text-[#C4B5FD]'
                : 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:border-[#7C3AED]/50'
            }`}
          >
            {i + 1}. {s.label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={reducedMotion ? false : { opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={SPRING_SNAPPY}
          className="grid grid-cols-1 gap-4 md:grid-cols-3"
        >
          {/* Code */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[#0F172A] p-4">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Code</div>
            <pre className="font-mono text-xs leading-relaxed text-[#E2E8F0] whitespace-pre-wrap">{current.code}</pre>
          </div>

          {/* Stack */}
          <div className="rounded-2xl border border-[#7C3AED]/30 bg-[var(--bg-surface)] p-4">
            <div className="mb-3 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#7C3AED] dark:text-[#C4B5FD]">
              <Server className="h-3.5 w-3.5" />
              Call Stack (LIFO)
            </div>
            <div className="space-y-2">
              {[...current.stack].reverse().map((frame, fi) => (
                <div
                  key={fi}
                  className={`rounded-xl border p-2.5 ${
                    fi === 0
                      ? 'border-[#7C3AED]/50 bg-[#7C3AED]/5'
                      : 'border-[var(--border-hairline)] opacity-70'
                  }`}
                >
                  <div className="mb-1 font-mono text-[10px] font-bold text-[#7C3AED] dark:text-[#C4B5FD]">{frame.fn}</div>
                  {frame.vars.map((v) => (
                    <div key={v.name} className="flex items-baseline gap-1 font-mono text-[11px]">
                      <span className="text-[var(--ink-secondary)]">{v.name}</span>
                      <span className="text-[var(--ink-secondary)]">=</span>
                      <span className="font-semibold text-[var(--ink-primary)]">{v.value}</span>
                    </div>
                  ))}
                </div>
              ))}
              {current.stack.length === 0 && (
                <div className="text-center text-[11px] text-[var(--ink-secondary)]">Empty</div>
              )}
            </div>
          </div>

          {/* Heap */}
          <div className="rounded-2xl border border-[#0891B2]/30 bg-[var(--bg-surface)] p-4">
            <div className="mb-3 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#0891B2] dark:text-[#67E8F9]">
              <Database className="h-3.5 w-3.5" />
              Heap (dynamic)
            </div>
            <div className="space-y-2">
              {current.heap.map((block) => (
                <div
                  key={block.id}
                  className={`rounded-xl border p-2.5 transition-all ${
                    block.freed
                      ? 'border-dashed border-[#FCA5A5] bg-[#FEF2F2] opacity-60 dark:bg-[#3F0F0F]/40'
                      : 'border-[#0891B2]/40 bg-[#0891B2]/5'
                  }`}
                >
                  <div className="font-mono text-[10px] font-bold text-[#0891B2] dark:text-[#67E8F9]">
                    heap[{block.id}]
                  </div>
                  <div className="font-mono text-xs text-[var(--ink-primary)]">{block.label}</div>
                  {block.freed && (
                    <div className="mt-1 text-[9px] font-bold uppercase text-[#DC2626]">freed / GC'd</div>
                  )}
                </div>
              ))}
              {current.heap.length === 0 && (
                <div className="text-center text-[11px] text-[var(--ink-secondary)]">Empty</div>
              )}
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Explanation */}
      <div className="rounded-2xl border border-[#7C3AED]/20 bg-[#F5F3FF] dark:bg-[#2E1065]/30 p-4 text-sm text-[var(--ink-primary)] leading-relaxed">
        <span className="font-bold text-[#7C3AED] dark:text-[#C4B5FD]">Step {step + 1}: </span>
        {current.explanation}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Exhibit 3 — Database B-tree
// ---------------------------------------------------------------------------

interface DbRow { id: number; name: string; score: number }

const DB_ROWS: DbRow[] = [
  { id: 1, name: 'Alice', score: 92 },
  { id: 2, name: 'Bob', score: 78 },
  { id: 3, name: 'Carol', score: 88 },
  { id: 4, name: 'Dave', score: 95 },
  { id: 5, name: 'Eve', score: 71 },
  { id: 6, name: 'Frank', score: 83 },
];

type DbStep = 'idle' | 'parse' | 'plan' | 'scan' | 'found';

const DB_QUERY = "SELECT name, score FROM students WHERE id = 4;";

function DatabaseExhibit({ reducedMotion }: { reducedMotion: boolean }) {
  const [step, setStep] = useState<DbStep>('idle');
  const [scannedIdx, setScannedIdx] = useState(-1);
  const [foundRow, setFoundRow] = useState<DbRow | null>(null);
  const timerRef = useRef<number | null>(null);

  const reset = () => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    setStep('idle');
    setScannedIdx(-1);
    setFoundRow(null);
  };

  const runQuery = useCallback(() => {
    if (step !== 'idle') { reset(); return; }
    setStep('parse');
    const delay = reducedMotion ? 100 : 700;
    timerRef.current = window.setTimeout(() => {
      setStep('plan');
      timerRef.current = window.setTimeout(() => {
        setStep('scan');
        let idx = 0;
        const scanNext = () => {
          setScannedIdx(idx);
          const row = DB_ROWS[idx];
          if (row.id === 4) {
            timerRef.current = window.setTimeout(() => {
              setFoundRow(row);
              setStep('found');
            }, delay);
          } else if (idx < DB_ROWS.length - 1) {
            idx++;
            timerRef.current = window.setTimeout(scanNext, delay);
          }
        };
        timerRef.current = window.setTimeout(scanNext, delay);
      }, delay);
    }, delay);
  }, [step, reducedMotion]);

  useEffect(() => () => { if (timerRef.current !== null) clearTimeout(timerRef.current); }, []);

  const stepInfo: Record<DbStep, { label: string; detail: string }> = {
    idle: { label: 'Ready', detail: 'Enter a query to run the execution pipeline.' },
    parse: { label: 'Parse', detail: 'The SQL parser tokenises your query, checks syntax, and builds a parse tree representing the logical operation.' },
    plan: { label: 'Query Plan', detail: 'The query planner decides the fastest strategy. For a small table it chooses a sequential scan. With an index on "id" it would use a B-tree lookup directly.' },
    scan: { label: 'Table Scan', detail: 'The storage engine reads pages from disk (or the buffer pool if cached). Each row is tested against the WHERE clause.' },
    found: { label: 'Result', detail: `Row found. The database returns the projected columns (name, score) to the client and closes the cursor.` },
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--ink-secondary)] leading-relaxed max-w-2xl">
        A relational database stores rows in fixed-size pages on disk. When you run a query, it goes through four stages before returning your data.
      </p>

      {/* Query */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[#0F172A] px-4 py-2.5 font-mono text-xs text-[#67E8F9]">
          {DB_QUERY}
        </div>
        <button
          type="button"
          onClick={step === 'idle' ? runQuery : reset}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0891B2] px-4 py-2.5 text-xs font-bold text-white"
        >
          <Play className="h-3.5 w-3.5" />
          {step === 'idle' ? 'Run Query' : 'Reset'}
        </button>
      </div>

      {/* Pipeline indicator */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {(['parse', 'plan', 'scan', 'found'] as const).map((s) => (
          <React.Fragment key={s}>
            <div
              className={`rounded-lg border px-3 py-1 text-[11px] font-bold transition-all ${
                step === s
                  ? 'border-[#0891B2] bg-[#0891B2]/10 text-[#0891B2] dark:text-[#67E8F9]'
                  : ['parse', 'plan', 'scan', 'found'].indexOf(s) < ['parse', 'plan', 'scan', 'found'].indexOf(step)
                  ? 'border-[#059669]/30 bg-[#ECFDF5] text-[#059669] dark:bg-[#022c22] dark:text-[#6EE7B7]'
                  : 'border-[var(--border-hairline)] text-[var(--ink-secondary)]'
              }`}
            >
              {stepInfo[s].label}
            </div>
            {s !== 'found' && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]" />}
          </React.Fragment>
        ))}
      </div>

      {/* Detail */}
      <div className="rounded-2xl border border-[#0891B2]/20 bg-[#ECFEFF]/50 dark:bg-[#083344]/30 p-3.5 text-sm text-[var(--ink-primary)] leading-relaxed">
        <span className="font-bold text-[#0891B2] dark:text-[#67E8F9]">{stepInfo[step].label}: </span>
        {stepInfo[step].detail}
      </div>

      {/* Table rows */}
      <div className="overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-muted)]">
              <th className="px-4 py-2.5 text-left font-bold text-[var(--ink-secondary)]">Page / Row</th>
              <th className="px-4 py-2.5 text-left font-bold text-[var(--ink-secondary)]">id</th>
              <th className="px-4 py-2.5 text-left font-bold text-[var(--ink-secondary)]">name</th>
              <th className="px-4 py-2.5 text-left font-bold text-[var(--ink-secondary)]">score</th>
            </tr>
          </thead>
          <tbody>
            {DB_ROWS.map((row, i) => (
              <tr
                key={row.id}
                className={`border-b border-[var(--border-hairline)] transition-colors ${
                  foundRow?.id === row.id
                    ? 'bg-[#059669]/10'
                    : scannedIdx === i && step === 'scan'
                    ? 'bg-[#0891B2]/8'
                    : ''
                }`}
              >
                <td className="px-4 py-2 font-mono text-[var(--ink-secondary)]">
                  page {Math.floor(i / 2)} / row {i % 2}
                  {scannedIdx === i && step === 'scan' && (
                    <span className="ml-2 text-[9px] font-bold uppercase text-[#0891B2]">← scanning</span>
                  )}
                  {foundRow?.id === row.id && (
                    <span className="ml-2 text-[9px] font-bold uppercase text-[#059669]">✓ match</span>
                  )}
                </td>
                <td className="px-4 py-2 font-mono text-[var(--ink-primary)]">{row.id}</td>
                <td className="px-4 py-2 text-[var(--ink-primary)]">{row.name}</td>
                <td className="px-4 py-2 font-mono text-[var(--ink-primary)]">{row.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Result */}
      {foundRow && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_GENTLE}
          className="rounded-2xl border border-[#059669]/30 bg-[#ECFDF5] dark:bg-[#022c22]/40 p-4"
        >
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#059669] mb-2">Query Result (1 row)</div>
          <div className="font-mono text-sm text-[var(--ink-primary)]">
            name: <strong>{foundRow.name}</strong> &nbsp;|&nbsp; score: <strong>{foundRow.score}</strong>
          </div>
        </motion.div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Exhibit 4 — Network HTTP
// ---------------------------------------------------------------------------

type NetStep = 'idle' | 'dns' | 'tcp1' | 'tcp2' | 'tcp3' | 'request' | 'server' | 'response' | 'done';

const NET_STEPS: Array<{ id: NetStep; from: string; to: string; label: string; detail: string; arrow: string }> = [
  { id: 'dns', from: 'Browser', to: 'DNS Server', label: 'DNS Lookup', detail: 'The browser needs an IP address for "example.com". It asks a DNS resolver, which walks the domain hierarchy: Root → .com → example.com, returning 93.184.216.34.', arrow: '→' },
  { id: 'tcp1', from: 'Browser', to: 'Server', label: 'TCP SYN', detail: 'TCP requires a 3-way handshake before any data moves. Step 1: the browser sends SYN (synchronise) to the server.', arrow: '→' },
  { id: 'tcp2', from: 'Server', to: 'Browser', label: 'TCP SYN-ACK', detail: 'Step 2: the server replies SYN-ACK (synchronise-acknowledge), confirming it received the SYN and is ready.', arrow: '←' },
  { id: 'tcp3', from: 'Browser', to: 'Server', label: 'TCP ACK', detail: 'Step 3: the browser sends ACK. The connection is now established. Data can flow reliably in both directions.', arrow: '→' },
  { id: 'request', from: 'Browser', to: 'Server', label: 'HTTP GET /page', detail: 'The browser sends an HTTP request: method (GET), path (/page), headers (Host, Accept, etc.). TLS encrypts this if using HTTPS.', arrow: '→' },
  { id: 'server', from: 'Server', to: 'Server', label: 'Server processes', detail: 'The server routes the request, runs application code, queries a database if needed, and builds the response body.', arrow: '⚙' },
  { id: 'response', from: 'Server', to: 'Browser', label: 'HTTP 200 OK', detail: 'The server responds with a status code (200 OK), response headers (Content-Type, Cache-Control), and the body (HTML, JSON, etc.).', arrow: '←' },
  { id: 'done', from: 'Browser', to: 'Browser', label: 'Render', detail: 'The browser parses the HTML, builds a DOM tree, requests any sub-resources (CSS, JS, images), and paints the page on screen.', arrow: '✓' },
];

function NetworkExhibit({ reducedMotion }: { reducedMotion: boolean }) {
  const [activeIdx, setActiveIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const timerRef = useRef<number | null>(null);

  const reset = () => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    setActiveIdx(-1);
    setPlaying(false);
  };

  useEffect(() => {
    if (!playing) return;
    if (activeIdx >= NET_STEPS.length - 1) { setPlaying(false); return; }
    const delay = reducedMotion ? 150 : 900;
    timerRef.current = window.setTimeout(() => setActiveIdx((i) => i + 1), delay);
    return () => { if (timerRef.current !== null) clearTimeout(timerRef.current); };
  }, [playing, activeIdx, reducedMotion]);

  const currentStep = activeIdx >= 0 ? NET_STEPS[activeIdx] : null;

  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--ink-secondary)] leading-relaxed max-w-2xl">
        When your browser requests a web page, it performs a carefully ordered sequence of steps before a single pixel appears on screen.
      </p>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => { setActiveIdx(-1); setPlaying(true); }}
          disabled={playing}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
        >
          <Play className="h-3.5 w-3.5" />
          {playing ? 'Running…' : 'Send Request'}
        </button>
        <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-4 py-2 text-xs font-bold text-[var(--ink-primary)]">
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </button>
      </div>

      {/* Timeline */}
      <div className="space-y-1.5">
        {NET_STEPS.map((s, i) => (
          <div
            key={s.id}
            className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-all ${
              i === activeIdx
                ? 'border-[#059669] bg-[#ECFDF5] dark:bg-[#022c22]/40'
                : i < activeIdx
                ? 'border-[#059669]/20 bg-[#F0FDF4]/50 dark:bg-[#022c22]/20 opacity-70'
                : 'border-[var(--border-hairline)] opacity-50'
            }`}
          >
            <span className="shrink-0 w-4 text-center text-[10px] font-bold text-[var(--ink-secondary)]">{i + 1}</span>
            <span className={`font-mono text-[10px] rounded px-1.5 py-0.5 ${
              s.arrow === '→' ? 'bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-[#93C5FD]' :
              s.arrow === '←' ? 'bg-[#059669]/10 text-[#059669] dark:text-[#6EE7B7]' :
              'bg-[var(--bg-muted)] text-[var(--ink-secondary)]'
            }`}>
              {s.from} {s.arrow} {s.to}
            </span>
            <span className="text-xs font-semibold text-[var(--ink-primary)]">{s.label}</span>
          </div>
        ))}
      </div>

      {/* Detail panel */}
      <AnimatePresence mode="wait">
        {currentStep && (
          <motion.div
            key={currentStep.id}
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={SPRING_SNAPPY}
            className="rounded-2xl border border-[#059669]/25 bg-[#F0FDF4] dark:bg-[#022c22]/30 p-4 text-sm text-[var(--ink-primary)] leading-relaxed"
          >
            <span className="font-bold text-[#059669] dark:text-[#6EE7B7]">{currentStep.label}: </span>
            {currentStep.detail}
          </motion.div>
        )}
        {!playing && activeIdx < 0 && (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-4 text-sm text-[var(--ink-secondary)]">
            Click "Send Request" to watch each step of a real HTTP request.
          </div>
        )}
        {!playing && activeIdx === NET_STEPS.length - 1 && (
          <motion.div
            key="complete"
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_GENTLE}
            className="rounded-2xl border border-[#059669]/30 bg-[#ECFDF5] dark:bg-[#022c22]/40 p-4 text-sm font-semibold text-[#065F46] dark:text-[#6EE7B7]"
          >
            All 8 steps complete. The page is rendered in the browser.
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Exhibit 5 — AI / Gradient Descent
// ---------------------------------------------------------------------------

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function mse(pred: number, target: number): number {
  return 0.5 * (pred - target) ** 2;
}

function AiExhibit({ reducedMotion }: { reducedMotion: boolean }) {
  // A single-neuron regression: y = sigmoid(w * x + b), target = 0.8
  const [weight, setWeight] = useState(0.1);
  const [bias, setBias] = useState(0.0);
  const [lossHistory, setLossHistory] = useState<number[]>([]);
  const [training, setTraining] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const timerRef = useRef<number | null>(null);
  const stateRef = useRef({ w: 0.1, b: 0.0, ep: 0 });
  const LR = 0.4;
  const X = 1.0;
  const TARGET = 0.8;
  const MAX_EPOCHS = 40;

  const reset = () => {
    if (timerRef.current !== null) clearInterval(timerRef.current);
    setTraining(false);
    setWeight(0.1);
    setBias(0.0);
    setLossHistory([]);
    setEpoch(0);
    stateRef.current = { w: 0.1, b: 0.0, ep: 0 };
  };

  const train = useCallback(() => {
    if (training) return;
    setTraining(true);
    stateRef.current = { w: weight, b: bias, ep: epoch };
    const delay = reducedMotion ? 40 : 180;
    timerRef.current = window.setInterval(() => {
      const { w, b, ep } = stateRef.current;
      if (ep >= MAX_EPOCHS) {
        clearInterval(timerRef.current!);
        setTraining(false);
        return;
      }
      const pred = sigmoid(w * X + b);
      const loss = mse(pred, TARGET);
      // dL/dw = (pred - target) * pred * (1 - pred) * X
      const dPred = pred * (1 - pred);
      const dLoss = pred - TARGET;
      const newW = w - LR * dLoss * dPred * X;
      const newB = b - LR * dLoss * dPred;
      stateRef.current = { w: newW, b: newB, ep: ep + 1 };
      setWeight(newW);
      setBias(newB);
      setEpoch(ep + 1);
      setLossHistory((prev) => [...prev, loss]);
    }, delay);
  }, [training, weight, bias, epoch, reducedMotion]);

  useEffect(() => () => { if (timerRef.current !== null) clearInterval(timerRef.current); }, []);

  const pred = sigmoid(weight * X + bias);
  const currentLoss = mse(pred, TARGET);
  const maxLoss = Math.max(...lossHistory, 0.3);
  const svgW = 300;
  const svgH = 90;
  const points = lossHistory.map((l, i) => {
    const x = (i / Math.max(1, MAX_EPOCHS - 1)) * svgW;
    const y = svgH - (l / maxLoss) * svgH * 0.9 - 4;
    return `${x},${y}`;
  }).join(' ');

  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--ink-secondary)] leading-relaxed max-w-2xl">
        A neural network learns by repeatedly adjusting its parameters to reduce its prediction error. This exhibit shows a single neuron learning to output 0.8 from input 1.0 using <strong className="text-[var(--ink-primary)]">gradient descent</strong>.
      </p>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Neuron diagram */}
        <div className="rounded-2xl border border-[#D97706]/30 bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#D97706] dark:text-[#FCD34D]">Neuron State</div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-[#D97706]/40 bg-[#FFFBEB] dark:bg-[#451A03]/30 px-3 py-2 text-center min-w-[64px]">
              <div className="text-[9px] text-[var(--ink-secondary)]">Input x</div>
              <div className="font-mono text-lg font-bold text-[var(--ink-primary)]">1.0</div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]" />
            <div className="flex-1 rounded-xl border-2 border-[#D97706]/50 bg-[#FFFBEB] dark:bg-[#451A03]/30 p-3 text-center">
              <div className="text-[9px] text-[var(--ink-secondary)]">w·x + b → sigmoid</div>
              <div className="font-mono text-xs text-[var(--ink-secondary)]">
                {weight.toFixed(3)} × 1 + {bias.toFixed(3)}
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]" />
            <div className="rounded-xl border border-[#D97706]/40 bg-[#FFFBEB] dark:bg-[#451A03]/30 px-3 py-2 text-center min-w-[64px]">
              <div className="text-[9px] text-[var(--ink-secondary)]">Output ŷ</div>
              <div className={`font-mono text-lg font-bold ${currentLoss < 0.005 ? 'text-[#059669]' : 'text-[var(--ink-primary)]'}`}>
                {pred.toFixed(4)}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-lg bg-[var(--bg-muted)] p-2">
              <div className="text-[9px] text-[var(--ink-secondary)]">Weight w</div>
              <div className="font-mono font-bold text-[var(--ink-primary)]">{weight.toFixed(4)}</div>
            </div>
            <div className="rounded-lg bg-[var(--bg-muted)] p-2">
              <div className="text-[9px] text-[var(--ink-secondary)]">Bias b</div>
              <div className="font-mono font-bold text-[var(--ink-primary)]">{bias.toFixed(4)}</div>
            </div>
            <div className="rounded-lg bg-[var(--bg-muted)] p-2">
              <div className="text-[9px] text-[var(--ink-secondary)]">Loss</div>
              <div className={`font-mono font-bold ${currentLoss < 0.005 ? 'text-[#059669]' : 'text-[#D97706] dark:text-[#FCD34D]'}`}>
                {currentLoss.toFixed(5)}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={train} disabled={training || epoch >= MAX_EPOCHS} className="flex-1 rounded-xl bg-[#D97706] py-2 text-xs font-bold text-white disabled:opacity-40">
              {epoch === 0 ? 'Train' : epoch >= MAX_EPOCHS ? 'Converged' : 'Training…'}
            </button>
            <button type="button" onClick={reset} aria-label="Reset training" title="Reset training" className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-2 text-xs font-bold text-[var(--ink-primary)]">
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Loss curve */}
        <div className="rounded-2xl border border-[#D97706]/30 bg-[var(--bg-surface)] p-5 space-y-3">
          <div className="flex items-baseline justify-between">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#D97706] dark:text-[#FCD34D]">Loss Curve</div>
            <div className="text-[11px] text-[var(--ink-secondary)]">Epoch {epoch}/{MAX_EPOCHS}</div>
          </div>
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full rounded-xl bg-[#0F172A]" style={{ minHeight: '90px' }}>
            <line x1="0" y1={svgH} x2={svgW} y2={svgH} stroke="#334155" strokeWidth="1" />
            <text x="2" y="10" fill="#94A3B8" fontSize="8">High loss</text>
            <text x="2" y={svgH - 2} fill="#94A3B8" fontSize="8">Low loss</text>
            {lossHistory.length > 1 && (
              <polyline
                points={points}
                fill="none"
                stroke="#F59E0B"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            )}
            {lossHistory.length === 0 && (
              <text x={svgW / 2} y={svgH / 2} fill="#475569" fontSize="9" textAnchor="middle" dominantBaseline="middle">
                Press Train to see the loss decrease
              </text>
            )}
          </svg>
          <div className="space-y-2 text-xs text-[var(--ink-secondary)] leading-relaxed">
            <p>Each epoch, the neuron measures how wrong it was (the <span className="text-[var(--ink-primary)] font-semibold">loss</span>), computes the gradient (direction of steepest increase), and moves the weight and bias a small step in the <em>opposite</em> direction.</p>
            <p>Repeating this thousands of times is how a large language model learns from billions of examples.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Props & main component
// ---------------------------------------------------------------------------

interface Props {
  reducedMotion: boolean;
}

export const SoftwareMuseumView: React.FC<Props> = ({ reducedMotion }) => {
  const [selectedId, setSelectedId] = useState<string>('cpu');

  const selectedExhibit = EXHIBITS.find((e) => e.id === selectedId) ?? EXHIBITS[0];
  const selectedIdx = EXHIBITS.findIndex((e) => e.id === selectedId);

  const navigate = (direction: 'prev' | 'next') => {
    const next = direction === 'next'
      ? (selectedIdx + 1) % EXHIBITS.length
      : (selectedIdx - 1 + EXHIBITS.length) % EXHIBITS.length;
    setSelectedId(EXHIBITS[next].id);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">

      {/* Header */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-xl border border-[#0F766E]/30 bg-[#F0FDFA] dark:bg-[#042F2E]/40 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0F766E] dark:text-[#2DD4BF]">
            <Server className="h-3.5 w-3.5" />
            Software Museum
          </div>
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
          How Software Actually Works
        </h1>
        <p className="max-w-2xl text-sm text-[var(--ink-secondary)] leading-relaxed">
          Five interactive exhibits that peel back the layers of a computer — from the instructions a CPU executes, through memory and databases, to how AI systems learn. No jargon, no assumed knowledge.
        </p>
      </div>

      {/* Exhibit tabs — scrollable on mobile */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {EXHIBITS.map((exhibit) => (
          <button
            key={exhibit.id}
            type="button"
            onClick={() => setSelectedId(exhibit.id)}
            className={`flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
              selectedId === exhibit.id
                ? 'border-[#0F766E] bg-[#0F766E] text-white'
                : 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:border-[#0F766E]/50 hover:text-[var(--ink-primary)]'
            }`}
          >
            {exhibit.icon}
            <span className="hidden sm:inline">{exhibit.title}</span>
            <span className="sm:hidden">{exhibit.title.split(' ')[1]}</span>
          </button>
        ))}
      </div>

      {/* Exhibit panel */}
      <AnimatePresence mode="wait">
        <motion.div
          key={selectedId}
          initial={reducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={SPRING_GENTLE}
          className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-xs"
        >
          {/* Exhibit header */}
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${selectedExhibit.accentColor}`}>
                {selectedExhibit.icon}
                Exhibit {selectedIdx + 1} of {EXHIBITS.length}
              </div>
              <h2 className="font-display text-xl font-bold text-[var(--ink-primary)]">{selectedExhibit.title}</h2>
              <p className="text-xs text-[var(--ink-secondary)]">{selectedExhibit.tagline}</p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous exhibit"
                onClick={() => navigate('prev')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next exhibit"
                onClick={() => navigate('next')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Exhibit content */}
          {selectedId === 'cpu' && <CpuExhibit reducedMotion={reducedMotion} />}
          {selectedId === 'memory' && <MemoryExhibit reducedMotion={reducedMotion} />}
          {selectedId === 'database' && <DatabaseExhibit reducedMotion={reducedMotion} />}
          {selectedId === 'network' && <NetworkExhibit reducedMotion={reducedMotion} />}
          {selectedId === 'ai' && <AiExhibit reducedMotion={reducedMotion} />}
        </motion.div>
      </AnimatePresence>

      {/* Dot pagination */}
      <div className="flex justify-center gap-2">
        {EXHIBITS.map((e, i) => (
          <button
            key={e.id}
            type="button"
            aria-label={`Go to ${e.title}`}
            onClick={() => setSelectedId(e.id)}
            className={`h-2 rounded-full transition-all ${
              i === selectedIdx ? 'w-6 bg-[#0F766E]' : 'w-2 bg-[var(--border-hairline)]'
            }`}
          />
        ))}
      </div>
    </div>
  );
};
