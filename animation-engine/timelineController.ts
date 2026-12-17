import type { ExecutionEvent } from '../shared/types';

export interface TimelineState {
  events: ExecutionEvent[];
  currentStepIndex: number;
  isPlaying: boolean;
  speed: number; // 0.25 | 0.5 | 1 | 1.5 | 2 | 3
}

export function getStepDelayMs(event: ExecutionEvent | undefined, speed: number): number {
  const base = event?.animationMetadata?.durationMs ?? 650;
  const safeSpeed = Math.max(0.25, Math.min(4, speed));
  return Math.round(base / safeSpeed);
}

export function clampStepIndex(index: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(total - 1, index));
}

export function getChangedVariableDetails(
  events: ExecutionEvent[],
  currentIndex: number
): Record<string, { previous?: string; current: string }> {
  const result: Record<string, { previous?: string; current: string }> = {};
  const curr = events[currentIndex];
  if (!curr) return result;
  const prev = currentIndex > 0 ? events[currentIndex - 1] : undefined;

  const prevVars = new Map<string, string>();
  if (prev) {
    for (const frame of prev.stack) {
      for (const v of frame.locals) {
        prevVars.set(`${frame.functionName}.${v.name}`, v.displayValue);
      }
    }
  }

  for (const frame of curr.stack) {
    for (const v of frame.locals) {
      const key = `${frame.functionName}.${v.name}`;
      result[v.name] = {
        previous: prevVars.get(key),
        current: v.displayValue,
      };
    }
  }

  return result;
}
