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
const AUTH_TOKEN_KEY = 'gamers_coding_auth_token';
const REFRESH_TOKEN_KEY = 'gamers_coding_refresh_token';
const TAB_ACTIVE_KEY = 'gc_tab_active_v1';

export function hasActiveTabSession(): boolean {
  if (typeof window === 'undefined' || !window.sessionStorage) return false;
  return window.sessionStorage.getItem(TAB_ACTIVE_KEY) === '1';
}

export function clearTabSessionFlag(): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  window.sessionStorage.removeItem(TAB_ACTIVE_KEY);
}

type AuthExpiredListener = () => void;
const authExpiredListeners = new Set<AuthExpiredListener>();

export function onAuthExpired(listener: AuthExpiredListener): () => void {
  authExpiredListeners.add(listener);
  return () => authExpiredListeners.delete(listener);
}

function notifyAuthExpired(): void {
  authExpiredListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
}

export function getAuthToken(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  return window.localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setAuthToken(token: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (token) {
    window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    window.sessionStorage?.setItem(TAB_ACTIVE_KEY, '1');
  } else {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
    window.sessionStorage?.removeItem(TAB_ACTIVE_KEY);
  }
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  return window.localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setRefreshToken(token: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (token) window.localStorage.setItem(REFRESH_TOKEN_KEY, token);
  else window.localStorage.removeItem(REFRESH_TOKEN_KEY);
}

export function detectClientPlatform(): 'web' | 'desktop' | 'android' {
  if (isNativeCapacitorApp()) return 'android';
  if (typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)) return 'desktop';
  return 'web';
}

export function isNativeCapacitorApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  }).Capacitor;
  if (!cap) return false;
  return typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : true;
}

