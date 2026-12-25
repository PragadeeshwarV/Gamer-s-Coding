import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  Edit3,
  Eraser,
  MessageSquarePlus,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Settings2,
  Sparkles,
  Square,
  StopCircle,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { ExecutionEvent, LearningLevel, ProgrammingLanguage } from '@shared/types';
import { voiceEngine, type VoicePlaybackState } from '@engine/index';
import {
  apiClient,
  type ConversationSummary,
  type ExecutionSummaryContext,
  type StoredChatMessage,
  type TutorStatusResponse,
} from '../services/api';
import { ChatMessageContent } from './ChatMessageContent';
import { MayuraEmblem, SectionLogo } from './BrandSystem';
import { MayuraMascot } from './MayuraMascot';
import { TutorDiagramScene3D } from './scene3d/AnimeStudioScenes';
import { FeatureOpeningScene } from './scene3d/FeatureOpeningScene';

interface Props {
  level: LearningLevel;
  reducedMotion: boolean;
  code: string;
  language: ProgrammingLanguage;
  currentStep: ExecutionEvent | null;
  executionSummary?: ExecutionSummaryContext | null;
  problemTitle?: string;
  lessonTitle?: string;
  recentMistakes?: string[];
  activeConversationId: string | null;
  onSelectConversation: (id: string | null) => void;
}

const STARTER_PROMPTS = [
  'Hello AI Mentor — what should I practice next?',
  'What is a variable?',
  'Why do we use loops?',
  'Explain this code line by line',
  'What is the difference between a list and a tuple?',
];

