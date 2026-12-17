import React, { useEffect, useState } from 'react';
import {
  Bot,
  KeyRound,
  Mic,
  MicOff,
  Send,
  Settings2,
  Volume2,
  X,
} from 'lucide-react';
import type { ExecutionEvent, LearningLevel, ProgrammingLanguage, TutorMessage } from '@shared/types';
import { apiClient } from '../services/api';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  level: LearningLevel;
  code: string;
  language: ProgrammingLanguage;
  currentStep: ExecutionEvent | null;
  problemTitle?: string;
  initialPrompt?: string;
}

const QUICK_QUESTIONS = [
  'What does this line mean?',
  'Why did this variable change?',
  'Why did this condition execute?',
  'What happens next?',
  'Can you explain this more simply?',
  'Give me another example.',
];

export const TutorDrawer: React.FC<Props> = ({
  isOpen,
  onClose,
  level,
  code,
  language,
  currentStep,
  problemTitle,
  initialPrompt,
}) => {
  const [messages, setMessages] = useState<TutorMessage[]>([
    {
      role: 'assistant',
      content:
        'Hi! I watch the exact execution step on your screen. Ask me what any line does, why a variable changed, or request a simpler analogy.',
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [provider, setProvider] = useState<'offline' | 'openai' | 'gemini'>('offline');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [listening, setListening] = useState(false);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const userMsg: TutorMessage = {
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString(),
    };
    setMessages((m) => [...m, userMsg]);
    setInput('');
    setLoading(true);
    try {
      const res = await apiClient.askTutor({
        question: trimmed,
        level,
        code,
        language,
        currentStep,
        problemTitle,
        provider,
        apiKey: apiKey || undefined,
        model: model || undefined,
      });
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          content: res.notice ? `${res.answer}\n\n_(${res.notice})_` : res.answer,
          timestamp: new Date().toLocaleTimeString(),
        },
      ]);
    } catch {
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          content:
            'Offline Tutor: Right now ' +
            (currentStep
              ? `we are on line ${currentStep.line} (${currentStep.codeLine}): ${currentStep.explanation[level]}`
              : 'run your code first so I can explain each live step!'),
          timestamp: new Date().toLocaleTimeString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && initialPrompt) {
      void sendMessage(initialPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt, isOpen]);

  const speakText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/[*_`#]/g, ''));
    utter.rate = 0.98;
    window.speechSynthesis.speak(utter);
  };

  const toggleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      setMessages((m) => [
        ...m,
        {
          role: 'assistant',
          content: 'Voice recognition is not supported in this browser; please type your question below.',
          timestamp: new Date().toLocaleTimeString(),
        },
      ]);
      return;
    }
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

  return (
    <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[#E5DFD5] bg-[#FAF8F5] shadow-2xl">
      <div className="flex items-center justify-between border-b border-[#E5DFD5] bg-white px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
            <Bot className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-[#1C1917]">Visual Learning Tutor</h3>
            <p className="text-[11px] text-[#57534E]">
              Mode: {provider === 'offline' ? 'Offline Trace-Grounded' : provider.toUpperCase()} • Level: {level}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            title="AI Provider Settings"
            className="rounded-lg p-2 text-[#57534E] hover:bg-[#F3EFE9]"
          >
            <Settings2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Tutor"
            className="rounded-lg p-2 text-[#57534E] hover:bg-[#F3EFE9]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showSettings && (
        <div className="border-b border-[#E5DFD5] bg-[#FFFBEB] p-3.5 text-xs space-y-2.5">
          <div className="flex items-center gap-1.5 font-bold text-[#78350F]">
            <KeyRound className="h-3.5 w-3.5" />
            AI Provider Configuration (Optional)
          </div>
          <p className="text-[#92400E]">
            Works 100% offline with zero API key. To use an external LLM, supply your own key (sent only to your local backend proxy, never saved in frontend source).
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {(['offline', 'openai', 'gemini'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setProvider(p)}
                className={`rounded-lg border px-2 py-1 font-semibold capitalize ${
                  provider === p ? 'border-[#D97706] bg-white text-[#78350F]' : 'border-[#FDE68A] text-[#92400E]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          {provider !== 'offline' && (
            <div className="space-y-1.5">
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={`Paste ${provider.toUpperCase()} API Key (or set in backend .env)`}
                className="w-full rounded-lg border border-[#FCD34D] bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={provider === 'openai' ? 'Model (default: gpt-4o-mini)' : 'Model (default: gemini-2.5-flash)'}
                className="w-full rounded-lg border border-[#FCD34D] bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          )}
        </div>
      )}

      {/* Active Step Context Pill */}
      {currentStep && (
        <div className="border-b border-[#E5DFD5] bg-[#EFF6FF] px-4 py-2 text-xs text-[#1E3A8A]">
          Focused on <strong>Line {currentStep.line}</strong>: <code className="font-mono">{currentStep.codeLine || currentStep.eventType}</code>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`rounded-2xl p-3 text-sm leading-relaxed ${
              m.role === 'user'
                ? 'ml-8 bg-[#1C1917] text-white'
                : 'mr-4 border border-[#E5DFD5] bg-white text-[#1C1917] shadow-2xs'
            }`}
          >
            <div className="whitespace-pre-wrap">{m.content}</div>
            <div className="mt-1.5 flex items-center justify-between text-[10px] opacity-65">
              <span>{m.timestamp}</span>
              {m.role === 'assistant' && (
                <button
                  type="button"
                  onClick={() => speakText(m.content)}
                  className="inline-flex items-center gap-1 hover:underline"
                >
                  <Volume2 className="h-3 w-3" /> Read aloud
                </button>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="mr-8 rounded-2xl border border-[#E5DFD5] bg-white p-3 text-xs text-[#57534E]">
            Inspecting execution state...
          </div>
        )}
      </div>

      {/* Quick Prompts */}
      <div className="border-t border-[#E5DFD5] bg-white px-3 pt-2.5">
        <div className="flex gap-1.5 overflow-x-auto pb-2">
          {QUICK_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void sendMessage(q)}
              className="shrink-0 rounded-full border border-[#E5DFD5] bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-medium text-[#44403C] hover:bg-[#EFF6FF] hover:border-[#93C5FD]"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Input Row */}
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
            title="Voice question"
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              listening ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]' : 'border-[#E5DFD5] bg-[#FAF8F5] text-[#57534E]'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about this line, variable, or concept..."
            className="h-9 flex-1 rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] px-3 text-sm focus:border-[#2563EB] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white disabled:opacity-40 hover:bg-[#1D4ED8]"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </aside>
  );
};
