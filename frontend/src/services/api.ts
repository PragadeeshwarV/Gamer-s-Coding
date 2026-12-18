import type {
  CodebaseAnalysisResponse,
  ExecutionEvent,
  ExecutionTraceResponse,
  LearningLevel,
  ProgrammingLanguage,
  QuestionAnalysisResponse,
  TutorRequest,
} from '@shared/types';

const API_OVERRIDE_KEY = 'gamers_coding_api_url';

export function getApiBase(): string {
  const envUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  const cleanEnv = envUrl ? envUrl.replace(/\/+$/, '') : '';
  if (typeof window !== 'undefined') {
    const saved = window.localStorage?.getItem(API_OVERRIDE_KEY)?.trim();
    if (saved && /^https?:\/\//i.test(saved)) {
      const isHttpsPage = window.location?.protocol === 'https:';
      // Avoid Mixed Content ("Failed to fetch") when a stale http:// URL was saved before HTTPS deploy
      if (!isHttpsPage || /^https:\/\//i.test(saved)) {
        return saved.replace(/\/+$/, '');
      }
    }
    const injected = (window as unknown as { __GAMERS_CODING_API_URL__?: string }).__GAMERS_CODING_API_URL__;
    if (injected?.trim()) return injected.trim().replace(/\/+$/, '');
  }
  return cleanEnv;
}

export function setCustomApiBase(url: string): void {
  if (typeof window === 'undefined') return;
  const cleaned = url.trim().replace(/\/+$/, '');
  if (cleaned) {
    window.localStorage.setItem(API_OVERRIDE_KEY, cleaned);
  } else {
    window.localStorage.removeItem(API_OVERRIDE_KEY);
  }
}

