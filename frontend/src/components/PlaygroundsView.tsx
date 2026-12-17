import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Box,
  Cpu,
  GitBranch,
  Layers,
  Link2,
  ListOrdered,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { SPRING_SNAPPY } from '@engine/themeTokens';
import { apiClient } from '../services/api';

type PlaygroundId =
  | 'variables'
  | 'loops'
  | 'arrays'
  | 'linked-list'
  | 'stack'
  | 'queue'
  | 'tree'
  | 'recursion'
  | 'sorting'
  | 'memory';

const PLAYGROUND_TABS: Array<{ id: PlaygroundId; label: string; icon: React.ReactNode }> = [
  { id: 'variables', label: 'Variables', icon: <Box className="h-3.5 w-3.5" /> },
  { id: 'loops', label: 'Loops', icon: <Repeat className="h-3.5 w-3.5" /> },
  { id: 'arrays', label: 'Arrays', icon: <ListOrdered className="h-3.5 w-3.5" /> },
  { id: 'linked-list', label: 'Linked List', icon: <Link2 className="h-3.5 w-3.5" /> },
  { id: 'stack', label: 'Stack', icon: <Layers className="h-3.5 w-3.5" /> },
  { id: 'queue', label: 'Queue', icon: <ArrowRight className="h-3.5 w-3.5" /> },
  { id: 'tree', label: 'Binary Tree', icon: <GitBranch className="h-3.5 w-3.5" /> },
  { id: 'recursion', label: 'Recursion', icon: <Layers className="h-3.5 w-3.5" /> },
  { id: 'sorting', label: 'Sorting & Search', icon: <Shuffle className="h-3.5 w-3.5" /> },
  { id: 'memory', label: 'Memory', icon: <Cpu className="h-3.5 w-3.5" /> },
];

interface Props {
  initialTab?: PlaygroundId;
  reducedMotion: boolean;
}