export function getApiBase(): string {
  const envUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  const cleanEnv = envUrl ? envUrl.replace(/\/+$/, '') : '';
  if (typeof window !== 'undefined') {
    const saved = window.localStorage?.getItem(API_OVERRIDE_KEY)?.trim();
    if (saved && /^https?:\/\//i.test(saved)) {
      const isHttpsPage = window.location?.protocol === 'https:';
      // Avoid Mixed Content ("Failed to fetch") when a stale http:// URL was saved before HTTPS deploy,
      // while still allowing LAN http:// backend URLs inside the native Android Capacitor app.
      if (!isHttpsPage || /^https:\/\//i.test(saved) || isNativeCapacitorApp()) {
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
  const token = getAuthToken();
  const qs = token ? `?token=${encodeURIComponent(token)}` : '';
  const base = getApiBase();
  if (base) {
    return `${base.replace(/^http/i, 'ws')}/ws/trace${qs}`;
  }
  if (typeof window !== 'undefined' && window.location?.host) {
    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${window.location.host}/ws/trace${qs}`;
  }
  return `ws://localhost:8000/ws/trace${qs}`;
}

export function getRoomWebSocketUrl(roomId: string): string {
  const token = getAuthToken();
  const qs = token ? `?token=${encodeURIComponent(token)}` : '';
  const base = getApiBase();
  if (base) {
    return `${base.replace(/^http/i, 'ws')}/ws/interview-room/${encodeURIComponent(roomId)}${qs}`;
  }
  if (typeof window !== 'undefined' && window.location?.host) {
    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${window.location.host}/ws/interview-room/${encodeURIComponent(roomId)}${qs}`;
  }
  return `ws://localhost:8000/ws/interview-room/${encodeURIComponent(roomId)}${qs}`;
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

let inFlightRefresh: Promise<boolean> | null = null;

export async function refreshSessionToken(): Promise<boolean> {
  if (inFlightRefresh) return inFlightRefresh;
  inFlightRefresh = (async () => {
    const base = getApiBase();
    const rt = getRefreshToken();
    try {
      const res = await fetch(`${base}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Session-Id': getClientSessionId(),
        },
        body: JSON.stringify(rt ? { refreshToken: rt } : {}),
      });
      if (!res.ok) {
        if (res.status === 401) {
          setAuthToken(null);
          setRefreshToken(null);
        }
        return false;
      }
      const data = (await res.json()) as { token?: string; refreshToken?: string };
      if (data?.token) {
        setAuthToken(data.token);
        if (data.refreshToken) setRefreshToken(data.refreshToken);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      inFlightRefresh = null;
    }
  })();
  return inFlightRefresh;
}

function isPublicAuthFlow(url: string): boolean {
  return (
    url.startsWith('/api/auth/login') ||
    url.startsWith('/api/auth/register') ||
    url.startsWith('/api/auth/refresh') ||
    url.startsWith('/api/auth/reset-password') ||
    url.startsWith('/api/auth/verify-email/confirm')
  );
}

function parseErrorMessageFromText(status: number, rawText: string): string {
  const errText = rawText.trim();
  if (!errText) {
    return `HTTP ${status} (empty response from server)`;
  }
  try {
    const parsed = JSON.parse(errText) as { detail?: unknown; message?: unknown; error?: unknown };
    if (parsed?.detail !== undefined) {
      return typeof parsed.detail === 'string' ? parsed.detail : JSON.stringify(parsed.detail);
    }
    if (parsed?.message !== undefined) return String(parsed.message);
    if (parsed?.error !== undefined) return String(parsed.error);
  } catch {
    // Plain-text or HTML error payload — handled cleanly below
  }
  if (/^<!doctype html|^<html/i.test(errText)) {
    return `Backend returned HTML instead of JSON (HTTP ${status}). Check your Backend Server URL or VITE_API_URL configuration.`;
  }
  return errText;
}

async function requestJson<T>(url: string, init?: RequestInit, _retried = false): Promise<T> {
  const base = getApiBase();
  const authToken = getAuthToken();
  const fetchInit: RequestInit = {
    credentials: 'same-origin',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Session-Id': getClientSessionId(),
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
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
  if (res.status === 401 && !_retried && !isPublicAuthFlow(url)) {
    const hadCredentials = Boolean(getAuthToken() || getRefreshToken());
    if (hadCredentials && (await refreshSessionToken())) {
      return requestJson<T>(url, init, true);
    }
    if (hadCredentials) {
      setAuthToken(null);
      setRefreshToken(null);
      notifyAuthExpired();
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
  onProgress?: (percent: number) => void,
  retried = false
): Promise<T> {
  return new Promise((resolve, reject) => {
    const send = () => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${getApiBase()}${url}`);
      xhr.setRequestHeader('X-Session-Id', getClientSessionId());
      const authToken = getAuthToken();
      if (authToken) {
        xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
      }

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) {
          onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
        }
      };

      xhr.onload = () => {
        if (xhr.status === 401 && !retried && !isPublicAuthFlow(url)) {
          const hadCredentials = Boolean(getAuthToken() || getRefreshToken());
          if (hadCredentials) {
            void refreshSessionToken().then((refreshed) => {
              if (refreshed) {
                if (onProgress) onProgress(0);
                uploadFormWithProgress<T>(url, formData, onProgress, true).then(resolve, reject);
                return;
              }
              setAuthToken(null);
              setRefreshToken(null);
              notifyAuthExpired();
              reject(new Error(parseErrorMessageFromText(xhr.status, xhr.responseText)));
            });
            return;
          }
        }
        if (onProgress) onProgress(100);
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText) as T);
          } catch {
            reject(new Error('Invalid JSON response from server.'));
          }
        } else {
          reject(new Error(parseErrorMessageFromText(xhr.status, xhr.responseText || `Upload failed (HTTP ${xhr.status})`)));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading file. Make sure the backend server is running.'));
      xhr.ontimeout = () => reject(new Error('Upload timed out. Try a smaller file.'));
      xhr.send(formData);
    };
    send();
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
  version?: string;
  osRequirement?: string;
  packageId?: string;
  sha256?: string | null;
  updatedAt?: string | null;
  source?: string;
  available: boolean;
  sizeBytes: number;
  downloadUrl: string | null;
}

export interface RuntimeLanguageInfo {
  id: string;
  label: string;
  category: 'executable' | 'query' | 'markup_style';
  executionSupported: boolean;
  mode: string;
  runtimeLabel: string;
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
      harnessAvailable?: boolean;
      message?: string | null;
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
  listConversations: (q?: string) => {
    const qs = q && q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    return requestJson<{ sessionId: string; conversations: ConversationSummary[] }>(`/api/conversations${qs}`);
  },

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
    const url = `/api/conversations/${conversationId}/messages/stream`;

    const run = async (retried: boolean): Promise<void> => {
      const authToken = getAuthToken();
      const res = await fetch(`${getApiBase()}${url}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Session-Id': getClientSessionId(),
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(payload),
        signal: callbacks.signal,
      });

      if (res.status === 401 && !retried && !isPublicAuthFlow(url)) {
        const hadCredentials = Boolean(getAuthToken() || getRefreshToken());
        if (hadCredentials && (await refreshSessionToken())) {
          return run(true);
        }
        if (hadCredentials) {
          setAuthToken(null);
          setRefreshToken(null);
          notifyAuthExpired();
        }
      }

      if (!res.ok) {
        let errorType = 'http_error';
        let retryable = res.status >= 500 || res.status === 429;
        const raw = await res.text().catch(() => '');
        let message = parseErrorMessageFromText(res.status, raw);
        if (!raw.trim()) message = `Request failed (HTTP ${res.status})`;
        try {
          const parsed = JSON.parse(raw) as { detail?: unknown; errorType?: unknown; retryable?: unknown };
          if (parsed?.errorType) errorType = String(parsed.errorType);
          if (typeof parsed?.retryable === 'boolean') retryable = parsed.retryable;
        } catch {
          // non-JSON error body already converted to a readable message
        }
        if (res.status === 401 || res.status === 403) retryable = false;
        callbacks.onError({ errorType, message, retryable });
        return;
      }

      if (!res.body) {
        callbacks.onError({ errorType: 'stream_error', message: 'Streaming response body unavailable.', retryable: true });
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let terminal = false;

      const dispatchBlock = (rawBlock: string): boolean => {
        const dataLines: string[] = [];
        for (const rawLine of rawBlock.split(/\r?\n/)) {
          if (rawLine.startsWith('data:')) dataLines.push(rawLine.slice(5).trimStart());
        }
        if (dataLines.length === 0) return false;
        const jsonStr = dataLines.join('\n').trim();
        if (!jsonStr) return false;
        let ev: {
          type?: string;
          delta?: string;
          errorType?: string;
          message?: string;
          retryable?: boolean;
        };
        try {
          ev = JSON.parse(jsonStr);
        } catch {
          return false;
        }
        if (ev?.type === 'chunk' && typeof ev.delta === 'string') {
          callbacks.onDelta(ev.delta);
          return false;
        }
        if (ev?.type === 'done') {
          terminal = true;
          callbacks.onDone(ev as Parameters<typeof callbacks.onDone>[0]);
          return true;
        }
        if (ev?.type === 'error') {
          terminal = true;
          callbacks.onError({
            errorType: ev.errorType,
            message: ev.message || 'Mayura could not complete that response.',
            retryable: ev.retryable ?? true,
          });
          return true;
        }
        return false;
      };

      const drainEvents = (flushRemainder: boolean): boolean => {
        let match = buffer.match(/\r?\n\r?\n/);
        while (match && match.index !== undefined) {
          const rawBlock = buffer.slice(0, match.index);
          buffer = buffer.slice(match.index + match[0].length);
          if (rawBlock.trim() && dispatchBlock(rawBlock)) return true;
          match = buffer.match(/\r?\n\r?\n/);
        }
        if (flushRemainder && buffer.trim()) {
          const remainder = buffer;
          buffer = '';
          if (dispatchBlock(remainder)) return true;
        }
        return false;
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          drainEvents(true);
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        if (drainEvents(false)) {
          try {
            await reader.cancel();
          } catch {
            // stream already closed
          }
          return;
        }
      }

      if (!terminal) {
        callbacks.onError({
          errorType: 'stream_incomplete',
          message: 'The response stream ended unexpectedly. Please click Retry.',
          retryable: true,
        });
      }
    };

    await run(false);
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

  // -------- Auth, Profile, Themes & Dashboard --------
  getAuthConfig: () =>
    requestJson<{
      githubOAuthConfigured: boolean;
      emailDeliveryConfigured: boolean;
      requiredEnvForGitHub: string[];
      requiredEnvForEmail: string[];
      supportedThemes: string[];
    }>('/api/auth/config'),

  register: (payload: {
    email: string;
    password: string;
    confirmPassword?: string;
    fullName: string;
    platform?: string;
    deviceLabel?: string;
  }) =>
    requestJson<{
      registered: boolean;
      requiresLogin: boolean;
      email: string;
      message: string;
      emailVerificationSent: boolean;
      emailVerificationNotice: string;
    }>('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),

  login: (payload: { email: string; password: string; platform?: string; deviceLabel?: string }) =>
    requestJson<{ token: string; refreshToken?: string; user: AuthenticatedUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  refreshAuth: (refreshToken?: string) =>
    requestJson<{ token: string; refreshToken?: string; user: AuthenticatedUser }>('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    }),

 logout: () =>
  requestJson<{ loggedOut: boolean }>('/api/auth/logout', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: getRefreshToken() }),
  }),
  getMe: () => requestJson<{ user: AuthenticatedUser }>('/api/auth/me'),
  listAuthSessions: () =>
    requestJson<{
      sessions: Array<{
        id: string;
        platform: string;
        deviceLabel: string;
        current: boolean;
        createdAt: string | null;
        expiresAt: string | null;
      }>;
    }>('/api/auth/sessions'),
  revokeAuthSession: (prefix: string) =>
    requestJson<{ revoked: boolean }>(`/api/auth/sessions/${prefix}`, { method: 'DELETE' }),
  requestEmailVerification: () =>
    requestJson<{ alreadyVerified: boolean; emailSent: boolean; notice: string }>(
      '/api/auth/verify-email/request',
      { method: 'POST' }
    ),
  confirmEmailVerification: (token: string) =>
    requestJson<{ verified: boolean; email: string }>('/api/auth/verify-email/confirm', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
  forgotPassword: (email: string) =>
    requestJson<{ accepted: boolean; emailSent: boolean; notice: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (token: string, newPassword: string) =>
    requestJson<{ reset: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    requestJson<{ changed: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  getGithubOAuthUrl: (redirectUri?: string) =>
    requestJson<{ url: string; state: string }>(
      `/api/auth/github/url${redirectUri ? `?redirectUri=${encodeURIComponent(redirectUri)}` : ''}`
    ),
  exchangeGithubCode: (payload: {
    code: string;
    redirectUri?: string;
    platform?: string;
    deviceLabel?: string;
  }) =>
    requestJson<{ token: string; refreshToken?: string; user: AuthenticatedUser }>('/api/auth/github/exchange', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProfile: (payload: Partial<UserProfileData> & { fullName?: string; avatarUrl?: string }) =>
    requestJson<{ user: AuthenticatedUser }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updateTheme: (themeId: string) =>
    requestJson<{ themeId: string; synced: boolean }>('/api/profile/theme', {
      method: 'PUT',
      body: JSON.stringify({ themeId }),
    }),
  updateMayuraCustomization: (payload: { accessory?: string; effect?: string; background?: string }) =>
    requestJson<{ mayuraConfig: MayuraCustomizationConfig; synced: boolean }>('/api/profile/mayura', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getDashboard: () => requestJson<DashboardSummary>('/api/dashboard'),

  // -------- Playground --------
  getPlaygroundLanguages: () =>
    requestJson<{ languages: RuntimeLanguageInfo[] }>('/api/playground/languages'),
  runPlayground: (payload: {
    programId?: string;
    title?: string;
    language: string;
    code: string;
    customInput?: string;
    testCases?: Array<{ label: string; call: string; expected: string }>;
  }) =>
    requestJson<PlaygroundRunResult>('/api/playground/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listPlaygroundPrograms: () =>
    requestJson<{ programs: SavedProgramItem[] }>('/api/playground/programs'),
  savePlaygroundProgram: (payload: {
    title: string;
    language: string;
    code: string;
    customInput?: string;
    testCases?: Array<{ label: string; call: string; expected: string }>;
    lastOutput?: string;
    lastError?: string;
  }) =>
    requestJson<{ id: string; title: string; newlyUnlocked: string[] }>('/api/playground/programs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePlaygroundProgram: (
    id: string,
    payload: {
      title: string;
      language: string;
      code: string;
      customInput?: string;
      testCases?: Array<{ label: string; call: string; expected: string }>;
      lastOutput?: string;
      lastError?: string;
    }
  ) =>
    requestJson<{ id: string; title: string; updatedAt: string }>(`/api/playground/programs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deletePlaygroundProgram: (id: string) =>
    requestJson<{ deleted: boolean }>(`/api/playground/programs/${id}`, { method: 'DELETE' }),
  listPlaygroundRevisions: (programId?: string) =>
    requestJson<{ revisions: CodeRevisionItem[] }>(
      `/api/playground/revisions${programId ? `?programId=${encodeURIComponent(programId)}` : ''}`
    ),

  // -------- Roadmaps --------
  getRoadmaps: () => requestJson<{ roadmaps: RoadmapItem[] }>('/api/roadmaps'),
  updateRoadmapProgress: (
    roadmapId: string,
    payload: { lessonId: string; completed?: boolean; exerciseChoice?: number }
  ) =>
    requestJson<{
      roadmapId: string;
      completedLessonIds: string[];
      exerciseResults: Record<string, boolean>;
      exerciseCorrect: boolean | null;
      explanation: string | null;
      lastLessonId: string | null;
      progressPercent: number;
      newlyUnlocked: string[];
    }>(`/api/roadmaps/${roadmapId}/progress`, { method: 'POST', body: JSON.stringify(payload) }),

  // -------- Achievements, Battles, Offline, Feedback, Notifications --------
  getAchievements: () => requestJson<AchievementsPayload>('/api/achievements'),
  getBattleProblems: () => requestJson<{ problems: BattleProblem[] }>('/api/battles/problems'),
  listBattles: () =>
    requestJson<{
      battles: CodingBattleItem[];
      practiceHistory?: CodingBattleItem[];
      multiplayerHistory?: CodingBattleItem[];
      leaderboard: Array<{ participantName: string; totalScore: number; matches: number; bestScore: number }>;
    }>('/api/battles'),
  createBattle: (payload: {
    problemId: string;
    language: string;
    opponentType: 'ai_practice' | 'open_invite';
    participantName?: string;
    durationSec?: number;
  }) => requestJson<CodingBattleItem>('/api/battles', { method: 'POST', body: JSON.stringify(payload) }),
  joinBattle: (inviteCode: string, participantName?: string) =>
    requestJson<CodingBattleItem>(
      `/api/battles/join/${encodeURIComponent(inviteCode)}?participantName=${encodeURIComponent(participantName || 'Challenger')}`,
      { method: 'POST' }
    ),
  runBattleSample: (
    battleId: string,
    payload: { code: string; language: string; customInput?: string; useSampleTests?: boolean }
  ) =>
    requestJson<BattleRunResult>(`/api/battles/${battleId}/run`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleBattleReady: (battleId: string) =>
    requestJson<CodingBattleItem>(`/api/battles/${battleId}/ready`, { method: 'POST' }),
  leaveBattleRoom: (battleId: string) =>
    requestJson<CodingBattleItem>(`/api/battles/${battleId}/leave`, { method: 'POST' }),
  closeBattleRoom: (battleId: string) =>
    requestJson<CodingBattleItem>(`/api/battles/${battleId}/close`, { method: 'POST' }),
  submitBattle: (battleId: string, payload: { code: string; language: string; participantName?: string }) =>
    requestJson<{ submission: BattleSubmissionResult; battle: CodingBattleItem; newlyUnlocked: string[] }>(
      `/api/battles/${battleId}/submit`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  getOfflinePacks: () =>
    requestJson<{
      packs: OfflinePackItem[];
      offlineCapabilities: { supportedOffline: string[]; requiresBackend: string[] };
    }>('/api/offline/packs'),
  downloadOfflinePack: (packId: string, signal?: AbortSignal) =>
    requestJson<OfflinePackItem>(`/api/offline/packs/${encodeURIComponent(packId)}`, { signal }),
  syncOfflineEvents: (
    events: Array<{ packId: string; action: string; payload: Record<string, unknown>; clientUpdatedAt: string }>
  ) =>
    requestJson<{ syncedCount: number; deduplicatedCount: number; newlyUnlocked: string[] }>(
      '/api/offline/sync',
      { method: 'POST', body: JSON.stringify({ events }) }
    ),

  listFeedback: () => requestJson<{ feedback: FeedbackItem[] }>('/api/feedback'),
  submitFeedback: (payload: {
    category: 'app' | 'lesson' | 'mayura' | 'interview' | 'bug' | 'feature';
    targetId?: string;
    rating: number;
    title: string;
    comment: string;
  }) => requestJson<FeedbackItem>('/api/feedback', { method: 'POST', body: JSON.stringify(payload) }),

  listNotifications: () =>
    requestJson<{ unreadCount: number; notifications: NotificationItem[] }>('/api/notifications'),
  markNotificationRead: (id: string) =>
    requestJson<{ read: boolean }>(`/api/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () =>
    requestJson<{ readAll: boolean }>('/api/notifications/read-all', { method: 'POST' }),

  // -------- Adaptive Multi-Round Interview Simulator & Prep Mode --------
  getInterviewCatalog: () => requestJson<InterviewCatalog>('/api/interviews/catalog'),
  listInterviews: () =>
    requestJson<{
      interviews: InterviewListSummary[];
      reports: InterviewReportSummary[];
      weakAreas: Array<{ category: string; avgScore: number; attempts: number }>;
    }>('/api/interviews'),
  startInterview: (payload: {
    mode: 'simulation' | 'preparation';
    role: string;
    companyStyle: string;
    domain: string;
    experienceLevel: 'beginner' | 'fresher' | 'internship' | 'experienced';
    difficulty: 'adaptive' | 'easy' | 'medium' | 'hard';
    language: string;
    jobDescription?: string;
    skills?: string[];
    includeGroupDiscussion?: boolean;
    includePresentation?: boolean;
    strictMode?: boolean;
    topicFocus?: string;
  }) => requestJson<InterviewSessionDetail>('/api/interviews', { method: 'POST', body: JSON.stringify(payload) }),
  getStageFearDrills: () =>
    requestJson<{ drills: StageFearDrillItem[] }>('/api/interviews/presentations/drills'),
  startStageFearPractice: (payload: { role: string; drillLevel: number; customTopic?: string }) =>
    requestJson<InterviewSessionDetail>('/api/interviews/stage-fear-practice', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  uploadPresentationFile: async (interviewId: string, file: File) => {
    const form = new FormData();
    form.append('file', file, file.name);
    const headers: Record<string, string> = { 'X-Session-Id': getClientSessionId() };
    const authToken = getAuthToken();
    if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
    const res = await fetch(`${getApiBase()}/api/interviews/${interviewId}/presentation/upload`, {
      method: 'POST',
      headers,
      body: form,
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { detail?: string };
      throw new Error(errData.detail || `Presentation upload failed (HTTP ${res.status})`);
    }
    return res.json() as Promise<{ presentation: InterviewPresentationItem; interview: InterviewSessionDetail }>;
  },
  savePresentationSlides: (interviewId: string, payload: { presentationId?: string; slides: PresentationSlide[] }) =>
    requestJson<{ presentation: InterviewPresentationItem; interview: InterviewSessionDetail }>(
      `/api/interviews/${interviewId}/presentation/slides`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  deliverPresentation: (
    interviewId: string,
    payload: { presentationId?: string; explanationTranscript: string; durationSec: number }
  ) =>
    requestJson<{
      delivered: boolean;
      evaluation: Record<string, unknown>;
      presentation: InterviewPresentationItem;
      interview: InterviewSessionDetail;
    }>(`/api/interviews/${interviewId}/presentation/deliver`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logInterviewIntegrityEvent: (
    interviewId: string,
    payload: {
      eventType: 'tab_switch' | 'window_blur' | 'fullscreen_exit' | 'copy_attempt';
      detail?: string;
      roundId?: string;
      roomId?: string;
    }
  ) =>
    requestJson<AssessmentIntegrityEventItem>(`/api/interviews/${interviewId}/integrity-event`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // -------- Real Human Recruitment Rooms & Live Signaling --------
  getRtcConfig: () =>
    requestJson<{
      iceServers: Array<{ urls: string; username?: string; credential?: string }>;
      turnConfigured: boolean;
      requiredEnvForTurn: string[];
      note: string;
    }>('/api/recruitment/rtc-config'),
  getInterviewerProfile: () =>
    requestJson<{ profile: InterviewerProfile }>('/api/recruitment/profile'),
  updateInterviewerProfile: (payload: {
    accountRole: 'candidate' | 'interviewer' | 'hiring_manager' | 'employer';
    organizationName: string;
    headline: string;
    expertise: string[];
    availabilitySlots: string[];
    bio: string;
  }) =>
    requestJson<{ profile: InterviewerProfile }>('/api/recruitment/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  listHumanRooms: () =>
    requestJson<{ rooms: HumanRoomSummary[] }>('/api/recruitment/rooms'),
  createHumanRoom: (payload: {
    roomType: 'technical_1on1' | 'hr_1on1' | 'group_discussion' | 'presentation_panel';
    title: string;
    role: string;
    topic?: string;
    description?: string;
    scheduledFor?: string;
    durationSec?: number;
    maxParticipants?: number;
    strictMode?: boolean;
    isPublicOpenRoom?: boolean;
    allowedEmails?: string[];
    creatorRole?: 'candidate' | 'interviewer' | 'hr' | 'moderator' | 'panelist';
  }) =>
    requestJson<HumanInterviewRoomDetail>('/api/recruitment/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  joinHumanRoomByCode: (
    roomCode: string,
    participantRole: 'candidate' | 'interviewer' | 'hr' | 'moderator' | 'panelist' | 'gd_participant' = 'candidate'
  ) =>
    requestJson<HumanInterviewRoomDetail>(`/api/recruitment/rooms/join/${encodeURIComponent(roomCode)}`, {
      method: 'POST',
      body: JSON.stringify({ participantRole }),
    }),
  getHumanRoomDetail: (roomId: string) =>
    requestJson<HumanInterviewRoomDetail>(`/api/recruitment/rooms/${roomId}`),
  decideWaitingParticipant: (roomId: string, participantId: string, decision: 'admitted' | 'rejected') =>
    requestJson<HumanInterviewRoomDetail>(`/api/recruitment/rooms/${roomId}/admit/${participantId}`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }),
  updateHumanRoomState: (
    roomId: string,
    payload: { status?: 'scheduled' | 'waiting' | 'live' | 'ended'; currentSlideIndex?: number; activeSpeakerUserId?: string }
  ) =>
    requestJson<HumanInterviewRoomDetail>(`/api/recruitment/rooms/${roomId}/state`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  closeHumanRoom: (roomId: string) =>
    requestJson<{ success: boolean; roomId: string; status: 'ended'; message: string }>(
      `/api/recruitment/rooms/${roomId}/close`,
      { method: 'POST' }
    ),
  deleteHumanRoom: (roomId: string) =>
    requestJson<{ success: boolean; roomId: string; message: string }>(
      `/api/recruitment/rooms/${roomId}`,
      { method: 'DELETE' }
    ),
  updateHumanParticipantControls: (
    roomId: string,
    payload: { handRaised?: boolean; isMuted?: boolean; cameraOn?: boolean }
  ) =>
    requestJson<HumanInterviewRoomDetail>(`/api/recruitment/rooms/${roomId}/hand`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  postHumanRoomMessage: (
    roomId: string,
    payload: { messageType?: 'chat' | 'transcript' | 'moderation'; content: string }
  ) =>
    requestJson<{ message: HumanRoomMessage }>(`/api/recruitment/rooms/${roomId}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitHumanEvaluation: (
    roomId: string,
    payload: {
      candidateUserId: string;
      interviewId?: string;
      stageType: string;
      rubricScores: Record<string, number>;
      overallScore: number;
      recommendation: 'strong_hire' | 'hire' | 'hold' | 'no_hire' | 'pass' | 'needs_improvement';
      strengths: string;
      improvements: string;
      detailedFeedback: string;
    }
  ) =>
    requestJson<{ evaluation: HumanEvaluationItem }>(`/api/recruitment/rooms/${roomId}/evaluations`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  reportHumanRoomIntegrity: (
    roomId: string,
    payload: { eventType: 'tab_switch' | 'window_blur' | 'fullscreen_exit' | 'copy_attempt'; detail?: string }
  ) =>
    requestJson<{ id: string; warningCount: number; actionTaken: string }>(
      `/api/recruitment/rooms/${roomId}/integrity`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  getInterviewDetail: (id: string) => requestJson<InterviewSessionDetail>(`/api/interviews/${id}`),
  submitInterviewAnswer: (
    id: string,
    payload: {
      turnId?: string;
      answer: string;
      codeSubmission?: string;
      codeLanguage?: string;
      voiceTranscriptConsent?: boolean;
      mcqSelectedIndex?: number;
      timestampOffsetSec?: number;
    }
  ) =>
    requestJson<{
      evaluation: InterviewTurnEvaluation;
      codeEvaluation: PlaygroundRunResult | null;
      newlyUnlocked: string[];
      interview: InterviewSessionDetail;
    }>(`/api/interviews/${id}/answer`, { method: 'POST', body: JSON.stringify(payload) }),
  clarifyInterviewQuestion: (
    id: string,
    payload: { turnId?: string; intent: 'clarify' | 'repeat'; utterance?: string }
  ) =>
    requestJson<{ reply: string; aiProvider: string; turnId: string }>(`/api/interviews/${id}/clarify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  retakeInterviewRound: (id: string) =>
    requestJson<InterviewSessionDetail>(`/api/interviews/${id}/retake-round`, { method: 'POST' }),
  finishInterview: (id: string) =>
    requestJson<{ report: InterviewReportDetail; newlyUnlocked: string[]; interview: InterviewSessionDetail }>(
      `/api/interviews/${id}/finish`,
      { method: 'POST' }
    ),

  // -------- Temporary Consented Video/Audio Interview Recordings (30-min Expiry) --------
  listRecordings: (interviewId?: string) => {
    const qs = interviewId ? `?interviewId=${encodeURIComponent(interviewId)}` : '';
    return requestJson<{ retentionMinutes: number; recordings: InterviewRecordingItem[] }>(
      `/api/interviews/recordings${qs}`
    );
  },
  createRecordingSession: (payload: {
    interviewId?: string | null;
    mode: 'simulator' | 'preparation' | 'real_world';
    title: string;
    role: string;
    mimeType?: string;
    cameraConsented: boolean;
    micConsented: boolean;
    recordingConsented: boolean;
    aiTrainingOptedIn?: boolean;
    thirdPartyConsentConfirmed?: boolean;
    consentStatement?: string;
  }) =>
    requestJson<{ recording: InterviewRecordingItem }>('/api/interviews/recordings/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRecordingDetail: (recId: string) =>
    requestJson<{ recording: InterviewRecordingItem }>(`/api/interviews/recordings/${recId}`),
  uploadRecordingChunk: async (
    recId: string,
    chunkIndex: number,
    blob: Blob,
    durationSec: number,
    timelineMarkers?: RecordingTimelineMarker[]
  ) => {
    const form = new FormData();
    form.append('chunkIndex', String(chunkIndex));
    form.append('durationSec', String(durationSec));
    if (timelineMarkers) {
      form.append('timelineMarkersJson', JSON.stringify(timelineMarkers));
    }
    form.append('file', blob, `chunk_${chunkIndex}.webm`);
    const headers: Record<string, string> = { 'X-Session-Id': getClientSessionId() };
    const authToken = getAuthToken();
    if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
    const res = await fetch(`${getApiBase()}/api/interviews/recordings/${recId}/chunks`, {
      method: 'POST',
      headers,
      body: form,
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { detail?: string };
      throw new Error(errData.detail || `Chunk upload failed (HTTP ${res.status})`);
    }
    return res.json() as Promise<{ accepted: boolean; chunkIndex: number; chunkCount: number; totalBytes: number }>;
  },
  updateRecordingMarkers: (recId: string, durationSec: number, timelineMarkers: RecordingTimelineMarker[]) =>
    requestJson<{ recording: InterviewRecordingItem }>(`/api/interviews/recordings/${recId}/markers`, {
      method: 'POST',
      body: JSON.stringify({ durationSec, timelineMarkers }),
    }),
  finalizeRecording: (
    recId: string,
    payload: { durationSec: number; timelineMarkers: RecordingTimelineMarker[]; mimeType?: string }
  ) =>
    requestJson<{ recording: InterviewRecordingItem }>(`/api/interviews/recordings/${recId}/finalize`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  withdrawRecordingConsent: (recId: string, reason = 'Candidate withdrew recording consent') =>
    requestJson<{ recording: InterviewRecordingItem }>(
      `/api/interviews/recordings/${recId}/withdraw?reason=${encodeURIComponent(reason)}`,
      { method: 'POST' }
    ),
  issueRecordingAccessToken: async (recId: string, purpose: 'stream' | 'download') => {
    const res = await requestJson<{
      token: string;
      purpose: 'stream' | 'download';
      tokenExpiresAt: string;
      mediaPath: string;
      recording: InterviewRecordingItem;
    }>(`/api/interviews/recordings/${recId}/access-token`, {
      method: 'POST',
      body: JSON.stringify({ purpose }),
    });
    return {
      ...res,
      fullMediaUrl: `${getApiBase()}${res.mediaPath}`,
    };
  },
  deleteRecording: (recId: string) =>
    requestJson<{ deleted: boolean; recording: InterviewRecordingItem }>(`/api/interviews/recordings/${recId}`, {
      method: 'DELETE',
    }),

  // -------- AI Providers, RAG Knowledge Base, ML Analytics & Build Studio --------
  getAiProviders: () =>
    requestJson<{
      activeDefault: string;
      providers: Array<{ id: string; label: string; configured: boolean; model?: string; endpointConfigured?: boolean }>;
    }>('/api/ai/providers'),
  listRagDocuments: () =>
    requestJson<{ documents: RagDocumentItem[] }>('/api/rag/documents'),
  ingestRagDocument: (payload: { title: string; content: string; sourceType?: string }) =>
    requestJson<{ document: RagDocumentItem }>('/api/rag/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteRagDocument: (docId: string) =>
    requestJson<{ deleted: boolean; documentId: string }>(`/api/rag/documents/${docId}`, {
      method: 'DELETE',
    }),
  queryRag: (payload: { query: string; topK?: number; documentId?: string | null }) =>
    requestJson<RagQueryResponse>('/api/rag/query', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getLearnerAnalytics: () =>
    requestJson<LearnerAnalyticsResponse>('/api/analytics/learner'),
  simulateMlAlgorithm: (payload: { algorithm: string; learningRate?: number; iterations?: number; kClusters?: number }) =>
    requestJson<MlSimulationResponse>('/api/analytics/ml-lab/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listBuildProjects: (category?: string) => {
    const qs = category ? `?category=${encodeURIComponent(category)}` : '';
    return requestJson<{ projects: BuildProjectItem[] }>(`/api/build/projects${qs}`);
  },
  saveBuildProject: (payload: {
    title: string;
    category: string;
    language?: string;
    summary?: string;
    payload?: Record<string, unknown>;
    status?: string;
  }) =>
    requestJson<{ project: BuildProjectItem }>('/api/build/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteBuildProject: (projectId: string) =>
    requestJson<{ deleted: boolean; projectId: string }>(`/api/build/projects/${projectId}`, {
      method: 'DELETE',
    }),
  runSqliteSandbox: (payload: { setupSql?: string; querySql: string }) =>
    requestJson<SqliteSandboxResponse>('/api/build/sqlite-sandbox', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export interface MayuraCustomizationConfig {
  accessory: string;
  effect: string;
  background: string;
  unlocked: string[];
}

export interface UserProfileData {
  bio: string;
  education: string;
  skills: string[];
  experienceLevel: string;
  experienceSummary: string;
  careerInterests: string[];
  preferredLanguages: string[];
  themeId: string;
  mayuraConfig: MayuraCustomizationConfig;
  notificationPrefs: Record<string, boolean>;
  privacySettings: Record<string, boolean>;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  emailVerified: boolean;
  githubUsername: string | null;
  createdAt: string | null;
  profile: UserProfileData;
}

export interface AchievementsPayload {
  badges: Array<{ id: string; title: string; description: string; category: string; mayuraUnlock: string | null; unlocked: boolean }>;
  unlockedIds: string[];
  unlockedMayuraItems: string[];
  mayuraCatalog: Array<{ id: string; slot: string; label: string; requirement: string }>;
}

export interface DashboardSummary {
  authenticated: boolean;
  user: AuthenticatedUser | null;
  progress: {
    xp: number;
    streakDays: number;
    completedLessons: string[];
    completedConcepts: string[];
    quizzesPassed: number;
    tracesRun: number;
    questionsAnalyzed: number;
    lastPosition: Record<string, unknown>;
  };
  roadmaps: Array<{ roadmapId: string; completedLessons: string[]; lastLessonId: string | null; progressPercent: number; updatedAt: string | null }>;
  savedPrograms: Array<{ id: string; title: string; language: string; updatedAt: string | null }>;
  counts: { notes: number; bookmarks: number; chats: number; interviews: number; reports: number; unreadNotifications: number; offlineSyncEvents: number };
  achievements: AchievementsPayload;
  recentReports: InterviewReportSummary[];
}

export interface PlaygroundRunResult {
  success: boolean;
  stdout: unknown[];
  error: { errorType?: string; message?: string; line?: number; friendlyExplanation?: string; suggestedFix?: string } | null;
  executionTimeMs: number;
  trace: ExecutionTraceResponse;
  testResults: Array<{ label: string; passed: boolean; actual: string; expected: string }>;
  passedCount: number;
  totalCount: number;
  revisionId?: string;
  newlyUnlocked?: string[];
}

export interface SavedProgramItem {
  id: string;
  title: string;
  language: string;
  code: string;
  customInput: string;
  testCases: Array<{ label: string; call: string; expected: string }>;
  lastOutput: string;
  lastError: string;
  isProject: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CodeRevisionItem {
  id: string;
  programId: string | null;
  title: string;
  language: string;
  code: string;
  customInput: string;
  outputText: string;
  errorText: string;
  testResults: Array<{ label: string; passed: boolean; actual: string; expected: string }>;
  passedCount: number;
  totalCount: number;
  executionTimeMs: number;
  createdAt: string | null;
}

export interface RoadmapLessonItem {
  id: string;
  title: string;
  summary: string;
  explanation: string;
  language: string;
  code: string;
  keyTakeaways: string[];
  exercise: { question: string; options: string[]; correctIndex: number; explanation: string };
  codingTask: string;
}

export interface RoadmapItem {
  id: string;
  title: string;
  category: string;
  level: string;
  description: string;
  estimatedHours: number;
  lessonCount: number;
  lessons: RoadmapLessonItem[];
  completedLessonIds: string[];
  exerciseResults: Record<string, boolean>;
  lastLessonId: string | null;
  progressPercent: number;
}

export interface BattleProblem {
  id: string;
  title: string;
  topic?: string;
  difficulty: string;
  description: string;
  examples?: Array<{ input: string; output: string; note?: string }>;
  constraints?: string[];
  rules?: string[];
  starterCode: Record<string, string>;
  testCases: Array<{ label: string; call: string; expected: string }>;
}

export interface CodingBattleItem {
  id: string;
  inviteCode: string;
  opponentType: 'ai_practice' | 'open_invite';
  modeCategory?: 'practice' | 'multiplayer';
  opponentLabel: string;
  title: string;
  topic?: string;
  problem: BattleProblem;
  difficulty: string;
  language: string;
  status: string;
  durationSec: number;
  isUntimed?: boolean;
  canClose?: boolean;
  participants: Array<{ name: string; isAi: boolean; ready?: boolean }>;
  submissions: Array<{
    id: string;
    participantName: string;
    isAi: boolean;
    language: string;
    passedCount: number;
    totalCount: number;
    score: number;
    executionTimeMs: number;
    testResults: Array<{ label: string; passed: boolean; actual: string; expected: string }>;
    createdAt: string | null;
  }>;
  startedAt: string | null;
  endedAt: string | null;
}

export interface BattleRunResult {
  success: boolean;
  stdout: string[];
  error: { message?: string; line?: number } | null;
  executionTimeMs: number;
  testResults: Array<{ label: string; passed: boolean; actual: string; expected: string }>;
  passedCount: number;
  totalCount: number;
}

export interface BattleSubmissionResult {
  id: string;
  passedCount: number;
  totalCount: number;
  score: number;
  scoreBreakdown?: {
    accuracyPoints: number;
    speedBonus: number;
    elapsedSec: number;
    timedOut: boolean;
    isUntimed: boolean;
  };
  testResults: Array<{ label: string; passed: boolean; actual: string; expected: string }>;
  error: unknown;
}

export interface OfflinePackItem {
  id: string;
  kind: 'roadmap' | 'glossary' | 'challenges';
  version?: string;
  category?: string;
  difficulty?: string;
  language?: string;
  title: string;
  description: string;
  lessonCount: number;
  itemTitles?: string[];
  estimatedMinutes?: number;
  sha256?: string;
  downloadUrl?: string;
  data: unknown;
  sizeBytes: number;
}

export interface FeedbackItem {
  id: string;
  category: 'app' | 'lesson' | 'mayura' | 'interview' | 'bug' | 'feature';
  targetId: string | null;
  rating: number;
  title: string;
  comment: string;
  status: string;
  responseText: string;
  createdAt: string | null;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  linkView: string | null;
  isRead: boolean;
  metadata: Record<string, unknown>;
  createdAt: string | null;
}

export interface InterviewPersona {
  id: 'mayura' | 'lion' | 'owl' | 'fox' | 'elephant';
  name: string;
  title: string;
  style: string;
}

export interface InterviewCatalog {
  roles: string[];
  companyStyles: Array<{ id: string; note: string }>;
  experienceLevels: Array<'beginner' | 'fresher' | 'internship' | 'experienced'>;
  difficulties: Array<'adaptive' | 'easy' | 'medium' | 'hard'>;
  personas: InterviewPersona[];
  prepTopics: string[];
}

export interface InterviewListSummary {
  id: string;
  mode: 'simulation' | 'preparation';
  role: string;
  companyStyle: string;
  experienceLevel: string;
  status: string;
  overallScore: number;
  latestRecording?: InterviewRecordingItem | null;
  createdAt: string | null;
}

export interface RecordingTimelineMarker {
  turnIndex?: number;
  roundIndex?: number;
  roundTitle?: string;
  speakerName?: string;
  category?: string;
  questionText?: string;
  offsetSec: number;
  kind: 'round_start' | 'question' | 'answer' | 'mcq' | 'coding' | 'clarify' | 'gd' | 'note';
}

export interface RecordingAuditEntry {
  id: string;
  eventType: string;
  detail: string;
  createdAt: string | null;
}

export interface InterviewRecordingItem {
  id: string;
  interviewId: string | null;
  mode: 'simulator' | 'preparation' | 'real_world';
  title: string;
  role: string;
  status: 'consent_pending' | 'recording' | 'uploading' | 'finalized' | 'failed' | 'expired_pending_delete' | 'deleted' | 'deletion_failed';
  mimeType: string;
  chunkCount: number;
  totalBytes: number;
  durationSec: number;
  cameraConsented: boolean;
  micConsented: boolean;
  recordingConsented: boolean;
  aiTrainingOptedIn: boolean;
  thirdPartyConsentConfirmed: boolean;
  consentedAt: string | null;
  withdrawnAt: string | null;
  startedAt: string | null;
  finalizedAt: string | null;
  expiresAt: string | null;
  remainingSeconds: number;
  isExpired: boolean;
  availableForReplay: boolean;
  deletedAt: string | null;
  deletionStatus: 'active' | 'deleted' | 'pending' | 'failed';
  deletionError: string;
  downloadCount: number;
  timelineMarkers: RecordingTimelineMarker[];
  errorMessage: string;
  retentionPolicyMinutes: number;
  audits: RecordingAuditEntry[];
}

export interface InterviewReportSummary {
  id: string;
  interviewId: string;
  role: string;
  overallScore: number;
  passed: boolean;
  createdAt: string | null;
}

export interface InterviewTurnEvaluation {
  overallScore: number;
  criteria: { technicalAccuracy: number; reasoning: number; clarity: number; practicalUnderstanding: number };
  strengths: string[];
  gaps: string[];
  adaptiveMove?: string;
  summary: string;
  aiProvider: string;
}

export interface InterviewTurnItem {
  id: string;
  roundId: string;
  turnIndex: number;
  speaker: 'interviewer' | 'gd_participant';
  speakerName: string;
  category: string;
  questionKind: 'open' | 'mcq' | 'coding' | 'gd' | 'presentation';
  mcqOptions: string[];
  mcqCorrectIndex: number | null;
  mcqSelectedIndex: number | null;
  questionText: string;
  whyAsked: string;
  competencies: string[];
  candidateAnswer: string;
  codeSubmission: string;
  codeLanguage: string;
  executionResult: Partial<PlaygroundRunResult>;
  voiceTranscriptConsent: boolean;
  timestampOffsetSec: number;
  interruptedByCandidate: boolean;
  evaluation: Partial<InterviewTurnEvaluation>;
  score: number;
  createdAt: string | null;
}

export interface InterviewReportDetail {
  interviewId: string;
  mode: string;
  role: string;
  companyStyle: string;
  domain: string;
  experienceLevel: string;
  difficulty: string;
  overallScore: number;
  passed: boolean;
  disclaimer: string;
  rounds: Array<{ id: string; roundIndex: number; title: string; roundType: string; interviewer: InterviewPersona; status: string; score: number; feedback: string }>;
  transcript: Array<{ id: string; roundId: string; turnIndex: number; speaker: string; speakerName: string; category: string; questionKind?: string; mcqOptions?: string[]; mcqCorrectIndex?: number | null; mcqSelectedIndex?: number | null; questionText: string; whyAsked: string; candidateAnswer: string; codeSubmission: string; codeLanguage?: string; executionResult?: Record<string, unknown>; timestampOffsetSec?: number; score: number; evaluation: Partial<InterviewTurnEvaluation>; createdAt?: string | null }>;
  strengths: string[];
  weaknesses: string[];
  technicalGaps: string[];
  communicationFeedback: string[];
  recommendedRoadmaps: string[];
  generatedAt: string;
}

export interface InterviewSessionDetail {
  id: string;
  mode: 'simulation' | 'preparation';
  role: string;
  companyStyle: string;
  companyStyleNotice: string;
  domain: string;
  experienceLevel: string;
  difficulty: string;
  language: string;
  jobDescription: string;
  skills: string[];
  status: string;
  strictMode?: boolean;
  stageFearPractice?: boolean;
  selectionStatus?: string;
  currentRoundIndex: number;
  overallScore: number;
  codingProblem: BattleProblem | null;
  activePresentation?: InterviewPresentationItem | null;
  presentations?: InterviewPresentationItem[];
  integrityEvents?: AssessmentIntegrityEventItem[];
  latestRecording?: InterviewRecordingItem | null;
  rounds: Array<{
    id: string;
    roundIndex: number;
    roundType: string;
    interviewer: InterviewPersona;
    title: string;
    status: string;
    score: number;
    passingThreshold?: number;
    isMandatory?: boolean;
    attemptCount?: number;
    maxAttempts?: number;
    durationLimitSec?: number;
    feedback: string;
  }>;
  turns: InterviewTurnItem[];
  report: InterviewReportDetail | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PresentationSlide {
  index: number;
  title: string;
  bullets: string[];
  speakerNotes?: string;
  rawText?: string;
}

export interface InterviewPresentationItem {
  id: string;
  interviewId: string | null;
  roundId: string | null;
  role: string;
  title: string;
  topic: string;
  problemStatement: string;
  expectedContent: string[];
  evaluationCriteria: string[];
  fileName: string;
  fileMime: string;
  slides: PresentationSlide[];
  slideCount: number;
  explanationTranscript: string;
  deliveryDurationSec: number;
  stageFearPractice: boolean;
  status: 'assigned' | 'slides_ready' | 'delivered' | 'evaluated';
  score: number;
  evaluation: {
    passed?: boolean;
    overallScore?: number;
    criteria?: Record<string, number>;
    strengths?: string[];
    gaps?: string[];
    summary?: string;
  };
  createdAt: string | null;
  updatedAt: string | null;
}

export interface StageFearDrillItem {
  level: number;
  id: string;
  title: string;
  durationSec: number;
  prompt: string;
  expectedContent: string[];
}

export interface AssessmentIntegrityEventItem {
  id: string;
  eventType: string;
  detail: string;
  warningCount: number;
  actionTaken: string;
  createdAt: string | null;
}

export interface InterviewerProfile {
  userId: string;
  fullName: string;
  accountRole: 'candidate' | 'interviewer' | 'hiring_manager' | 'employer';
  organizationName: string;
  headline: string;
  expertise: string[];
  availabilitySlots: string[];
  verifiedEmployer: boolean;
  bio: string;
}

export interface HumanRoomSummary {
  id: string;
  roomCode: string;
  roomType: 'technical_1on1' | 'hr_1on1' | 'group_discussion' | 'presentation_panel';
  title: string;
  role: string;
  topic: string;
  status: 'scheduled' | 'waiting' | 'live' | 'ended';
  strictMode: boolean;
  isPublicOpenRoom: boolean;
  isCreator: boolean;
  scheduledFor: string | null;
  participantCount: number;
  createdAt: string | null;
}

export interface HumanRoomParticipant {
  id: string;
  userId: string;
  displayName: string;
  participantRole: string;
  admissionStatus: 'invited' | 'waiting' | 'admitted' | 'rejected' | 'left';
  handRaised: boolean;
  isMuted: boolean;
  cameraOn: boolean;
  online: boolean;
  joinedAt: string | null;
}

export interface HumanRoomMessage {
  id: string;
  userId: string;
  senderName: string;
  senderRole: string;
  messageType: 'chat' | 'transcript' | 'moderation';
  content: string;
  createdAt: string | null;
}

export interface HumanEvaluationItem {
  id: string;
  roomId: string;
  evaluatorUserId: string;
  candidateUserId: string;
  stageType: string;
  rubricScores: Record<string, number>;
  overallScore: number;
  recommendation: string;
  strengths: string;
  improvements: string;
  detailedFeedback: string;
  createdAt: string | null;
}

export interface HumanInterviewRoomDetail {
  id: string;
  roomCode: string;
  creatorUserId: string;
  roomType: 'technical_1on1' | 'hr_1on1' | 'group_discussion' | 'presentation_panel';
  title: string;
  role: string;
  topic: string;
  description: string;
  scheduledFor: string | null;
  durationSec: number;
  status: 'scheduled' | 'waiting' | 'live' | 'ended';
  isPublicOpenRoom: boolean;
  maxParticipants: number;
  strictMode: boolean;
  allowedEmails: string[];
  activeSpeakerUserId: string | null;
  currentSlideIndex: number;
  isModerator: boolean;
  myAdmissionStatus: 'invited' | 'waiting' | 'admitted' | 'rejected' | 'left' | null;
  myParticipantRole: string | null;
  participants: HumanRoomParticipant[];
  messages: HumanRoomMessage[];
  evaluations: HumanEvaluationItem[];
  integrityEvents: Array<{
    id: string;
    userId: string;
    eventType: string;
    detail: string;
    warningCount: number;
    actionTaken: string;
    createdAt: string | null;
  }>;
  humanPresenceNotice: string;
  createdAt: string | null;
}

export function getExplanationForLevel(
  expl: { beginner: string; intermediate: string; advanced: string } | undefined,
  level: LearningLevel
): string {
  if (!expl) return '';
  return expl[level] || expl.beginner;
}

export interface RagDocumentItem {
  id: string;
  title: string;
  sourceType: string;
  charCount: number;
  chunkCount: number;
  embeddingBackend: string;
  createdAt: string | null;
}

export interface RagCitationItem {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  content: string;
  score: number;
  denseScore: number;
  lexicalScore: number;
}

export interface RagQueryResponse {
  answer: string;
  mode: string;
  citations: RagCitationItem[];
  metrics: {
    retrievedCount: number;
    candidatePoolCount?: number;
    avgScore: number;
    latencyMs: number;
    highConfidenceCitations?: number;
  };
}

export interface LearnerAnalyticsResponse {
  masteryScores: Array<{
    topic: string;
    masteryScore: number;
    attempts: number;
    mistakes: number;
    cluster: 'proficient' | 'developing' | 'needs_focus';
  }>;
  weaknessClusters: Array<{
    topic: string;
    masteryScore: number;
    attempts: number;
    mistakes: number;
    cluster: 'proficient' | 'developing' | 'needs_focus';
  }>;
  recommendations: Array<{
    topic: string;
    priority: string;
    action: string;
    targetView: string;
  }>;
  activitySummary: {
    xp: number;
    streakDays: number;
    savedPrograms: number;
    challengesLogged: number;
    interviewsEvaluated: number;
    roadmapsStarted: number;
  };
  updatedAt: string;
}

export interface MlSimulationResponse {
  algorithm: string;
  title: string;
  points: number[][];
  steps: Array<Record<string, unknown>>;
}

export interface BuildProjectItem {
  id: string;
  title: string;
  category: string;
  language: string;
  summary: string;
  payload: Record<string, unknown>;
  status: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface SqliteSandboxResponse {
  success: boolean;
  error?: string;
  columns: string[];
  rows: Array<Record<string, unknown>>;
  rowCount: number;
  tables: Array<{ name: string; ddl: string }>;
  isolation: string;
}