export function getTraceWebSocketUrl(): string {
  const base = getApiBase();
  if (base) {
    return `${base.replace(/^http/i, 'ws')}/ws/trace`;
  }
  if (typeof window !== 'undefined' && window.location?.host) {
    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${window.location.host}/ws/trace`;
  }
  return 'ws://localhost:8000/ws/trace';
}

const SESSION_KEY = 'gamers_coding_session_id';

export function getClientSessionId(): string {
  if (typeof window === 'undefined') return 'ssr-session';
  let existing = window.localStorage.getItem(SESSION_KEY);
  if (!existing) {
    existing = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(SESSION_KEY, existing);
  }
  return existing;
}

async function parseJsonErrorMessage(res: Response): Promise<string> {
  const errText = (await res.text()).trim();
  if (!errText) {
    return `HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''} (empty response from server)`;
  }
  try {
    const parsed = JSON.parse(errText) as { detail?: unknown; message?: unknown; error?: unknown };
    if (parsed?.detail !== undefined) {
      return typeof parsed.detail === 'string' ? parsed.detail : JSON.stringify(parsed.detail);
    }
    if (parsed?.message !== undefined) {
      return String(parsed.message);
    }
    if (parsed?.error !== undefined) {
      return String(parsed.error);
    }
  } catch {
    // Plain-text or HTML error payload — handled cleanly below
  }
  if (/^<!doctype html|^<html/i.test(errText)) {
    return `Backend returned HTML instead of JSON (HTTP ${res.status}). Check your Backend Server URL or VITE_API_URL configuration.`;
  }
  return errText;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const base = getApiBase();
  const fetchInit: RequestInit = {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Session-Id': getClientSessionId(),
      ...(init?.headers || {}),
    },
  };
  let res: Response;
  try {
    res = await fetch(`${base}${url}`, fetchInit);
  } catch (err) {
    // Recover automatically if a stale localStorage custom API URL fails on a web deployment
    const isWebOrigin =
      typeof window !== 'undefined' && /^https?:$/i.test(window.location?.protocol || '');
    const hasSavedOverride =
      typeof window !== 'undefined' && Boolean(window.localStorage?.getItem(API_OVERRIDE_KEY)?.trim());
    const envUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/+$/, '') || '';
    if (isWebOrigin && hasSavedOverride && base !== envUrl) {
      try {
        res = await fetch(`${envUrl}${url}`, fetchInit);
        window.localStorage?.removeItem(API_OVERRIDE_KEY);
      } catch {
        const detail = err instanceof Error ? err.message : 'Network error';
        throw new Error(
          `Could not reach the backend server (${detail}). Make sure the backend API is running or check your server URL.`
        );
      }
    } else {
      const detail = err instanceof Error ? err.message : 'Network error';
      throw new Error(
        `Could not reach the backend server (${detail}). Make sure the backend API is running or check your server URL.`
      );
    }
  }
  if (!res.ok) {
    throw new Error(await parseJsonErrorMessage(res));
  }
  const rawText = (await res.text()).trim();
  if (!rawText) {
    throw new Error(
      `Backend returned an empty response (HTTP ${res.status}) for ${url}. Verify the backend server is reachable.`
    );
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    if (/^<!doctype html|^<html/i.test(rawText)) {
      throw new Error(
        `Backend returned HTML instead of JSON for ${url}. Check your Backend Server URL or VITE_API_URL configuration.`
      );
    }
    throw new Error(`Invalid JSON response from server (HTTP ${res.status}).`);
  }
}

function uploadFormWithProgress<T>(
  url: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${getApiBase()}${url}`);
    xhr.setRequestHeader('X-Session-Id', getClientSessionId());

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (onProgress) onProgress(100);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as T);
        } catch {
          reject(new Error('Invalid JSON response from server.'));
        }
      } else {
        let msg = xhr.responseText || `Upload failed (HTTP ${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (parsed?.detail) msg = String(parsed.detail);
        } catch {
          // keep raw message
        }
        reject(new Error(msg));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file. Make sure the backend server is running.'));
    xhr.ontimeout = () => reject(new Error('Upload timed out. Try a smaller file.'));
    xhr.send(formData);
  });
}

export interface QuestionUploadResponse {
  filename: string;
  sourceType: 'image' | 'pdf' | 'docx' | 'text';
  engine: string;
  extractedText: string;
  isUnclear?: boolean;
  warning?: string | null;
  width?: number;
  height?: number;
  pageCount?: number;
  analysis?: QuestionAnalysisResponse | null;
}

export interface ChallengeItem {
  id: string;
  type: string;
  topic: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  language: string;
  relatedLessonId?: string | null;
  title: string;
  code: string;
  question: string;
  options: string[];
  completed?: boolean;
  attempted?: boolean;
}

export interface ChallengesResponse {
  challenges: ChallengeItem[];
  topics: Array<{ id: string; label: string }>;
  completedIds: string[];
  attemptedIds: string[];
  totalBankCount: number;
}

export interface DownloadArtifactInfo {
  platform: string;
  label: string;
  filename: string;
  available: boolean;
  sizeBytes: number;
  downloadUrl: string | null;
}

export interface ConversationSummary {
  id: string;
  sessionId: string;
  title: string;
  contextType: string;
  context: Record<string, unknown>;
  messageCount: number;
  lastMessagePreview: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface TutorStatusResponse {
  defaultProvider: 'gemini' | 'openai' | 'offline';
  geminiConfigured: boolean;
  geminiModel: string;
  openaiConfigured: boolean;
  historyLimit: number;
  maxPromptChars: number;
}

export interface ExecutionSummaryContext {
  success: boolean;
  language: ProgrammingLanguage;
  totalSteps: number;
  stdout: string[];
  error?: {
    errorType: string;
    message: string;
    line: number;
    friendlyExplanation?: string;
    suggestedFix?: string;
  };
}

export interface StoredChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  metadata?: {
    mode?: string;
    model?: string;
    suggestedFollowUps?: string[];
    notice?: string;
  };
  createdAt: string | null;
}

export interface ConversationDetail {
  id: string;
  sessionId: string;
  title: string;
  contextType: string;
  context: Record<string, unknown>;
  createdAt: string | null;
  updatedAt: string | null;
  messages: StoredChatMessage[];
}

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  conceptTag: string;
  lessonId?: string | null;
  codeLine?: number | null;
  createdAt: string | null;
  updatedAt?: string | null;
}

export interface TopicGuideResponse {
  id: string;
  title: string;
  visualTheme: 'neural_net' | 'network' | 'database' | 'os_scheduler' | 'web_assembly' | 'custom_flow';
  simpleExplanation: string;
  realWorldAnalogy: string;
  keySteps: string[];
  miniCode: string;
  checkQuestion: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
  nextTopics: string[];
  source: string;
}

export const apiClient = {
  health: () => requestJson<{ status: string; offlineReady: boolean }>('/api/health'),

  learnTopic: (topic: string, level: LearningLevel = 'beginner') =>
    requestJson<TopicGuideResponse>('/api/learn/topic', {
      method: 'POST',
      body: JSON.stringify({ topic, level }),
    }),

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

  testQuestionSolution: (code: string, language: ProgrammingLanguage, testHarness: string) =>
    requestJson<{
      passed: boolean;
      trace: ExecutionTraceResponse;
      stdout: string[];
      error?: { errorType: string; message: string; line: number; friendlyExplanation: string; suggestedFix: string };
    }>('/api/questions/test', {
      method: 'POST',
      body: JSON.stringify({ code, language, testHarness }),
    }),

  uploadQuestionFile: (file: File, onProgress?: (percent: number) => void) => {
    const form = new FormData();
    form.append('file', file, file.name);
    return uploadFormWithProgress<QuestionUploadResponse>('/api/questions/upload', form, onProgress);
  },

  analyzeCodebase: (projectName: string, files: Array<{ path: string; content: string }>) =>
    requestJson<CodebaseAnalysisResponse>('/api/codebase/analyze', {
      method: 'POST',
      body: JSON.stringify({ projectName, files }),
    }),

  uploadCodebaseFiles: (files: FileList | File[], onProgress?: (percent: number) => void) => {
    const form = new FormData();
    Array.from(files).forEach((f) => {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      form.append('files', f, rel);
    });
    return uploadFormWithProgress<
      CodebaseAnalysisResponse & {
        uploadedFiles?: Array<{ path: string; content: string }>;
        skippedFiles?: string[];
        notices?: string[];
      }
    >('/api/codebase/upload', form, onProgress);
  },

  getTutorStatus: () => requestJson<TutorStatusResponse>('/api/tutor/status'),

  askTutor: (req: TutorRequest) =>
    requestJson<{ answer: string; mode: string; model?: string; suggestedFollowUps: string[]; notice?: string }>(
      '/api/tutor/ask',
      {
        method: 'POST',
        body: JSON.stringify(req),
      }
    ),

  // Persistent Chat History APIs
  listConversations: () =>
    requestJson<{ sessionId: string; conversations: ConversationSummary[] }>('/api/conversations'),

  createConversation: (payload?: { title?: string; contextType?: string; context?: Record<string, unknown> }) =>
    requestJson<ConversationDetail>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  getConversation: (conversationId: string) =>
    requestJson<ConversationDetail>(`/api/conversations/${conversationId}`),

  renameConversation: (conversationId: string, title: string) =>
    requestJson<{ id: string; title: string }>(`/api/conversations/${conversationId}`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    }),

  deleteConversation: (conversationId: string) =>
    requestJson<{ deleted: boolean; id: string }>(`/api/conversations/${conversationId}`, {
      method: 'DELETE',
    }),

  clearConversationMessages: (conversationId: string) =>
    requestJson<{ cleared: boolean; id: string }>(`/api/conversations/${conversationId}/messages`, {
      method: 'DELETE',
    }),

  sendConversationMessage: (
    conversationId: string,
    payload: {
      content: string;
      level: LearningLevel;
      code?: string;
      language?: ProgrammingLanguage;
      currentStep?: ExecutionEvent | null;
      executionSummary?: ExecutionSummaryContext | null;
      problemTitle?: string;
      lessonTitle?: string;
      recentMistakes?: string[];
      provider?: 'offline' | 'openai' | 'gemini' | '';
      apiKey?: string;
      model?: string;
      retryLast?: boolean;
      attachCodeContext?: boolean;
    }
  ) =>
    requestJson<{
      conversationId: string;
      title: string;
      userMessage: StoredChatMessage;
      assistantMessage: StoredChatMessage;
    }>(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  streamConversationMessage: async (
    conversationId: string,
    payload: {
      content: string;
      level: LearningLevel;
      code?: string;
      language?: ProgrammingLanguage;
      currentStep?: ExecutionEvent | null;
      executionSummary?: ExecutionSummaryContext | null;
      problemTitle?: string;
      lessonTitle?: string;
      recentMistakes?: string[];
      provider?: 'offline' | 'openai' | 'gemini' | '';
      apiKey?: string;
      model?: string;
      retryLast?: boolean;
      attachCodeContext?: boolean;
    },
    callbacks: {
      onDelta: (delta: string) => void;
      onDone: (res: {
        conversationId: string;
        title: string;
        userMessage: StoredChatMessage;
        assistantMessage: StoredChatMessage;
      }) => void;
      onError: (err: { errorType?: string; message: string; retryable?: boolean }) => void;
      signal?: AbortSignal;
    }
  ): Promise<void> => {
    const res = await fetch(`${getApiBase()}/api/conversations/${conversationId}/messages/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Session-Id': getClientSessionId(),
      },
      body: JSON.stringify(payload),
      signal: callbacks.signal,
    });

    if (!res.ok) {
      let msg = `Request failed (HTTP ${res.status})`;
      let errorType = 'http_error';
      let retryable = res.status >= 500 || res.status === 429;
      try {
        const parsed = await res.json();
        if (parsed?.detail) msg = String(parsed.detail);
        if (parsed?.errorType) errorType = String(parsed.errorType);
        if (typeof parsed?.retryable === 'boolean') retryable = parsed.retryable;
      } catch {
        // keep default message
      }
      callbacks.onError({ errorType, message: msg, retryable });
      return;
    }

    if (!res.body) {
      callbacks.onError({ errorType: 'stream_error', message: 'Streaming response body unavailable.', retryable: true });
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let sepIndex = buffer.indexOf('\n\n');
      while (sepIndex !== -1) {
        const rawBlock = buffer.slice(0, sepIndex).trim();
        buffer = buffer.slice(sepIndex + 2);
        sepIndex = buffer.indexOf('\n\n');

        if (!rawBlock) continue;
        for (const line of rawBlock.split('\n')) {
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          try {
            const ev = JSON.parse(jsonStr);
            if (ev.type === 'chunk' && typeof ev.delta === 'string') {
              callbacks.onDelta(ev.delta);
            } else if (ev.type === 'done') {
              callbacks.onDone(ev);
              return;
            } else if (ev.type === 'error') {
              callbacks.onError({
                errorType: ev.errorType,
                message: ev.message || 'Mayura could not complete that response.',
                retryable: ev.retryable ?? true,
              });
              return;
            }
          } catch {
            // ignore partial SSE JSON
          }
        }
      }
    }
  },

  getChallenges: (params?: { topic?: string; difficulty?: string; refresh?: boolean }) => {
    const sp = new URLSearchParams();
    if (params?.topic && params.topic !== 'all') sp.set('topic', params.topic);
    if (params?.difficulty && params.difficulty !== 'all') sp.set('difficulty', params.difficulty);
    if (params?.refresh) sp.set('refresh', 'true');
    const qs = sp.toString();
    return requestJson<ChallengesResponse>(`/api/challenges${qs ? `?${qs}` : ''}`);
  },

  verifyChallenge: (challengeId: string, userAnswer: string) =>
    requestJson<{
      correct: boolean;
      correctAnswer: string;
      explanation: string;
      completedIds: string[];
      attemptedIds: string[];
      totalBankCount: number;
    }>('/api/challenges/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeId, userAnswer }),
    }),

  getGlossary: (q?: string, topic?: string) => {
    const sp = new URLSearchParams();
    if (q && q.trim()) sp.set('q', q.trim());
    if (topic && topic !== 'all') sp.set('topic', topic);
    const qs = sp.toString();
    return requestJson<{
      terms: Array<{
        id: string;
        term: string;
        category: 'fundamentals' | 'python' | 'oop' | 'data-structures' | 'algorithms';
        level: 'beginner' | 'intermediate' | 'advanced';
        shortMeaning: string;
        beginnerAnalogy: string;
        exampleCode: string;
        relatedLessonId: string | null;
        relatedQuestionPrompt: string;
      }>;
      categories: Array<{ id: string; label: string }>;
      totalCount: number;
    }>(`/api/glossary${qs ? `?${qs}` : ''}`);
  },

  getDownloads: () =>
    requestJson<{ downloads: Record<string, DownloadArtifactInfo> }>('/api/downloads'),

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

  listNotes: (q?: string, topic?: string) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (topic && topic !== 'all') params.set('topic', topic);
    const qs = params.toString();
    return requestJson<{ notes: NoteItem[] }>(`/api/notes${qs ? `?${qs}` : ''}`);
  },

  addNote: (payload: {
    title: string;
    body: string;
    conceptTag: string;
    lessonId?: string;
    codeLine?: number;
  }) =>
    requestJson<NoteItem>('/api/notes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateNote: (
    id: string,
    payload: {
      title?: string;
      body?: string;
      conceptTag?: string;
      lessonId?: string;
      codeLine?: number;
    }
  ) =>
    requestJson<NoteItem>(`/api/notes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteNote: (id: string) => requestJson(`/api/notes/${id}`, { method: 'DELETE' }),

  getProgress: () =>
    requestJson<{
      xp: number;
      streakDays: number;
      completedConcepts: string[];
      completedLessons: string[];
      achievements: string[];
      quizResults: Record<string, boolean>;
      mistakes: string[];
      recentTopics: string[];
      lastPosition: Record<string, unknown>;
      quizzesPassed: number;
      tracesRun: number;
      questionsAnalyzed: number;
      dailyGoalTarget: number;
    }>('/api/progress'),

  recordProgress: (
    action:
      | 'concept_completed'
      | 'lesson_completed'
      | 'topic_visited'
      | 'quiz_passed'
      | 'quiz_mistake'
      | 'last_position',
    extra?: {
      conceptId?: string;
      lessonId?: string;
      topic?: string;
      detail?: string;
      position?: Record<string, unknown>;
    }
  ) =>
    requestJson<{
      xp: number;
      completedConcepts: string[];
      completedLessons: string[];
      recentTopics: string[];
      achievements: string[];
    }>('/api/progress/event', {
      method: 'POST',
      body: JSON.stringify({ action, ...(extra || {}) }),
    }),
};

export function getExplanationForLevel(
  expl: { beginner: string; intermediate: string; advanced: string } | undefined,
  level: LearningLevel
): string {
  if (!expl) return '';
  return expl[level] || expl.beginner;
}
