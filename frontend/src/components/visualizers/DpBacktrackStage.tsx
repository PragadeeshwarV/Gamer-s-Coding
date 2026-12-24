import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Grid, Hash, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import type { DsaVisualKind } from '@shared/dsaCurriculum';
import { SPRING_SNAPPY } from '@engine/themeTokens';

interface Props {
  kind: DsaVisualKind;
  reducedMotion?: boolean;
}

export const DpBacktrackStage: React.FC<Props> = ({ kind, reducedMotion }) => {
  const [dpStep, setDpStep] = useState(2);
  const [btStep, setBtStep] = useState(0);
  const [hashKey, setHashKey] = useState('apple');
  const [greedyAmount, setGreedyAmount] = useState(41);

  if (kind === 'dp') {
    const dpVals = [0, 1, 2, 3, 5, 8];
    return (
      <div className="space-y-3 rounded-2xl border border-[#4F46E5]/35 bg-[#EEF2FF] p-4 dark:bg-[#312E81]/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#312E81] dark:text-[#C7D2FE]">
            <Grid className="h-4 w-4" />
            Dynamic Programming Memo Table (`dp[i] = dp[i-1] + dp[i-2]`)
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setDpStep(2)}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDpStep((s) => Math.min(5, s + 1))}
              className="inline-flex items-center gap-1 rounded-lg bg-[#4F46E5] px-3 py-1 text-xs font-semibold text-white"
            >
              Fill Next Cell <SkipForward className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {dpVals.map((v, i) => {
            const filled = i <= dpStep;
            const isCurrent = i === dpStep;
            const isDependency = i === dpStep - 1 || i === dpStep - 2;
            return (
              <motion.div
                key={i}
                animate={reducedMotion ? undefined : { scale: isCurrent ? 1.07 : 1 }}
                transition={SPRING_SNAPPY}
                className={`flex min-w-[68px] flex-col items-center rounded-xl border-2 px-3 py-2 font-mono ${
                  isCurrent
                    ? 'border-[#4F46E5] bg-white text-[#312E81] shadow-sm'
                    : isDependency
                    ? 'border-[#F59E0B] bg-[#FFFBEB] text-[#92400E]'
                    : filled
                    ? 'border-[#A5B4FC] bg-white text-[#1C1917]'
                    : 'border-dashed border-[#CBD5E1] bg-white/50 text-[#94A3B8]'
                }`}
              >
                <span className="text-[10px]">dp[{i}]</span>
                <span className="text-base font-bold">{filled ? v : '?'}</span>
              </motion.div>
            );
          })}
        </div>
        <p className="text-xs font-medium text-[#312E81] dark:text-[#C7D2FE]">
          {dpStep <= 2
            ? 'Base cases filled: dp[1] = 1, dp[2] = 2.'
            : `Read saved dp[${dpStep - 1}] (${dpVals[dpStep - 1]}) + dp[${dpStep - 2}] (${dpVals[dpStep - 2]}) = ${dpVals[dpStep]} without recomputing!`}
        </p>
      </div>
    );
  }

  if (kind === 'backtracking') {
    const btStates = [
      { path: '[]', action: 'Start at root with empty path []' },
      { path: '[1]', action: 'CHOOSE: Include 1 → path = [1]' },
      { path: '[1, 2]', action: 'EXPLORE: Include 2 → Save subset [1, 2]!' },
      { path: '[1]', action: 'UNDO (pop 2) → Backtrack to [1], skip 2 → Save [1]!' },
      { path: '[]', action: 'UNDO (pop 1) → Backtrack to [], try skipping 1 → Save [2] and []!' },
    ];
    const cur = btStates[btStep];
    return (
      <div className="space-y-3 rounded-2xl border border-[#EA580C]/35 bg-[#FFF7ED] p-4 dark:bg-[#7C2D12]/30">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-[#9A3412] dark:text-[#FED7AA]">
            Backtracking: Choose → Explore → Undo
          </span>
          <button
            type="button"
            onClick={() => setBtStep((s) => (s + 1) % btStates.length)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#EA580C] px-3 py-1 text-xs font-semibold text-white"
          >
            <Play className="h-3.5 w-3.5" /> Step ({btStep + 1}/{btStates.length})
          </button>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 font-mono text-xs">
          <div>Current Path: <strong>{cur.path}</strong></div>
          <div className="mt-1 font-sans text-[#9A3412] dark:text-[#FDBA74]">{cur.action}</div>
        </div>
      </div>
    );
  }

  if (kind === 'hash_table') {
    const bucket = Array.from(hashKey).reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 5;
    return (
      <div className="space-y-3 rounded-2xl border border-[#DC415F]/35 bg-[#FDF2F4] p-4 dark:bg-[#2A151B]/35">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#DC415F] dark:text-[#F5B0BE]">
            <Hash className="h-4 w-4" />
            Hash Function → Direct Bucket Jump
          </div>
          <input
            value={hashKey}
            onChange={(e) => setHashKey(e.target.value)}
            placeholder="Type any key..."
            className="rounded-lg border border-[var(--border-hairline)] bg-white px-2.5 py-1 font-mono text-xs text-[#1C1917]"
          />
        </div>
        <div className="grid grid-cols-5 gap-2">
          {[0, 1, 2, 3, 4].map((b) => (
            <div
              key={b}
              className={`rounded-xl border-2 p-2.5 text-center font-mono text-xs ${
                b === bucket
                  ? 'border-[#DC415F] bg-[#FCE7EB] font-bold text-[#134E4A]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] opacity-65'
              }`}
            >
              <div>Bucket {b}</div>
              {b === bucket && <div className="mt-1 text-[10px]">"{hashKey || 'empty'}"</div>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (kind === 'greedy') {
    const coins = [25, 10, 5, 1];
    let rem = greedyAmount;
    const picked: number[] = [];
    for (const c of coins) {
      while (rem >= c && picked.length < 15) {
        rem -= c;
        picked.push(c);
      }
    }
    return (
      <div className="space-y-3 rounded-2xl border border-[#D97706]/35 bg-[#FFFBEB] p-4 dark:bg-[#78350F]/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold text-[#92400E] dark:text-[#FCD34D]">
            Greedy Coin Change (Pick Largest Coin That Fits)
          </span>
          <label className="text-xs font-semibold">
            Target cents:
            <input
              type="number"
              min={1}
              max={99}
              value={greedyAmount}
              onChange={(e) => setGreedyAmount(Math.max(1, Math.min(99, Number(e.target.value) || 1)))}
              className="ml-2 w-16 rounded-lg border border-[var(--border-hairline)] bg-white px-2 py-1 font-mono text-xs text-[#1C1917]"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          {picked.map((c, idx) => (
            <span
              key={idx}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#D97706] bg-white font-mono text-xs font-bold text-[#92400E]"
            >
              {c}¢
            </span>
          ))}
        </div>
      </div>
    );
  }

  // String character tile viewer
  const chars = Array.from('GAMER');
  return (
    <div className="space-y-2 rounded-2xl border border-[#DC415F]/30 bg-[#FDF2F4] p-4 dark:bg-[#2A151B]/40">
      <div className="text-xs font-bold text-[#B82E49] dark:text-[#F5B0BE]">
        String Character Slots (Zero-Indexed)
      </div>
      <div className="flex flex-wrap gap-2">
        {chars.map((ch, idx) => (
          <div key={idx} className="flex flex-col items-center rounded-xl border border-[#F5B0BE] bg-white px-3.5 py-2 font-mono text-[#1C1917]">
            <span className="text-base font-bold">"{ch}"</span>
            <span className="text-[10px] text-[#DC415F]">idx {idx}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
