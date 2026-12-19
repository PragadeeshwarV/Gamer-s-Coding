import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Compass } from 'lucide-react';
import { GCLogo, SectionLogo } from './BrandSystem';
import { MayuraMascot } from './MayuraMascot';

export type EntranceKind = 'door' | 'code_window' | 'question_paper' | 'chat_space' | 'notebook' | 'museum';

interface Props {
  kind: EntranceKind;
  reducedMotion: boolean;
  children: React.ReactNode;
}

export const SectionEntrance: React.FC<Props> = ({ kind, reducedMotion, children }) => {
  const [introDone, setIntroDone] = useState<boolean>(reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setIntroDone(true);
      return;
    }
    setIntroDone(false);
    const duration = kind === 'door' || kind === 'museum' ? 780 : 680;
    const t = window.setTimeout(() => setIntroDone(true), duration);
    return () => window.clearTimeout(t);
  }, [kind, reducedMotion]);

  if (reducedMotion) {
    return <div>{children}</div>;
  }

  return (
    <div className="relative">
      <AnimatePresence mode="wait">
        {!introDone ? (
          <motion.div
            key={`intro-${kind}`}
            initial={{ opacity: 0.9 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.22 }}
            className="flex min-h-[320px] flex-col items-center justify-center rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center shadow-xs"
          >
            {kind === 'door' && (
              <div className="flex flex-col items-center gap-4">
                <div className="relative flex h-36 w-28 items-end justify-center rounded-t-full border-2 border-[#0D9488] bg-[#F0FDFA] p-2 overflow-hidden">
                  <MayuraMascot state="welcome" size="sm" interactive={false} />
                  <motion.div
                    initial={{ rotateY: 0 }}
                    animate={{ rotateY: -86 }}
                    transition={{ duration: 0.62, ease: [0.22, 1, 0.36, 1] }}
                    style={{ transformOrigin: 'left center', transformPerspective: 600 }}
                    className="absolute inset-0 flex items-center justify-center rounded-t-full border-r-2 border-[#0F766E] bg-[#0F766E]"
                  >
                    <GCLogo size={32} />
                    <span className="absolute right-2.5 top-1/2 h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                  </motion.div>
                </div>
                <div className="inline-flex items-center gap-2 text-sm font-bold text-[#0F766E] dark:text-[#5EEAD4]">
                  <SectionLogo section="learn" size={22} />
                  Opening Learn Anything Studio...
                </div>
              </div>
            )}

            {kind === 'code_window' && (
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.35 }}
                className="w-full max-w-sm overflow-hidden rounded-2xl border border-[#2563EB]/40 bg-[#0F172A] text-left shadow-md"
              >
                <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
                  <span className="ml-2 font-mono text-[10px] text-[#94A3B8]">code_studio.py</span>
                </div>
                <div className="space-y-1.5 p-4 font-mono text-xs text-[#E2E8F0]">
                  {['a = 10', 'b = 20', 'print(a + b)'].map((ln, i) => (
                    <motion.div
                      key={ln}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.1 + i * 0.12 }}
                    >
                      <span className="mr-3 text-[#64748B]">{i + 1}</span>
                      {ln}
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}

            {kind === 'question_paper' && (
              <motion.div
                initial={{ y: 18, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.38 }}
                className="w-full max-w-sm rounded-2xl border border-[#F59E0B]/40 bg-[#FFFBEB] p-5 text-left shadow-sm"
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#B45309]">
                  Coding Question
                </div>
                <div className="relative mt-2 text-xs font-medium text-[#1C1917]">
                  <motion.span
                    initial={{ backgroundSize: '0% 100%' }}
                    animate={{ backgroundSize: '100% 100%' }}
                    transition={{ duration: 0.45, delay: 0.12 }}
                    className="bg-gradient-to-r from-[#FDE68A] to-[#FDE68A] bg-no-repeat px-1 py-0.5 font-semibold"
                  >
                    Given an array of integers, find the target...
                  </motion.span>
                </div>
                <div className="mt-3 h-2 w-3/4 rounded bg-[#FDE68A]/70" />
                <div className="mt-1.5 h-2 w-1/2 rounded bg-[#FDE68A]/50" />
              </motion.div>
            )}

            {kind === 'chat_space' && (
              <motion.div
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.35 }}
                className="flex flex-col items-center gap-3"
              >
                <MayuraMascot
                  state="speaking"
                  message="Entering Mayura Chat..."
                  size="md"
                  interactive={false}
                />
              </motion.div>
            )}

            {kind === 'museum' && (
              <div className="flex flex-col items-center gap-4">
                <div className="relative flex h-32 w-56 items-end justify-center gap-2 rounded-2xl border-2 border-[#0E7490]/50 bg-[#ECFEFF] p-3">
                  {/* Exhibit pedestals rise in sequence, then the hall light sweeps across. */}
                  {[0, 1, 2].map((i) => (
                    <motion.div
                      key={i}
                      initial={{ height: 8, opacity: 0.2 }}
                      animate={{ height: 34 + i * 12, opacity: 1 }}
                      transition={{ delay: 0.08 + i * 0.12, duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                      className="w-10 rounded-t-md border border-[#0E7490]/40 bg-[#0E7490]/15"
                    />
                  ))}
                  <motion.div
                    initial={{ x: -120, opacity: 0 }}
                    animate={{ x: 120, opacity: [0, 0.45, 0] }}
                    transition={{ delay: 0.4, duration: 0.42, ease: 'easeInOut' }}
                    className="pointer-events-none absolute inset-y-2 w-16 bg-gradient-to-r from-transparent via-white/80 to-transparent"
                  />
                </div>
                <div className="inline-flex items-center gap-2 text-sm font-bold text-[#0E7490] dark:text-[#67E8F9]">
                  <Compass className="h-5 w-5" />
                  Opening Software Museum...
                </div>
              </div>
            )}

            {kind === 'notebook' && (
              <div className="flex flex-col items-center gap-3">
                <div className="relative flex h-32 w-44 overflow-hidden rounded-xl border-2 border-[#2563EB]/40 bg-[#EFF6FF] shadow-sm">
                  <div className="w-1/2 border-r border-[#93C5FD]/60 bg-white p-3 space-y-2">
                    <div className="h-1.5 w-full rounded bg-[#CBD5E1]" />
                    <div className="h-1.5 w-4/5 rounded bg-[#CBD5E1]" />
                    <div className="h-1.5 w-3/5 rounded bg-[#CBD5E1]" />
                  </div>
                  <motion.div
                    initial={{ rotateY: -95 }}
                    animate={{ rotateY: 0 }}
                    transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
                    style={{ transformOrigin: 'left center', transformPerspective: 600 }}
                    className="w-1/2 bg-white p-3 space-y-2"
                  >
                    <div className="h-1.5 w-full rounded bg-[#93C5FD]" />
                    <div className="h-1.5 w-3/4 rounded bg-[#CBD5E1]" />
                  </motion.div>
                </div>
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                  <SectionLogo section="notes" size={20} />
                  Opening Study Notebook...
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setIntroDone(true)}
              className="mt-5 text-[11px] font-semibold text-[var(--ink-secondary)] hover:underline"
            >
              Skip →
            </button>
          </motion.div>
        ) : (
          <motion.div
            key={`content-${kind}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