export const PlaygroundsView: React.FC<Props> = ({ initialTab = 'variables', reducedMotion }) => {
  const [active, setActive] = useState<PlaygroundId>(initialTab);
  const [guidedMode, setGuidedMode] = useState(true);

  // 1. Variable Playground State
  const [vars, setVars] = useState<Array<{ name: string; value: string }>>([
    { name: 'score', value: '10' },
    { name: 'lives', value: '3' },
  ]);
  const [newVarName, setNewVarName] = useState('bonus');
  const [newVarVal, setNewVarVal] = useState('25');

  // 2. Loop Playground State
  const [loopMax, setLoopMax] = useState(5);
  const [loopIdx, setLoopIdx] = useState(0);
  const [loopRunning, setLoopRunning] = useState(false);

  // 3. Array Playground State
  const [arr, setArr] = useState<number[]>([12, 45, 7, 29]);
  const [arrVal, setArrVal] = useState('99');
  const [arrHighlight, setArrHighlight] = useState<number | null>(null);

  // 4. Linked List Playground State
  const [llNodes, setLlNodes] = useState<Array<{ id: number; val: number }>>([
    { id: 1, val: 10 },
    { id: 2, val: 20 },
    { id: 3, val: 30 },
  ]);
  const [llCursor, setLlCursor] = useState(0);
  const [llNewVal, setLlNewVal] = useState('40');

  // 5. Stack & 6. Queue
  const [stackItems, setStackItems] = useState<number[]>([10, 20, 30]);
  const [queueItems, setQueueItems] = useState<string[]>(['Alex', 'Maya', 'Sam']);

  // 7. Tree
  const [treeVals, setTreeVals] = useState<number[]>([10, 5, 15, 2, 7, 12, 20]);
  const [treeVisitIdx, setTreeVisitIdx] = useState<number | null>(null);

  // 8. Recursion
  const [recN, setRecN] = useState(4);
  const [recStep, setRecStep] = useState(0);

  // 9. Sorting & Search
  const [sortAlgo, setSortAlgo] = useState<'bubble' | 'selection' | 'insertion' | 'merge' | 'quick' | 'linear' | 'binary'>('bubble');
  const [sortArr, setSortArr] = useState<number[]>([34, 12, 45, 8, 23, 19]);
  const [sortCompare, setSortCompare] = useState<number[]>([]);
  const [sortRunning, setSortRunning] = useState(false);
  const [sortStatus, setSortStatus] = useState('Pick an algorithm and click Run Animation.');
  const [searchTarget, setSearchTarget] = useState(23);

  // 10. Memory
  const [memSharedRef, setMemSharedRef] = useState(true);

  // Loop auto-stepper
  useEffect(() => {
    if (!loopRunning) return;
    if (loopIdx >= loopMax) {
      setLoopRunning(false);
      return;
    }
    const t = window.setTimeout(() => setLoopIdx((i) => i + 1), 650);
    return () => window.clearTimeout(t);
  }, [loopRunning, loopIdx, loopMax]);

  const markConceptExplored = (id: string) => {
    void apiClient.recordProgress('concept_completed', { conceptId: id }).catch(() => {});
  };

  const runSortingAnimation = async () => {
    if (sortRunning) return;
    setSortRunning(true);
    markConceptExplored('sorting');
    const a = [...sortArr];
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    if (sortAlgo === 'bubble') {
      for (let i = 0; i < a.length; i++) {
        for (let j = 0; j < a.length - i - 1; j++) {
          setSortCompare([j, j + 1]);
          setSortStatus(`Comparing ${a[j]} and ${a[j + 1]}`);
          await sleep(420);
          if (a[j] > a[j + 1]) {
            [a[j], a[j + 1]] = [a[j + 1], a[j]];
            setSortArr([...a]);
            setSortStatus(`Swapped ${a[j + 1]} and ${a[j]}`);
            await sleep(360);
          }
        }
      }
      setSortStatus('Bubble Sort finished!');
    } else if (sortAlgo === 'selection') {
      for (let i = 0; i < a.length; i++) {
        let minIdx = i;
        for (let j = i + 1; j < a.length; j++) {
          setSortCompare([minIdx, j]);
          setSortStatus(`Scanning for smallest: current min ${a[minIdx]} vs ${a[j]}`);
          await sleep(380);
          if (a[j] < a[minIdx]) minIdx = j;
        }
        [a[i], a[minIdx]] = [a[minIdx], a[i]];
        setSortArr([...a]);
        await sleep(350);
      }
      setSortStatus('Selection Sort finished!');
    } else if (sortAlgo === 'insertion') {
      for (let i = 1; i < a.length; i++) {
        let key = a[i];
        let j = i - 1;
        while (j >= 0 && a[j] > key) {
          setSortCompare([j, j + 1]);
          setSortStatus(`Shifting ${a[j]} right to make space for ${key}`);
          a[j + 1] = a[j];
          setSortArr([...a]);
          j--;
          await sleep(380);
        }
        a[j + 1] = key;
        setSortArr([...a]);
      }
      setSortStatus('Insertion Sort finished!');
    } else if (sortAlgo === 'quick') {
      const quickSort = async (lo: number, hi: number) => {
        if (lo >= hi) return;
        const pivot = a[hi];
        let p = lo;
        for (let i = lo; i < hi; i++) {
          setSortCompare([i, hi]);
          setSortStatus(`Pivot ${pivot}: comparing ${a[i]}`);
          await sleep(350);
          if (a[i] < pivot) {
            [a[i], a[p]] = [a[p], a[i]];
            p++;
            setSortArr([...a]);
          }
        }
        [a[p], a[hi]] = [a[hi], a[p]];
        setSortArr([...a]);
        await sleep(350);
        await quickSort(lo, p - 1);
        await quickSort(p + 1, hi);
      };
      await quickSort(0, a.length - 1);
      setSortStatus('Quick Sort finished!');
    } else if (sortAlgo === 'merge') {
      const mergeSort = async (l: number, r: number) => {
        if (l >= r) return;
        const m = Math.floor((l + r) / 2);
        await mergeSort(l, m);
        await mergeSort(m + 1, r);
        const left = a.slice(l, m + 1);
        const right = a.slice(m + 1, r + 1);
        let i = 0, j = 0, k = l;
        while (i < left.length && j < right.length) {
          setSortCompare([k]);
          if (left[i] <= right[j]) a[k++] = left[i++];
          else a[k++] = right[j++];
          setSortArr([...a]);
          setSortStatus(`Merging sorted halves into index ${k - 1}`);
          await sleep(320);
        }
        while (i < left.length) { a[k++] = left[i++]; setSortArr([...a]); await sleep(240); }
        while (j < right.length) { a[k++] = right[j++]; setSortArr([...a]); await sleep(240); }
      };
      await mergeSort(0, a.length - 1);
      setSortStatus('Merge Sort finished!');
    } else if (sortAlgo === 'linear') {
      let found = -1;
      for (let i = 0; i < a.length; i++) {
        setSortCompare([i]);
        setSortStatus(`Linear Search: checking index ${i} (${a[i]}) == ${searchTarget}?`);
        await sleep(450);
        if (a[i] === searchTarget) {
          found = i;
          break;
        }
      }
      setSortStatus(found >= 0 ? `Found ${searchTarget} at index ${found}!` : `${searchTarget} not found.`);
    } else if (sortAlgo === 'binary') {
      a.sort((x, y) => x - y);
      setSortArr([...a]);
      setSortStatus('Sorted array first (required for Binary Search).');
      await sleep(500);
      let lo = 0, hi = a.length - 1, found = -1;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        setSortCompare([lo, mid, hi]);
        setSortStatus(`Checking middle index ${mid} (${a[mid]}) vs ${searchTarget}`);
        await sleep(550);
        if (a[mid] === searchTarget) { found = mid; break; }
        if (a[mid] < searchTarget) lo = mid + 1;
        else hi = mid - 1;
      }
      setSortStatus(found >= 0 ? `Binary Search found ${searchTarget} at index ${found}!` : `${searchTarget} not in array.`);
    }

    setSortCompare([]);
    setSortRunning(false);
  };

  return (
    <div className="space-y-5">
      {/* Header & Playground Selector */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[var(--ink-primary)]">Interactive Concept Playgrounds</h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              Touch, build, and watch programming concepts move before memorizing syntax.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setGuidedMode((g) => !g)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
              guidedMode ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]' : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
            }`}
          >
            {guidedMode ? 'Guided Tutorial: ON' : 'Free Explore Mode'}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {PLAYGROUND_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActive(tab.id);
                markConceptExplored(tab.id);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                active === tab.id
                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)] hover:opacity-90'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Active Playground Canvas */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-xs">
        {active === 'variables' && (
          <div className="space-y-4">
            {guidedMode && (
              <div className="rounded-xl border border-[#93C5FD] bg-[#EFF6FF] p-3 text-xs text-[#1E3A8A]">
                <strong>Guided Tip:</strong> A variable is a named box. Create a new box or update an existing box’s value to watch the old value leave and the new value enter!
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={newVarName}
                onChange={(e) => setNewVarName(e.target.value)}
                placeholder="Name"
                className="w-32 rounded-lg border border-[#E5DFD5] px-3 py-1.5 font-mono text-xs"
              />
              <span className="font-mono text-sm">=</span>
              <input
                value={newVarVal}
                onChange={(e) => setNewVarVal(e.target.value)}
                placeholder="Value"
                className="w-32 rounded-lg border border-[#E5DFD5] px-3 py-1.5 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newVarName.trim()) return;
                  setVars((prev) => {
                    const idx = prev.findIndex((v) => v.name === newVarName.trim());
                    if (idx >= 0) {
                      const copy = [...prev];
                      copy[idx] = { name: newVarName.trim(), value: newVarVal };
                      return copy;
                    }
                    return [...prev, { name: newVarName.trim(), value: newVarVal }];
                  });
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Create / Update Box
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <AnimatePresence>
                {vars.map((v) => (
                  <motion.div
                    key={v.name}
                    layout={!reducedMotion}
                    initial={reducedMotion ? false : { scale: 0.85, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={SPRING_SNAPPY}
                    className="rounded-xl border-2 border-[#93C5FD] bg-[#EFF6FF] p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#1E3A8A]">{v.name}</span>
                      <button
                        type="button"
                        onClick={() => setVars((prev) => prev.filter((x) => x.name !== v.name))}
                        className="text-[#78716C] hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={v.value}
                        initial={reducedMotion ? false : { y: -14, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 14, opacity: 0 }}
                        className="mt-2 rounded-lg bg-white py-2 text-center font-mono text-lg font-bold text-[#1C1917]"
                      >
                        {v.value}
                      </motion.div>
                    </AnimatePresence>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        )}

        {active === 'loops' && (
          <div className="space-y-4">
            {guidedMode && (
              <div className="rounded-xl border border-[#A5B4FC] bg-[#EEF2FF] p-3 text-xs text-[#312E81]">
                <strong>Guided Tip:</strong> Adjust how many rounds the loop runs (`range(N)`), then watch the counter check `i &lt; N` on every round until it stops.
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-semibold">
                Loop count (N = {loopMax}):
                <input
                  type="range"
                  min={2}
                  max={8}
                  value={loopMax}
                  onChange={(e) => {
                    setLoopRunning(false);
                    setLoopIdx(0);
                    setLoopMax(Number(e.target.value));
                  }}
                  className="ml-2 accent-[#4F46E5]"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setLoopIdx(0);
                  setLoopRunning(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[#4F46E5] px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                <Play className="h-3.5 w-3.5" /> Run Loop
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: loopMax }, (_, i) => (
                <motion.div
                  key={i}
                  animate={{
                    scale: loopIdx === i + 1 ? 1.08 : 1,
                    borderColor: loopIdx >= i + 1 ? '#4F46E5' : '#E5DFD5',
                  }}
                  className={`flex h-16 w-16 flex-col items-center justify-center rounded-xl border-2 ${
                    loopIdx === i + 1
                      ? 'bg-[#EEF2FF] text-[#312E81]'
                      : loopIdx > i + 1
                      ? 'bg-[#ECFDF5] text-[#065F46]'
                      : 'bg-[#FAF8F5] text-[#78716C]'
                  }`}
                >
                  <span className="text-[10px] font-semibold">i = {i}</span>
                  <span className="font-mono text-xs font-bold">{loopIdx >= i + 1 ? 'Done' : 'Wait'}</span>
                </motion.div>
              ))}
            </div>
            <p className="font-mono text-xs text-[#4338CA]">
              {loopIdx < loopMax
                ? `Condition check: ${loopIdx} < ${loopMax} is True -> run body!`
                : `Condition check: ${loopIdx} < ${loopMax} is False -> Loop Terminated!`}
            </p>
          </div>
        )}

        {active === 'arrays' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={arrVal}
                onChange={(e) => setArrVal(e.target.value)}
                className="w-24 rounded-lg border border-[#E5DFD5] px-3 py-1.5 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const num = Number(arrVal) || 0;
                  setArr((prev) => [...prev, num]);
                  setArrHighlight(arr.length);
                }}
                className="rounded-lg bg-[#0284C7] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Append
              </button>
              <button
                type="button"
                onClick={() => setArr((prev) => prev.slice(0, -1))}
                className="rounded-lg border border-[#E5DFD5] px-3 py-1.5 text-xs font-semibold"
              >
                Pop Last
              </button>
              <button
                type="button"
                onClick={() => setArr((prev) => [...prev].reverse())}
                className="rounded-lg border border-[#E5DFD5] px-3 py-1.5 text-xs font-semibold"
              >
                Reverse
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <AnimatePresence>
                {arr.map((v, i) => (
                  <motion.div
                    key={`${i}-${v}`}
                    layout={!reducedMotion}
                    initial={{ opacity: 0, y: -12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    onClick={() => setArrHighlight(i)}
                    className={`cursor-pointer rounded-xl border-2 px-4 py-2 text-center ${
                      arrHighlight === i
                        ? 'border-[#0284C7] bg-[#E0F2FE]'
                        : 'border-[#E5DFD5] bg-[#FAF8F5]'
                    }`}
                  >
                    <div className="font-mono text-base font-bold">{v}</div>
                    <div className="text-[10px] text-[#64748B]">index {i}</div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        )}

        {active === 'linked-list' && (
          <div className="space-y-4">
            {guidedMode && (
              <div className="rounded-xl border border-[#D8B4FE] bg-[#FAF5FF] p-3 text-xs text-[#581C87]">
                <strong>Guided Tip:</strong> A <b>Node</b> holds a value and a <code>next</code> arrow. Click <b>Move Pointer Next</b> to watch the <code>curr</code> pointer walk node by node!
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={llNewVal}
                onChange={(e) => setLlNewVal(e.target.value)}
                className="w-24 rounded-lg border border-[#E5DFD5] px-3 py-1.5 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  setLlNodes((prev) => [...prev, { id: Date.now(), val: Number(llNewVal) || 0 }])
                }
                className="rounded-lg bg-[#9333EA] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Insert Tail Node
              </button>
              <button
                type="button"
                onClick={() => setLlCursor((c) => (c + 1 >= llNodes.length ? 0 : c + 1))}
                className="rounded-lg border border-[#D8B4FE] bg-[#FAF5FF] px-3 py-1.5 text-xs font-semibold text-[#6B21A8]"
              >
                curr = curr.next →
              </button>
              <button
                type="button"
                onClick={() => {
                  setLlNodes((prev) => [...prev].reverse());
                  setLlCursor(0);
                }}
                className="rounded-lg border border-[#E5DFD5] px-3 py-1.5 text-xs font-semibold"
              >
                Reverse Pointers
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-4">
              {llNodes.map((n, i) => (
                <React.Fragment key={n.id}>
                  <motion.div layout={!reducedMotion} className="flex flex-col items-center">
                    <div className="mb-1 min-h-[20px] flex gap-1">
                      {i === 0 && (
                        <span className="rounded-full bg-[#1C1917] px-2 py-0.5 font-mono text-[10px] text-white">
                          head
                        </span>
                      )}
                      {i === llCursor && (
                        <motion.span
                          layoutId="playground-curr"
                          className="rounded-full bg-[#9333EA] px-2 py-0.5 font-mono text-[10px] text-white"
                        >
                          curr
                        </motion.span>
                      )}
                    </div>
                    <div className="flex overflow-hidden rounded-xl border-2 border-[#9333EA] bg-white">
                      <div className="px-3.5 py-2 font-mono text-sm font-bold">{n.val}</div>
                      <div className="border-l border-[#E9D5FF] bg-[#FAF5FF] px-2 py-2 font-mono text-[11px] text-[#7E22CE]">
                        next
                      </div>
                    </div>
                  </motion.div>
                  <ArrowRight className="mt-5 h-4 w-4 text-[#9333EA]" />
                </React.Fragment>
              ))}
              <span className="mt-5 rounded border border-dashed border-[#D6D3D1] px-2 py-1 font-mono text-xs text-[#78716C]">
                None
              </span>
            </div>
          </div>
        )}

        {active === 'stack' && (
          <div className="space-y-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStackItems((s) => [...s, Math.floor(Math.random() * 90) + 10])}
                className="rounded-lg bg-[#EA580C] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Push (Top)
              </button>
              <button
                type="button"
                onClick={() => setStackItems((s) => s.slice(0, -1))}
                className="rounded-lg border border-[#E5DFD5] px-3 py-1.5 text-xs font-semibold"
              >
                Pop (Remove Top)
              </button>
            </div>
            <div className="flex w-48 flex-col-reverse gap-2 rounded-b-2xl border-x-2 border-b-2 border-[#FDBA74] bg-[#FFF7ED] p-3">
              <AnimatePresence>
                {stackItems.map((val, idx) => (
                  <motion.div
                    key={`${idx}-${val}`}
                    initial={{ y: -20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -24, opacity: 0 }}
                    className="rounded-lg border border-[#EA580C] bg-white py-2 text-center font-mono text-sm font-bold"
                  >
                    {val} {idx === stackItems.length - 1 && <span className="text-[10px] text-[#EA580C]">(TOP)</span>}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        )}

        {active === 'queue' && (
          <div className="space-y-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setQueueItems((q) => [...q, `User#${q.length + 1}`])}
                className="rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Enqueue (Back)
              </button>
              <button
                type="button"
                onClick={() => setQueueItems((q) => q.slice(1))}
                className="rounded-lg border border-[#E5DFD5] px-3 py-1.5 text-xs font-semibold"
              >
                Dequeue (Serve Front)
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] p-4">
              <span className="text-xs font-bold text-[#065F46]">FRONT →</span>
              <AnimatePresence>
                {queueItems.map((item) => (
                  <motion.div
                    key={item}
                    layout={!reducedMotion}
                    initial={{ opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -24 }}
                    className="rounded-lg border border-[#059669] bg-white px-3.5 py-2 font-mono text-xs font-bold"
                  >
                    {item}
                  </motion.div>
                ))}
              </AnimatePresence>
              <span className="text-xs font-bold text-[#065F46]">← BACK</span>
            </div>
          </div>
        )}

        {active === 'tree' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTreeVisitIdx((v) => (v === null ? 0 : (v + 1) % treeVals.length))}
                className="rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Step BFS Traversal
              </button>
              <button
                type="button"
                onClick={() => {
                  setTreeVals((t) => (t.length < 15 ? [...t, Math.floor(Math.random() * 40) + 1] : t));
                }}
                className="rounded-lg border border-[#E5DFD5] px-3 py-1.5 text-xs font-semibold"
              >
                Add Node
              </button>
            </div>
            <div className="space-y-4 rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-5 text-center">
              {[
                treeVals.slice(0, 1),
                treeVals.slice(1, 3),
                treeVals.slice(3, 7),
              ].map((row, rIdx) => (
                <div key={rIdx} className="flex justify-center gap-6">
                  {row.map((val, cIdx) => {
                    const flatIdx = (rIdx === 0 ? 0 : rIdx === 1 ? 1 : 3) + cIdx;
                    return (
                      <div
                        key={flatIdx}
                        className={`flex h-11 w-11 items-center justify-center rounded-full border-2 font-mono text-sm font-bold ${
                          treeVisitIdx === flatIdx
                            ? 'border-[#059669] bg-[#D1FAE5] text-[#065F46] scale-110'
                            : 'border-[#A7F3D0] bg-white text-[#1C1917]'
                        }`}
                      >
                        {val}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        {active === 'recursion' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-semibold">
                factorial(n) where n = {recN}:
                <input
                  type="range"
                  min={2}
                  max={6}
                  value={recN}
                  onChange={(e) => {
                    setRecN(Number(e.target.value));
                    setRecStep(0);
                  }}
                  className="ml-2 accent-[#EA580C]"
                />
              </label>
              <button
                type="button"
                onClick={() => setRecStep((s) => (s + 1) % (recN * 2))}
                className="rounded-lg bg-[#EA580C] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Step Call / Unwind ({recStep + 1}/{recN * 2})
              </button>
            </div>
            <div className="space-y-2">
              {Array.from({ length: Math.min(recN, recStep < recN ? recStep + 1 : recN * 2 - recStep) }, (_, idx) => {
                const cur = recN - idx;
                return (
                  <motion.div
                    key={cur}
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    style={{ marginLeft: `${idx * 22}px` }}
                    className="rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-4 py-2 font-mono text-xs font-semibold text-[#7C2D12]"
                  >
                    factorial({cur}) {cur === 1 ? '→ Base case returns 1' : `waits for ${cur} * factorial(${cur - 1})`}
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}

        {active === 'sorting' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={sortAlgo}
                onChange={(e) => setSortAlgo(e.target.value as typeof sortAlgo)}
                className="rounded-lg border border-[#E5DFD5] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold"
              >
                <option value="bubble">Bubble Sort</option>
                <option value="selection">Selection Sort</option>
                <option value="insertion">Insertion Sort</option>
                <option value="merge">Merge Sort</option>
                <option value="quick">Quick Sort</option>
                <option value="linear">Linear Search</option>
                <option value="binary">Binary Search</option>
              </select>
              {(sortAlgo === 'linear' || sortAlgo === 'binary') && (
                <input
                  type="number"
                  value={searchTarget}
                  onChange={(e) => setSearchTarget(Number(e.target.value))}
                  className="w-20 rounded-lg border border-[#E5DFD5] px-2.5 py-1.5 font-mono text-xs"
                />
              )}
              <button
                type="button"
                disabled={sortRunning}
                onClick={() => void runSortingAnimation()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" /> Animate
              </button>
              <button
                type="button"
                disabled={sortRunning}
                onClick={() =>
                  setSortArr(Array.from({ length: 6 }, () => Math.floor(Math.random() * 48) + 6))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD5] px-3 py-1.5 text-xs font-semibold"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Randomize
              </button>
            </div>

            <div className="text-xs font-semibold text-[#1E3A8A]">{sortStatus}</div>

            <div className="flex h-44 items-end gap-3 rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-4">
              {sortArr.map((val, idx) => {
                const activeBar = sortCompare.includes(idx);
                return (
                  <motion.div
                    key={idx}
                    layout={!reducedMotion}
                    transition={SPRING_SNAPPY}
                    style={{ height: `${Math.max(24, val * 2.6)}px` }}
                    className={`flex flex-1 flex-col items-center justify-end rounded-t-xl border pb-2 font-mono text-xs font-bold transition-colors ${
                      activeBar
                        ? 'border-[#D97706] bg-[#FEF3C7] text-[#78350F]'
                        : 'border-[#93C5FD] bg-[#DBEAFE] text-[#1E3A8A]'
                    }`}
                  >
                    {val}
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}

        {active === 'memory' && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMemSharedRef((s) => !s)}
                className="rounded-lg bg-[#7C3AED] px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                {memSharedRef ? 'Mode: b = a (Shared Reference)' : 'Mode: b = a.copy() (Separate Heap Copy)'}
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-4 space-y-2">
                <div className="text-xs font-bold uppercase text-[#5B21B6]">Stack Labels</div>
                <div className="rounded-lg bg-white p-2.5 font-mono text-xs">a → points to #heap_1</div>
                <div className="rounded-lg bg-white p-2.5 font-mono text-xs">
                  b → points to {memSharedRef ? '#heap_1 (same list!)' : '#heap_2 (independent copy)'}
                </div>
              </div>
              <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-4 space-y-2">
                <div className="text-xs font-bold uppercase text-[#5B21B6]">Heap Memory</div>
                <div className="rounded-lg border border-[#A78BFA] bg-white p-2.5 font-mono text-xs">
                  #heap_1: [1, 2, 3]
                </div>
                {!memSharedRef && (
                  <div className="rounded-lg border border-[#A78BFA] bg-white p-2.5 font-mono text-xs">
                    #heap_2: [1, 2, 3]
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