export const MayuraChatWorkspace: React.FC<Props> = ({
  level,
  reducedMotion,
  code,
  language,
  currentStep,
  executionSummary = null,
  problemTitle,
  lessonTitle,
  recentMistakes = [],
  activeConversationId,
  onSelectConversation,
}) => {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [messages, setMessages] = useState<StoredChatMessage[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [openingDone, setOpeningDone] = useState<boolean>(() => Boolean(reducedMotion));

  // Streaming & retry state
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [pendingUserText, setPendingUserText] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<{ text: string; retryLast: boolean } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [confirmClearChat, setConfirmClearChat] = useState(false);

  // Rename & delete confirmation states
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [chatSearch, setChatSearch] = useState('');

  // AI provider & voice controls (no API keys stored or exposed in browser)
  const [showSettings, setShowSettings] = useState(false);
  const [tutorStatus, setTutorStatus] = useState<TutorStatusResponse | null>(null);
  const [provider, setProvider] = useState<'gemini' | 'offline'>('gemini');
  const [attachCodeContext, setAttachCodeContext] = useState(true);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [voiceRate, setVoiceRate] = useState(1.0);
  const [voiceState, setVoiceState] = useState<VoicePlaybackState>(() => voiceEngine.getState());
  const [listening, setListening] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = async (q = chatSearch) => {
    setLoadingList(true);
    try {
      const res = await apiClient.listConversations(q);
      setConversations(res.conversations);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load chat history.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void loadConversations();
    void apiClient
      .getTutorStatus()
      .then((status) => {
        setTutorStatus(status);
        if (status.defaultProvider === 'offline') setProvider('offline');
      })
      .catch(() => {});
    const unsub = voiceEngine.subscribe(setVoiceState);
    return () => {
      unsub();
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'end' });
  }, [messages, streamingText, sending, reducedMotion]);

  // Load messages strictly for the selected conversation (never bleed old messages)
  useEffect(() => {
    setConfirmClearChat(false);
    setLastFailedPrompt(null);
    setErrorMsg(null);
    setStreamingText('');
    setPendingUserText(null);

    if (!activeConversationId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setMessages([]);
    setLoadingMsgs(true);
    void apiClient
      .getConversation(activeConversationId)
      .then((detail) => {
        if (!cancelled) setMessages(detail.messages);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not load conversation.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMsgs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeConversationId]);

  const handleStopGenerating = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setSending(false);
    setStreamingText('');
    setPendingUserText(null);
  };

  const handleNewChat = async () => {
    handleStopGenerating();
    setErrorMsg(null);
    setLastFailedPrompt(null);
    setMessages([]);
    voiceEngine.stop();
    try {
      const created = await apiClient.createConversation({
        title: 'New Chat',
        contextType: lessonTitle ? 'lesson' : problemTitle ? 'question' : code ? 'code' : 'general',
        context: { language, lessonTitle, problemTitle },
      });
      onSelectConversation(created.id);
      await loadConversations();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create new chat.');
    }
  };

  const runSendOrRetry = async (rawText: string, retryLast = false) => {
    const trimmed = rawText.trim();
    if ((!trimmed && !retryLast) || sending) return;

    setErrorMsg(null);
    setLastFailedPrompt(null);
    if (!retryLast) setInput('');
    setSending(true);
    setStreamingText('');
    setPendingUserText(retryLast ? null : trimmed);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let targetId = activeConversationId;
      if (!targetId) {
        const created = await apiClient.createConversation({
          title: 'New Chat',
          contextType: lessonTitle ? 'lesson' : problemTitle ? 'question' : code ? 'code' : 'general',
          context: { language, lessonTitle, problemTitle },
        });
        targetId = created.id;
        onSelectConversation(created.id);
      }

      if (retryLast) {
        // Optimistically trim last assistant message while regenerating
        setMessages((prev) =>
          prev.length > 0 && prev[prev.length - 1].role === 'assistant' ? prev.slice(0, -1) : prev
        );
      }

      let failedInStream = false;
      await apiClient.streamConversationMessage(
        targetId,
        {
          content: trimmed,
          level,
          code: attachCodeContext ? code : '',
          language,
          currentStep: attachCodeContext ? currentStep : null,
          executionSummary: attachCodeContext ? executionSummary : null,
          problemTitle,
          lessonTitle,
          recentMistakes,
          provider,
          retryLast,
          attachCodeContext,
        },
        {
          signal: controller.signal,
          onDelta: (delta) => {
            setStreamingText((prev) => prev + delta);
          },
          onDone: (res) => {
            setStreamingText('');
            setPendingUserText(null);
            setMessages((prev) => {
              if (retryLast) {
                const filtered = prev.filter((m) => m.id !== res.userMessage.id);
                return [...filtered, res.userMessage, res.assistantMessage];
              }
              return [...prev, res.userMessage, res.assistantMessage];
            });
            void loadConversations();
            if (autoSpeak) {
              voiceEngine.speak(res.assistantMessage.content, { rate: voiceRate });
            }
          },
          onError: (err) => {
            failedInStream = true;
            setStreamingText('');
            setPendingUserText(null);
            setErrorMsg(err.message);
            if (err.retryable !== false) {
              setLastFailedPrompt({ text: trimmed, retryLast });
            }
          },
        }
      );

      if (failedInStream) return;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        return;
      }
      setStreamingText('');
      setPendingUserText(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI Mentor backend.');
      setLastFailedPrompt({ text: trimmed, retryLast });
    } finally {
      abortRef.current = null;
      setSending(false);
    }
  };

  const handleClearChat = async () => {
    if (!activeConversationId) {
      setMessages([]);
      setConfirmClearChat(false);
      return;
    }
    handleStopGenerating();
    try {
      await apiClient.clearConversationMessages(activeConversationId);
      setMessages([]);
      setErrorMsg(null);
      setLastFailedPrompt(null);
      setConfirmClearChat(false);
      await loadConversations();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not clear conversation.');
    }
  };

  const handleCopyMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(msgId);
      setTimeout(() => setCopiedId((prev) => (prev === msgId ? null : prev)), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  const handleSaveRename = async (id: string) => {
    if (!renameText.trim()) return;
    try {
      await apiClient.renameConversation(id, renameText.trim());
      setRenamingId(null);
      await loadConversations();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Rename failed.');
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await apiClient.deleteConversation(id);
      setConfirmDeleteId(null);
      if (activeConversationId === id) {
        onSelectConversation(null);
        setMessages([]);
      }
      await loadConversations();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const toggleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec: any = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    setListening(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (ev: any) => {
      const t = ev.results?.[0]?.[0]?.transcript || '';
      setListening(false);
      if (t) setInput(t);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const activeConv = conversations.find((c) => c.id === activeConversationId);
  const hasCodeContext = Boolean(code.trim() || currentStep || executionSummary);
  const lastAssistantIdx = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return i;
    }
    return -1;
  })();

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left Sidebar: New Chat + Persistent Conversation History */}
      <aside className="flex flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-xs lg:col-span-4 xl:col-span-3 max-h-[270px] lg:max-h-none lg:h-[calc(100dvh-8rem)] min-w-0">
        <button
          type="button"
          onClick={() => void handleNewChat()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#DC415F] px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-[#B82E49]"
        >
          <SectionLogo section="chat" variant="glyph" size={16} />
          New Chat
        </button>

        <div className="mt-3 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
          <span>Saved Conversations ({conversations.length})</span>
          <button
            type="button"
            onClick={() => void loadConversations()}
            title="Refresh history"
            className="rounded p-1 hover:bg-[var(--bg-muted)]"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
        </div>

        <input
          value={chatSearch}
          onChange={(e) => {
            const val = e.target.value;
            setChatSearch(val);
            void loadConversations(val);
          }}
          placeholder="Search chat history..."
          aria-label="Search chat history"
          className="mt-2 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)] focus:border-[#DC415F] focus:outline-none"
        />

        <div className="mt-2 flex-1 space-y-1.5 overflow-y-auto pr-1">
          {loadingList && (
            <p className="p-2 text-xs text-[var(--ink-secondary)]">Loading saved chats...</p>
          )}
          {!loadingList && conversations.length === 0 && (
            <p className="rounded-xl border border-dashed border-[var(--border-hairline)] p-3 text-xs text-[var(--ink-secondary)]">
              No saved chats yet. Ask a coding, debugging, or architecture question to begin.
            </p>
          )}
          {conversations.map((conv) => {
            const isActive = conv.id === activeConversationId;
            return (
              <div
                key={conv.id}
                className={`group rounded-xl border p-2.5 transition-colors ${
                  isActive
                    ? 'border-[#DC415F] bg-[#DC415F]/8'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] hover:bg-[var(--bg-surface)]'
                }`}
              >
                {renamingId === conv.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && void handleSaveRename(conv.id)}
                      className="flex-1 rounded border border-[#DC415F] bg-white px-2 py-1 text-xs text-[#1C1917]"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveRename(conv.id)}
                      aria-label="Save rename"
                      className="rounded bg-[#059669] p-1 text-white"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingId(null)}
                      aria-label="Cancel rename"
                      className="rounded p-1 text-[var(--ink-secondary)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : confirmDeleteId === conv.id ? (
                  <div className="space-y-1.5 text-xs">
                    <div className="font-semibold text-[#DC2626]">Delete this chat permanently?</div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDeleteConversation(conv.id)}
                        className="rounded-lg bg-[#DC2626] px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1 text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectConversation(conv.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-xs font-bold text-[var(--ink-primary)]">
                        {conv.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[var(--ink-secondary)]">
                        <span>{conv.messageCount} msgs</span>
                        {conv.updatedAt && (
                          <span>• {new Date(conv.updatedAt).toLocaleDateString()}</span>
                        )}
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-75 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(conv.id);
                          setRenameText(conv.title);
                        }}
                        title="Rename chat"
                        className="rounded p-1 text-[var(--ink-secondary)] hover:text-[#2563EB]"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(conv.id)}
                        title="Delete chat"
                        className="rounded p-1 text-[var(--ink-secondary)] hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <p className="mt-3 border-t border-[var(--border-hairline)] pt-2 text-[10px] leading-relaxed text-[var(--ink-secondary)]">
          Session-scoped database history. Gemini reads your recent {tutorStatus?.historyLimit ?? 12} messages in the current chat for natural follow-ups.
        </p>
      </aside>

      {/* Main Conversation Pane */}
      <section className="flex flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xs lg:col-span-8 xl:col-span-9 min-h-[460px] lg:h-[calc(100dvh-8rem)] min-w-0">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3">
          <div className="flex items-center gap-3">
            <MayuraMascot
              state={
                errorMsg
                  ? 'confused'
                  : voiceState === 'speaking'
                    ? 'speaking'
                    : sending
                      ? 'thinking'
                      : 'teaching'
              }
              size="xs"
              interactive={false}
              reducedMotion={reducedMotion}
            />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-[var(--ink-primary)]">
                  {activeConv ? activeConv.title : 'New AI Mentor Session'}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    provider === 'gemini' && tutorStatus?.geminiConfigured
                      ? 'bg-[#DC415F]/15 text-[#DC415F]'
                      : provider === 'gemini' && tutorStatus && !tutorStatus.geminiConfigured
                        ? 'bg-[#FEF3C7] text-[#92400E]'
                        : 'bg-[var(--bg-muted)] text-[var(--ink-secondary)]'
                  }`}
                >
                  <MayuraEmblem size={14} />
                  {provider === 'gemini'
                    ? tutorStatus?.geminiConfigured
                      ? `Gemini (${tutorStatus.geminiModel})`
                      : 'Gemini Key Needed'
                    : 'Offline Trace'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {lessonTitle || problemTitle || `${language.toUpperCase()} Studio`} • Level: {level}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {hasCodeContext && (
              <button
                type="button"
                onClick={() => setAttachCodeContext((v) => !v)}
                title="Include active Code Studio code & step in AI Mentor context"
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                  attachCodeContext
                    ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E40AF] dark:bg-[#1E3A8A]/40 dark:text-[#BFDBFE]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-secondary)]'
                }`}
              >
                <Code2 className="h-3 w-3" />
                {attachCodeContext ? 'Code Context: ON' : 'Code Context: OFF'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setAutoSpeak((a) => !a)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                autoSpeak
                  ? 'border-[#DC415F] bg-[#DC415F] text-white'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
              }`}
            >
              {autoSpeak ? 'Auto-Voice: ON' : 'Auto-Voice: OFF'}
            </button>

            {voiceState !== 'idle' && (
              <>
                <button
                  type="button"
                  onClick={() => (voiceState === 'speaking' ? voiceEngine.pause() : voiceEngine.resume())}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#F59E0B] bg-[#FFFBEB] px-2 py-1 text-[11px] font-semibold text-[#92400E]"
                >
                  {voiceState === 'speaking' ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {voiceState === 'speaking' ? 'Pause' : 'Resume'}
                </button>
                <button
                  type="button"
                  onClick={() => voiceEngine.stop()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-2 py-1 text-[11px]"
                >
                  <Square className="h-3 w-3" /> Stop
                </button>
              </>
            )}

            {messages.length > 0 && !confirmClearChat && (
              <button
                type="button"
                onClick={() => setConfirmClearChat(true)}
                title="Clear messages in this chat"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[#DC2626]"
              >
                <Eraser className="h-3 w-3" /> Clear
              </button>
            )}

            {confirmClearChat && (
              <div className="inline-flex items-center gap-1 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-2 py-1 text-[11px]">
                <span className="font-semibold text-[#991B1B]">Clear chat?</span>
                <button
                  type="button"
                  onClick={() => void handleClearChat()}
                  className="rounded bg-[#DC2626] px-1.5 py-0.5 font-bold text-white"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearChat(false)}
                  className="rounded px-1.5 py-0.5 text-[#7F1D1D]"
                >
                  No
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-1.5 text-[var(--ink-secondary)]"
              title="Voice & AI Provider Settings"
            >
              <Settings2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {showSettings && (
          <div className="border-b border-[var(--border-hairline)] bg-[#FFFBEB] dark:bg-[#451A03]/40 p-3.5 text-xs text-[#78350F] dark:text-[#FEF3C7] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">AI Engine &amp; Voice Controls</span>
              <select
                value={voiceRate}
                onChange={(e) => setVoiceRate(Number(e.target.value))}
                className="rounded border border-[#FCD34D] bg-white px-2 py-1 text-xs text-[#1C1917]"
              >
                <option value={0.8}>Voice 0.8x</option>
                <option value={1.0}>Voice 1.0x</option>
                <option value={1.2}>Voice 1.2x</option>
                <option value={1.4}>Voice 1.4x</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(['gemini', 'offline'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setProvider(p)}
                  className={`rounded-lg border px-3 py-1 font-semibold ${
                    provider === p
                      ? 'border-[#D97706] bg-white text-[#78350F]'
                      : 'border-[#FDE68A] bg-transparent'
                  }`}
                >
                  {p === 'gemini' ? 'Google Gemini AI' : 'Offline Trace Tutor'}
                </button>
              ))}
              <span className="text-[11px] opacity-85">
                {tutorStatus?.geminiConfigured
                  ? `Server key detected • Model: ${tutorStatus.geminiModel}`
                  : 'Set GEMINI_API_KEY in .env (backend only) to enable Gemini.'}
              </span>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            data-testid="chat-error-banner"
            className="m-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#7F1D1D]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
              <span>{errorMsg}</span>
            </div>
            {lastFailedPrompt && (
              <button
                type="button"
                onClick={() => void runSendOrRetry(lastFailedPrompt.text, lastFailedPrompt.retryLast)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#B91C1C]"
              >
                <RotateCcw className="h-3 w-3" /> Retry
              </button>
            )}
          </div>
        )}

        {/* Contextual 3D Concept Model + Messages Feed */}
        <div className="border-b border-[var(--border-hairline)] p-3">
          {!openingDone ? (
            <FeatureOpeningScene
              scope="ai_chat"
              reducedMotion={reducedMotion}
              onComplete={() => setOpeningDone(true)}
            />
          ) : (
            <TutorDiagramScene3D
              topicHint={lessonTitle || problemTitle || input || activeConv?.title || 'Algorithms & Debugging'}
              language={language}
              reducedMotion={reducedMotion}
            />
          )}
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {loadingMsgs && (
            <p className="text-xs text-[var(--ink-secondary)]">Loading conversation messages...</p>
          )}

          {!loadingMsgs && messages.length === 0 && !pendingUserText && (
            <div className="flex h-full flex-col items-center justify-center py-8 text-center">
              <MayuraMascot
                state="welcome"
                message="Ask an engineering question, paste tricky code, or walk through execution step by step."
                size="lg"
                reducedMotion={reducedMotion}
              />
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {STARTER_PROMPTS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => void runSendOrRetry(sp)}
                    className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#DC415F]"
                  >
                    {sp}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={m.id}
              className={`max-w-3xl rounded-2xl p-3.5 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'ml-auto bg-[#2563EB] text-white'
                  : 'mr-auto border border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
              }`}
            >
              <ChatMessageContent content={m.content} isUserBubble={m.role === 'user'} />
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 text-[10px] opacity-75">
                <div className="flex items-center gap-2">
                  <span>{m.createdAt ? new Date(m.createdAt).toLocaleTimeString() : ''}</span>
                  {m.role === 'assistant' && m.metadata?.model && (
                    <span className="rounded bg-black/5 dark:bg-white/10 px-1.5 py-0.5 font-mono">
                      {m.metadata.model}
                    </span>
                  )}
                </div>
                {m.role === 'assistant' && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyMessage(m.id, m.content)}
                      className="inline-flex items-center gap-1 font-semibold hover:underline"
                    >
                      {copiedId === m.id ? <Check className="h-3 w-3 text-[#059669]" /> : <Copy className="h-3 w-3" />}
                      {copiedId === m.id ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => voiceEngine.speak(m.content, { rate: voiceRate })}
                      className="inline-flex items-center gap-1 font-semibold hover:underline"
                    >
                      <Volume2 className="h-3 w-3" /> Read aloud
                    </button>
                    <button
                      type="button"
                      onClick={() => voiceEngine.repeat()}
                      className="inline-flex items-center gap-1 font-semibold hover:underline"
                    >
                      <RefreshCw className="h-3 w-3" /> Repeat
                    </button>
                    {idx === lastAssistantIdx && !sending && (
                      <button
                        type="button"
                        onClick={() => void runSendOrRetry('', true)}
                        className="inline-flex items-center gap-1 font-semibold hover:underline"
                      >
                        <RotateCcw className="h-3 w-3" /> Retry
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Optimistic user prompt during streaming */}
          {pendingUserText && (
            <div className="ml-auto max-w-3xl rounded-2xl bg-[#2563EB] p-3.5 text-sm leading-relaxed text-white">
              <ChatMessageContent content={pendingUserText} isUserBubble />
            </div>
          )}

          {/* Live streaming assistant bubble or typing indicator */}
          {sending && (
            <div className="mr-auto max-w-3xl rounded-2xl border border-[#F5B0BE] dark:border-[#B82E49] bg-[var(--bg-muted)] p-3.5 text-sm text-[var(--ink-primary)]">
              {streamingText ? (
                <ChatMessageContent content={streamingText} />
              ) : (
                <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
                  <span>AI Mentor is analyzing</span>
                  <span className="inline-flex gap-1" aria-hidden="true">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#DC415F]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#DC415F] [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#DC415F] [animation-delay:240ms]" />
                  </span>
                </div>
              )}
            </div>
          )}

          <div ref={feedEndRef} />
        </div>

        {/* Message Input + Stop / Send */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSendOrRetry(input);
          }}
          className="flex items-center gap-2 border-t border-[var(--border-hairline)] p-3.5"
        >
          <button
            type="button"
            onClick={toggleVoiceInput}
            title="Speak your question"
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
              listening
                ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-secondary)]'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask AI Mentor about algorithms, debugging, architecture, or code steps..."
            className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3.5 text-sm text-[var(--ink-primary)] focus:border-[#DC415F] focus:outline-none"
          />
          {sending ? (
            <button
              type="button"
              onClick={handleStopGenerating}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#DC2626] px-4 text-xs font-bold text-white hover:bg-[#B91C1C]"
            >
              <StopCircle className="h-4 w-4" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 text-xs font-bold text-white hover:bg-[#B82E49] disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          )}
        </form>
      </section>
    </div>
  );
};
