import React, { useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';

interface Props {
  label?: string;
  sublabel?: string;
  badgeText?: string;
  onLaunch: () => void | Promise<void>;
  loading?: boolean;
  testId?: string;
}

/**
 * CodingLaunchDock:
 * Single clean workspace action bar directly anchored underneath the Studio workstation
 * with deliberate resting, hover, focus-visible, pressed, and loading states (zero nested boxes or decorative dots).
 */
export const CodingLaunchDock: React.FC<Props> = ({
  label = 'Enter Coding Studio',
  sublabel = '17-Language Isolated Sandbox · Live Trace & Editor',
  badgeText = 'Workspace Ready',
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
    <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border-hairline)] pt-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-0.5">
        <div className="text-xs font-medium text-[var(--ink-secondary)]">{badgeText}</div>
        <div className="truncate text-sm text-[var(--ink-primary)]">{sublabel}</div>
      </div>

      <button
        type="button"
        data-testid={testId}
        disabled={isBusy}
        onClick={handlePress}
        className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#18181A] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#B42343] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B42343] focus-visible:ring-offset-2 active:translate-y-[1px] disabled:cursor-wait disabled:opacity-75"
      >
        {isBusy && <Loader2 className="h-4 w-4 animate-spin" />}
        <span>{isBusy ? 'Opening Workspace...' : label}</span>
        {!isBusy && <ArrowRight className="h-4 w-4" />}
      </button>
    </div>
  );
};
