import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Eraser,
  History,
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

interface Props {
  isOpen: boolean;
  onClose: () => void;
  level: LearningLevel;
  code: string;
  language: ProgrammingLanguage;
  currentStep: ExecutionEvent | null;
  executionSummary?: ExecutionSummaryContext | null;
  problemTitle?: string;
  lessonTitle?: string;
  initialPrompt?: string;
  activeConversationId: string | null;
  onSelectConversation: (id: string | null) => void;
}

const QUICK_QUESTIONS = [
  'Explain this code',
  'Why did this variable change?',
  'Explain it more simply',
  'Give another example',
  'What happens next?',
];

export const TutorDrawer: React.FC<Props> = ({
  isOpen,
  onClose,
  level,
  code,
  language,
  currentStep,
  executionSummary = null,
  problemTitle,
  lessonTitle,
  initialPrompt,
  activeConversationId,
  onSelectConversation,
}) => {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [showHistoryList, setShowHistoryList] = useState(false);
  const [messages, setMessages] = useState<StoredChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [pendingUserText, setPendingUserText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<{ text: string; retryLast: boolean } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [tutorStatus, setTutorStatus] = useState<TutorStatusResponse | null>(null);
  const [provider, setProvider] = useState<'gemini' | 'offline'>('gemini');
  const [listening, setListening] = useState(false);

  // Voice controls
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [voiceRate, setVoiceRate] = useState(1.0);
  const [voiceURI, setVoiceURI] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceState, setVoiceState] = useState<VoicePlaybackState>(() => voiceEngine.getState());

  const abortRef = useRef<AbortController | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsub = voiceEngine.subscribe(setVoiceState);
    const loadVoices = () => setVoices(voiceEngine.getEnglishVoices());
    loadVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    }
    void apiClient
      .getTutorStatus()
      .then((s) => {
        setTutorStatus(s);
        if (s.defaultProvider === 'offline') setProvider('offline');
      })
      .catch(() => {});

    return () => {
      unsub();
      abortRef.current?.abort();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void apiClient
      .listConversations()
      .then((res) => setConversations(res.conversations))
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, streamingText, loading]);

  useEffect(() => {
    setErrorMsg(null);
    setLastFailedPrompt(null);
    setStreamingText('');
    setPendingUserText(null);
    if (!activeConversationId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setMessages([]);
    void apiClient
      .getConversation(activeConversationId)
      .then((detail) => {
        if (!cancelled) setMessages(detail.messages);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeConversationId]);

  const speakMessage = (text: string) => {
    voiceEngine.speak(text, {
      rate: voiceRate,
      voiceURI: voiceURI || undefined,
    });
  };

  const stopGenerating = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setLoading(false);
    setStreamingText('');
    setPendingUserText(null);
  };

  const handleNewChat = async () => {
    stopGenerating();
    setErrorMsg(null);
    setLastFailedPrompt(null);
    setShowHistoryList(false);
    voiceEngine.stop();
    try {
      const created = await apiClient.createConversation({
        title: 'New Chat',
        contextType: lessonTitle ? 'lesson' : problemTitle ? 'question' : code ? 'code' : 'general',
        context: { language, lessonTitle, problemTitle },
      });
      setMessages([]);
      onSelectConversation(created.id);
      const res = await apiClient.listConversations();
      setConversations(res.conversations);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start a new chat.');
    }
  };

  const handleClearChat = async () => {
    stopGenerating();
    if (activeConversationId) {
      try {
        await apiClient.clearConversationMessages(activeConversationId);
      } catch {
        // ignore clear error
      }
    }
    setMessages([]);
    setErrorMsg(null);
    setLastFailedPrompt(null);
  };

  const sendMessage = async (text: string, retryLast = false) => {
    const trimmed = text.trim();
    if ((!trimmed && !retryLast) || loading) return;
    if (!retryLast) setInput('');
    setErrorMsg(null);
    setLastFailedPrompt(null);
    setLoading(true);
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
        setMessages((prev) =>
          prev.length > 0 && prev[prev.length - 1].role === 'assistant' ? prev.slice(0, -1) : prev
        );
      }

      await apiClient.streamConversationMessage(
        targetId,
        {
          content: trimmed,
          level,
          code,
          language,
          currentStep,
          executionSummary,
          problemTitle,
          lessonTitle,
          provider,
          retryLast,
          attachCodeContext: true,
        },
        {
          signal: controller.signal,
          onDelta: (delta) => setStreamingText((prev) => prev + delta),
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
            void apiClient.listConversations().then((listRes) => setConversations(listRes.conversations));
            if (autoSpeak) speakMessage(res.assistantMessage.content);
          },
          onError: (err) => {
            setStreamingText('');
            setPendingUserText(null);
            setErrorMsg(err.message);
            if (err.retryable !== false) {
              setLastFailedPrompt({ text: trimmed, retryLast });
            }
          },
        }
      );
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setStreamingText('');
      setPendingUserText(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI Mentor.');
      setLastFailedPrompt({ text: trimmed, retryLast });
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && initialPrompt) {
      void sendMessage(initialPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt, isOpen]);

  const handleCopy = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 1500);
    } catch {
      // clipboard unavailable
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
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      setListening(false);
      if (transcript) setInput(transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  if (!isOpen) return null;

  const lastAssistantIdx = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return i;
    }
    return -1;
  })();

  return (
    <aside className="fixed inset-y-0 right-0 z-50 flex h-dvh w-full max-w-md flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-canvas)] pb-[env(safe-area-inset-bottom)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)] shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <MayuraMascot
            state={
              errorMsg
                ? 'confused'
                : voiceState === 'speaking'
                  ? 'speaking'
                  : loading
                    ? 'thinking'
                    : 'teaching'
            }
            size="xs"
            interactive={false}
          />
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-bold text-[var(--ink-primary)]">AI Studio Mentor</h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE7EB] dark:bg-[#2A151B] px-1.5 py-0.5 text-[9px] font-bold text-[#DC415F] dark:text-[#F5B0BE]">
                <MayuraEmblem size={12} />
                {provider === 'gemini'
                  ? tutorStatus?.geminiConfigured
                    ? 'Gemini'
                    : 'No Key'
                  : 'Offline'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--ink-secondary)]">
              {language.toUpperCase()} • {lessonTitle || problemTitle || 'Guided Studio'} • {level}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void handleNewChat()}
            title="New Chat"
            className="inline-flex items-center gap-1 rounded-lg bg-[#DC415F] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#B82E49]"
          >
            <SectionLogo section="chat" variant="glyph" size={14} /> New
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClearChat()}
              title="Clear Chat"
              className="rounded-lg p-2 text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)] hover:text-[#DC2626]"
            >
              <Eraser className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowHistoryList((h) => !h)}
            title="Chat History"
            className="rounded-lg p-2 text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)]"
          >
            <History className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            title="Voice & AI Settings"
            className="rounded-lg p-2 text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)]"
          >
            <Settings2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              stopGenerating();
              voiceEngine.stop();
              onClose();
            }}
            aria-label="Close Tutor"
            className="rounded-lg p-2 text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Saved Chats Quick Switcher */}
      {showHistoryList && (
        <div className="max-h-52 overflow-y-auto border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 space-y-1.5">
          <div className="text-[11px] font-bold uppercase text-[var(--ink-secondary)]">
            Saved Chats ({conversations.length})
          </div>
          {conversations.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onSelectConversation(c.id);
                setShowHistoryList(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                c.id === activeConversationId
                  ? 'border-[#DC415F] bg-[#FDF2F4] font-bold text-[#DC415F]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
              }`}
            >
              <span className="truncate">{c.title}</span>
              <span className="ml-2 text-[10px] opacity-70">{c.messageCount}</span>
            </button>
          ))}
        </div>
      )}

      {/* Voice Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-[11px]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoSpeak((a) => !a)}
            className={`rounded-lg border px-2 py-1 font-semibold ${
              autoSpeak
                ? 'border-[#DC415F] bg-[#DC415F] text-white'
                : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
            }`}
          >
            {autoSpeak ? 'Auto-Speak: ON' : 'Auto-Speak: OFF'}
          </button>

          {voiceState !== 'idle' && (
            <>
              <button
                type="button"
                onClick={() => (voiceState === 'speaking' ? voiceEngine.pause() : voiceEngine.resume())}
                className="inline-flex items-center gap-1 rounded-lg border border-[#F59E0B] bg-[#FFFBEB] px-2 py-1 font-semibold text-[#92400E]"
              >
                {voiceState === 'speaking' ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {voiceState === 'speaking' ? 'Pause' : 'Resume'}
              </button>
              <button
                type="button"
                onClick={() => voiceEngine.stop()}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2 py-1 font-semibold text-[var(--ink-primary)]"
              >
                <Square className="h-3 w-3" /> Stop
              </button>
            </>
          )}
        </div>

        <select
          value={voiceRate}
          onChange={(e) => setVoiceRate(Number(e.target.value))}
          aria-label="Tutor speaking speed"
          className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-1.5 py-1 font-mono text-[11px] text-[var(--ink-primary)]"
        >
          <option value={0.8}>0.8x</option>
          <option value={0.95}>0.95x</option>
          <option value={1.0}>1.0x</option>
          <option value={1.2}>1.2x</option>
          <option value={1.4}>1.4x</option>
        </select>
      </div>

      {/* Voice & AI Settings Panel */}
      {showSettings && (
        <div className="border-b border-[var(--border-hairline)] bg-[#FFFBEB] p-3.5 text-xs space-y-2.5 text-[#78350F]">
          {voices.length > 0 && (
            <div className="space-y-1">
              <div className="font-bold">Voice Selection:</div>
              <select
                value={voiceURI}
                onChange={(e) => setVoiceURI(e.target.value)}
                className="w-full rounded-lg border border-[#FCD34D] bg-white px-2.5 py-1.5 text-xs text-[#1C1917]"
              >
                <option value="">Auto (Best Natural English Voice)</option>
                {voices.slice(0, 15).map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="font-bold pt-1">AI Provider:</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['gemini', 'offline'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setProvider(p)}
                className={`rounded-lg border px-2 py-1 font-semibold ${
                  provider === p ? 'border-[#D97706] bg-white text-[#78350F]' : 'border-[#FDE68A] text-[#92400E]'
                }`}
              >
                {p === 'gemini' ? 'Google Gemini AI' : 'Offline Trace'}
              </button>
            ))}
          </div>
          <p className="text-[11px] opacity-85">
            {tutorStatus?.geminiConfigured
              ? `Using backend Gemini (${tutorStatus.geminiModel}). API keys stay securely on the server.`
              : 'Configure GEMINI_API_KEY in your backend .env file to enable live Gemini tutoring.'}
          </p>
        </div>
      )}

      <div className="border-b border-[var(--border-hairline)] p-3">
        <TutorDiagramScene3D
          topicHint={lessonTitle || problemTitle || input || 'Active Studio Context'}
          language={language}
          reducedMotion={false}
        />
      </div>

      {/* Active Step Context Pill */}
      {currentStep ? (
        <div className="border-b border-[var(--border-hairline)] bg-[#EFF6FF] px-4 py-2 text-xs text-[#1E3A8A] dark:bg-[#1E3A8A]/30 dark:text-[#DBEAFE]">
          Watching <strong>Step {currentStep.stepIndex + 1} • Line {currentStep.line}</strong>:{' '}
          <code className="font-mono">{currentStep.codeLine || currentStep.eventType}</code>
        </div>
      ) : code.trim() ? (
        <div className="border-b border-[var(--border-hairline)] bg-[#EFF6FF] px-4 py-1.5 text-[11px] text-[#1E3A8A] dark:bg-[#1E3A8A]/30 dark:text-[#DBEAFE]">
          Code Studio connected ({language.toUpperCase()} • {code.split('\n').length} lines)
        </div>
      ) : null}

      {errorMsg && (
        <div className="mx-3 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs text-[#7F1D1D]">
          <div className="flex items-center gap-1.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
            <span>{errorMsg}</span>
          </div>
          {lastFailedPrompt && (
            <button
              type="button"
              onClick={() => void sendMessage(lastFailedPrompt.text, lastFailedPrompt.retryLast)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-2 py-0.5 text-[10px] font-bold text-white"
            >
              <RotateCcw className="h-3 w-3" /> Retry
            </button>
          )}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && !pendingUserText && (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-xs leading-relaxed text-[var(--ink-secondary)]">
            <strong className="text-[#DC415F] dark:text-[#DC415F]">AI Mentor:</strong> Ask about any highlighted line, variable binding, bug, or architecture concept. Workspace context stays synchronized automatically.
          </div>
        )}
        {messages.map((m, idx) => (
          <div
            key={m.id}
            className={`rounded-2xl p-3 text-sm leading-relaxed ${
              m.role === 'user'
                ? 'ml-8 bg-[#DC415F] text-white'
                : 'mr-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
            }`}
          >
            <ChatMessageContent content={m.content} isUserBubble={m.role === 'user'} />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] opacity-75">
              <span>{m.createdAt ? new Date(m.createdAt).toLocaleTimeString() : ''}</span>
              {m.role === 'assistant' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy(m.id, m.content)}
                    className="inline-flex items-center gap-1 font-semibold hover:underline"
                  >
                    {copiedId === m.id ? <Check className="h-3 w-3 text-[#059669]" /> : <Copy className="h-3 w-3" />}
                    {copiedId === m.id ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => speakMessage(m.content)}
                    className="inline-flex items-center gap-1 font-semibold hover:underline"
                  >
                    <Volume2 className="h-3 w-3" /> Read
                  </button>
                  <button
                    type="button"
                    onClick={() => voiceEngine.repeat()}
                    className="inline-flex items-center gap-1 font-semibold hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" /> Repeat
                  </button>
                  {idx === lastAssistantIdx && !loading && (
                    <button
                      type="button"
                      onClick={() => void sendMessage('', true)}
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

        {pendingUserText && (
          <div className="ml-8 rounded-2xl bg-[#DC415F] p-3 text-sm leading-relaxed text-white">
            <ChatMessageContent content={pendingUserText} isUserBubble />
          </div>
        )}

        {loading && (
          <div className="mr-4 rounded-2xl border border-[#F5B0BE] dark:border-[#B82E49] bg-[var(--bg-surface)] p-3 text-xs text-[var(--ink-secondary)]">
            {streamingText ? (
              <ChatMessageContent content={streamingText} />
            ) : (
              <span className="inline-flex items-center gap-2">
                AI Mentor analyzing
                <span className="inline-flex gap-1" aria-hidden="true">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#DC415F]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#DC415F] [animation-delay:120ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#DC415F] [animation-delay:240ms]" />
                </span>
              </span>
            )}
          </div>
        )}

        <div ref={feedEndRef} />
      </div>

      {/* Quick Prompts & Input */}
      <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 pt-2.5">
        <div className="flex gap-1.5 overflow-x-auto pb-2">
          {QUICK_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void sendMessage(q)}
              className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-primary)] hover:border-[#DC415F]"
            >
              {q}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="flex items-center gap-2 pb-3"
        >
          <button
            type="button"
            onClick={toggleVoiceInput}
            title="Ask with voice"
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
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
            placeholder="Ask AI Mentor about this line or concept..."
            className="h-9 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 text-sm text-[var(--ink-primary)] focus:border-[#DC415F] focus:outline-none"
          />
          {loading ? (
            <button
              type="button"
              onClick={stopGenerating}
              title="Stop generating"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DC2626] text-white hover:bg-[#B91C1C]"
            >
              <StopCircle className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DC415F] text-white disabled:opacity-40 hover:bg-[#DC415F]"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </form>
      </div>
    </aside>
  );
};
