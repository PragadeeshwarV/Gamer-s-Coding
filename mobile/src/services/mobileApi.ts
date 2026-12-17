import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  ExecutionTraceResponse,
  ProgrammingLanguage,
  QuestionAnalysisResponse,
} from '../../../shared/types';

// Configure your LAN IP when testing on physical Android/iOS device
export const MOBILE_API_BASE = process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:8000';

const HISTORY_KEY = 'gamers_coding_mobile_history_v1';

export interface MobileHistoryEntry {
  id: string;
  title: string;
  mode: 'code' | 'question';
  content: string;
  timestamp: string;
  cachedTrace?: ExecutionTraceResponse;
}

export async function saveOfflineHistory(entry: MobileHistoryEntry): Promise<void> {
  const existing = await loadOfflineHistory();
  const updated = [entry, ...existing.filter((e) => e.id !== entry.id)].slice(0, 20);
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
}

export async function loadOfflineHistory(): Promise<MobileHistoryEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as MobileHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export async function runMobileTrace(
  code: string,
  language: ProgrammingLanguage
): Promise<ExecutionTraceResponse> {
  try {
    const res = await fetch(`${MOBILE_API_BASE}/api/execute/trace`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, language }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as ExecutionTraceResponse;
  } catch {
    // Graceful offline demo trace if backend isn't reachable on device
    const lines = code.split('\n').filter((l) => l.trim());
    return {
      success: true,
      language,
      totalSteps: lines.length,
      events: lines.map((ln, idx) => ({
        stepIndex: idx,
        eventType: 'variable_create',
        line: idx + 1,
        codeLine: ln.trim(),
        timestampMs: idx * 200,
        explanation: {
          beginner: `Offline preview for line ${idx + 1}: ${ln.trim()}`,
          intermediate: `Step ${idx + 1}: ${ln.trim()}`,
          advanced: `Line ${idx + 1}: ${ln.trim()}`,
        },
        conceptTag: 'variable',
        stack: [
          {
            frameId: 'main',
            functionName: 'main',
            line: idx + 1,
            depth: 0,
            args: {},
            locals: [{ name: 'step', value: idx + 1, displayValue: String(idx + 1), typeName: 'int', scope: 'main' }],
            isActive: true,
          },
        ],
        heap: [],
        linkedLists: [],
        stdout: [],
        changedVariables: ['step'],
        animationMetadata: { durationMs: 600, emphasis: 'normal' },
      })),
      callGraph: { nodes: [{ id: 'main', label: 'main', calls: 1, maxDepth: 1 }], edges: [] },
      complexityEstimate: { time: 'O(n)', space: 'O(1)', rationale: 'Offline mobile preview trace.' },
      detectedConcepts: ['variable'],
      executionTimeMs: 5,
    };
  }
}

export async function analyzeMobileQuestion(prompt: string): Promise<QuestionAnalysisResponse> {
  const res = await fetch(`${MOBILE_API_BASE}/api/questions/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as QuestionAnalysisResponse;
}
