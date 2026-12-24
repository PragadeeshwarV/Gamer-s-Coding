import React, { useState } from 'react';
import { ArrowRight, Loader2, Terminal } from 'lucide-react';

interface Props {
  label?: string;
  sublabel?: string;
  badgeText?: string;
  onLaunch: () => void | Promise<void>;
  loading?: boolean;
  testId?: string;
}

/**
 * CodingLaunchDock (Requirement #6):
 * Spatially-coupled mechanical actuator dock anchored directly onto the Studio hardware frame.
 * Connects the Studio display frame to an anodized bevel switch with deliberate
 * resting, hover, keyboard focus-visible, pressed detent, and launching states.
 */
export const CodingLaunchDock: React.FC<Props> = ({
  label = 'Enter Coding Studio',
  sublabel = '17-Language Isolated Sandbox · Live Trace & Editor',
  badgeText = 'STUDIO READY',
  onLaunch,
  loading: externalLoading = false,
  testId = 'studio-coding-entry-btn',
}) => {
  const [internalLoading, setInternalLoading] = useState(false);
  const isBusy = externalLoading || internalLoading;

  const handlePress = () => {
    if (isBusy) return;
    const res = onLaunch();
    if (res && typeof (res as Promise<void>).then === 'function') {
      setInternalLoading(true);
      void (res as Promise<void>).finally(() => setInternalLoading(false));
    }
  };

  return (
    <div className="relative pt-3">
      {/* Vertical optical trace linking the Studio frame/bezel directly to the Coding Actuator Dock */}
      <div
        aria-hidden="true"
        className="mx-auto -mt-3 h-3 w-[2px] bg-gradient-to-b from-[#DC415F] to-[#DC415F]/40"
      />

      <div className="rounded-2xl border border-[#DFDDD6] bg-[#FAF9F6] p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
        <div className="flex flex-col gap-2 rounded-xl border border-[#E6E3DC] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full transition-colors ${
                  isBusy ? 'animate-pulse bg-[#DC415F]' : 'bg-[#DC415F]'
                }`}
              />
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#5E5E66]">
                {badgeText}
              </span>
            </div>
            <div className="truncate text-xs text-[#5E5E66]">{sublabel}</div>
          </div>

          <button
            type="button"
            data-testid={testId}
            disabled={isBusy}
            onClick={handlePress}
            className="group relative inline-flex shrink-0 items-center justify-center gap-2.5 overflow-hidden rounded-xl border border-[#18181B] bg-[#1D1D21] px-5 py-2.5 font-mono text-xs font-bold tracking-wide text-white shadow-[0_3px_0_0_#09090B] transition-all hover:border-[#DC415F] hover:bg-[#DC415F] hover:shadow-[0_3px_0_0_#9F1D37] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC415F] focus-visible:ring-offset-2 active:translate-y-[2px] active:shadow-[0_1px_0_0_#9F1D37] disabled:cursor-wait disabled:opacity-80"
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin text-white" />
            ) : (
              <Terminal className="h-4 w-4 text-[#F5B0BE] transition-colors group-hover:text-white" />
            )}
            <span>{isBusy ? 'Opening Workspace...' : label}</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
