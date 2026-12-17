import type {
  CodebaseAnalysisResponse,
  ExecutionTraceResponse,
  LearningLevel,
  ProgrammingLanguage,
  QuestionAnalysisResponse,
  TutorRequest,
} from '@shared/types';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || '';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const apiClient = {
  health: () => requestJson<{ status: string; offlineReady: boolean }>('/api/health'),

  executeTrace: (code: string, language: ProgrammingLanguage) =>
    requestJson<ExecutionTraceResponse>('/api/execute/trace', {
      method: 'POST',
      body: JSON.stringify({ code, language }),
    }),

  analyzeQuestion: (prompt: string) =>
    requestJson<QuestionAnalysisResponse>('/api/questions/analyze', {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    }),

  analyzeCodebase: (projectName: string, files: Array<{ path: string; content: string }>) =>
    requestJson<CodebaseAnalysisResponse>('/api/codebase/analyze', {
      method: 'POST',
      body: JSON.stringify({ projectName, files }),
    }),

  uploadCodebaseFiles: async (files: FileList | File[]) => {
    const form = new FormData();
    Array.from(files).forEach((f) => {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      form.append('files', f, rel);
    });
    const res = await fetch(`${API_BASE}/api/codebase/upload`, {
      method: 'POST',
      body: form,
    });
    if (!res.ok) {
      throw new Error(await res.text());
    }
    return res.json() as Promise<CodebaseAnalysisResponse & { uploadedFiles?: Array<{ path: string; content: string }> }>;
  },

  askTutor: (req: TutorRequest) =>
    requestJson<{ answer: string; mode: string; suggestedFollowUps: string[]; notice?: string }>('/api/tutor/ask', {
      method: 'POST',
      body: JSON.stringify(req),
    }),

  getChallenges: () =>
    requestJson<{
      challenges: Array<{
        id: string;
        type: string;
        title: string;
        code: string;
        question: string;
        options: string[];
        correctAnswer: string;
        explanation: string;
      }>;
    }>('/api/challenges'),

  verifyChallenge: (challengeId: string, userAnswer: string) =>
    requestJson<{ correct: boolean; correctAnswer: string; explanation: string }>('/api/challenges/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeId, userAnswer }),
    }),

  listSessions: () =>
    requestJson<{
      sessions: Array<{
        id: string;
        title: string;
        mode: string;
        language: string;
        content: string;
        createdAt: string;
      }>;
    }>('/api/sessions'),

  saveSession: (payload: {
    title: string;
    mode: 'code' | 'question' | 'codebase' | 'playground';
    language: string;
    content: string;
  }) =>
    requestJson<{ id: string; title: string }>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listBookmarks: () =>
    requestJson<{
      bookmarks: Array<{ id: string; title: string; category: string; targetId: string; snippet: string }>;
    }>('/api/bookmarks'),

  addBookmark: (payload: { title: string; category: string; targetId: string; snippet: string }) =>
    requestJson<{ id: string }>('/api/bookmarks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteBookmark: (id: string) => requestJson(`/api/bookmarks/${id}`, { method: 'DELETE' }),

  listNotes: () =>
    requestJson<{
      notes: Array<{ id: string; title: string; body: string; conceptTag: string; createdAt: string }>;
    }>('/api/notes'),

  addNote: (payload: { title: string; body: string; conceptTag: string }) =>
    requestJson<{ id: string }>('/api/notes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteNote: (id: string) => requestJson(`/api/notes/${id}`, { method: 'DELETE' }),

  getProgress: () =>
    requestJson<{
      xp: number;
      streakDays: number;
      completedConcepts: string[];
      achievements: string[];
      quizzesPassed: number;
      tracesRun: number;
      questionsAnalyzed: number;
      dailyGoalTarget: number;
    }>('/api/progress'),

  recordProgress: (action: 'concept_completed' | 'quiz_passed', conceptId?: string) =>
    requestJson<{ xp: number; completedConcepts: string[] }>('/api/progress/event', {
      method: 'POST',
      body: JSON.stringify({ action, conceptId }),
    }),
};

export function getExplanationForLevel(
  expl: { beginner: string; intermediate: string; advanced: string } | undefined,
  level: LearningLevel
): string {
  if (!expl) return '';
  return expl[level] || expl.beginner;
}
