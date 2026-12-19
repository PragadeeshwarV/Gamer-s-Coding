import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Expand, Info, Lock, ShieldAlert } from 'lucide-react';
import { SPRING_SNAPPY } from '@engine/themeTokens';

interface Props {
  active: boolean;
  label: string;
  existingWarningCount?: number;
  onIntegrityEvent: (
    eventType: 'tab_switch' | 'window_blur' | 'fullscreen_exit' | 'copy_attempt',
    detail: string
  ) => Promise<{ warningCount: number; actionTaken: string } | void> | void;
}

export const StrictInterviewGuard: React.FC<Props> = ({
  active,
  label,
  existingWarningCount = 0,
  onIntegrityEvent,
}) => {
  const [warningCount, setWarningCount] = useState(existingWarningCount);
  const [lastWarning, setLastWarning] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    typeof document !== 'undefined' && Boolean(document.fullscreenElement)
  );

  useEffect(() => {
    setWarningCount(existingWarningCount);
  }, [existingWarningCount]);

  useEffect(() => {
    if (!active || typeof document === 'undefined' || typeof window === 'undefined') return;

    let lastRecordedAt = 0;
    const record = (
      type: 'tab_switch' | 'window_blur' | 'fullscreen_exit' | 'copy_attempt',
      detail: string
    ) => {
      const now = Date.now();
      if (now - lastRecordedAt < 1200) return;
      lastRecordedAt = now;
      setLastWarning(`${detail} (${new Date().toLocaleTimeString()})`);
      Promise.resolve(onIntegrityEvent(type, detail))
        .then((res) => {
          if (res && typeof res.warningCount === 'number') {
            setWarningCount(res.warningCount);
          } else {
            setWarningCount((c) => c + 1);
          }
        })
        .catch(() => {
          setWarningCount((c) => c + 1);
        });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        record('tab_switch', 'Browser tab became hidden during active strict assessment.');
      }
    };
    const handleBlur = () => {
      record('window_blur', 'Assessment window lost OS focus.');
    };
    const handleFullscreen = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs) {
        record('fullscreen_exit', 'Exited full-screen mode during active strict assessment.');
      }
    };
    const handleCopy = () => {
      record('copy_attempt', 'Clipboard copy triggered during strict assessment.');
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('fullscreenchange', handleFullscreen);
    document.addEventListener('copy', handleCopy);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('fullscreenchange', handleFullscreen);
      document.removeEventListener('copy', handleCopy);
    };
  }, [active, onIntegrityEvent]);

  const requestFullscreen = async () => {
    try {
      await document.documentElement.requestFullscreen?.();
      setIsFullscreen(true);
    } catch {
      setLastWarning('Full-screen permission was declined or unavailable on this browser.');
    }
  };

  if (!active) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SNAPPY}
      className="rounded-2xl border border-[#F59E0B]/40 bg-[#FFFBEB] p-3.5 text-xs text-[#92400E] shadow-xs dark:bg-[#451A03]/40 dark:text-[#FDE68A]"
      data-testid="strict-interview-banner"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold">
          <Lock className="h-4 w-4 text-[#B45309] dark:text-[#FBBF24]" />
          <span>Strict Assessment Mode Active — {label}</span>
          <span className="rounded-full bg-[#B45309]/15 px-2 py-0.5 text-[10px] font-bold">
            Integrity Events: {warningCount}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!isFullscreen && (
            <button
              type="button"
              onClick={() => void requestFullscreen()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#B45309] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#92400E]"
            >
              <Expand className="h-3 w-3" />
              Enter Full Screen
            </button>
          )}
        </div>
      </div>

      <div className="mt-1.5 flex items-start gap-1.5 text-[11px] opacity-90">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          Platform navigation is locked during this assessment. Tab switches, window focus loss, and full-screen exits are timestamped and logged. Standard web browsers cannot prevent opening external OS apps or secondary devices without a managed kiosk/exam browser.
        </span>
      </div>

      {lastWarning && (
        <div className="mt-2 flex items-center gap-2 rounded-xl border border-[#F87171]/50 bg-[#FEF2F2] px-3 py-1.5 text-[11px] font-semibold text-[#991B1B] dark:bg-[#7F1D1D]/40 dark:text-[#FECACA]">
          {warningCount >= 2 ? (
            <ShieldAlert className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>Warning #{warningCount}: {lastWarning}</span>
        </div>
      )}
    </motion.div>
  );
};
