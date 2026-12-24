import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import type { CinematicSequenceSpec } from '../services/cinematicCatalog';
import type { RotatedQuote } from '../services/quoteEngine';
import { GCWordmark } from './BrandSystem';

export type CinematicMode = 'opening' | 'closing';

interface Props {
  sequence: CinematicSequenceSpec;
  quote: RotatedQuote;
  dailyChallenge?: RotatedQuote | null;
  isFirstVisit?: boolean;
  reducedMotion: boolean;
  onClose: () => void;
}

export const Experience3DCinematic: React.FC<Props> = ({
  sequence,
  quote,
  reducedMotion,
  onClose,
}) => {
  useEffect(() => {
    const duration = reducedMotion ? 900 : 2400;
    const t = window.setTimeout(onClose, duration);
    return () => window.clearTimeout(t);
  }, [reducedMotion, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#080C0F]/95 px-6 text-white backdrop-blur-md"
      role="dialog"
      aria-label="Studio Session Transition"
    >
      <button
        type="button"
        data-skip-intro="true"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-6 top-6 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-3 py-1.5 font-mono text-xs text-slate-300 hover:border-[#DC415F] hover:text-white"
      >
        <X className="h-3.5 w-3.5" /> Close
      </button>

      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-xl space-y-5 text-center"
      >
        <div className="flex justify-center">
          <GCWordmark subtitle={sequence.subtitle} compact inverted />
        </div>
        <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#DC415F]">
          {quote.label}
        </div>
        <p className="font-display text-xl font-medium leading-relaxed text-slate-100 sm:text-2xl">
          &ldquo;{quote.text}&rdquo;
        </p>
        <p className="font-mono text-[11px] text-slate-400">
          Workspace state &amp; progress saved to your account.
        </p>
      </motion.div>
    </div>
  );
};
