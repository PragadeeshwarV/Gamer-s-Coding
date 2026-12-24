import React, { useState } from 'react';
import { HelpCircle, ShieldCheck, Swords } from 'lucide-react';
import type { ExecutionTraceResponse, LearningLevel, ProgrammingLanguage } from '@shared/types';
import { CodingBattleView } from './CodingBattleView';
import { InterviewStudioView } from './InterviewStudioView';
import { QuestionStudioView } from './QuestionStudioView';

export type PracticeTabId = 'interviews' | 'battles' | 'questions';

interface Props {
  level: LearningLevel;
  reducedMotion: boolean;
  themeMode: 'light' | 'dark';
  myUserId: string;
  initialTab?: PracticeTabId;
  onStrictChange?: (locked: boolean) => void;
  onRefreshNotifications?: () => void;
  onOpenTutor: (prompt?: string) => void;
  onStepContextChange?: (
    code: string,
    lang: ProgrammingLanguage,
    trace: ExecutionTraceResponse | null,
    step: number,
    title?: string
  ) => void;
}

export const PracticeHubView: React.FC<Props> = ({
  level,
  reducedMotion,
  themeMode,
  myUserId,
  initialTab = 'interviews',
  onStrictChange,
  onRefreshNotifications,
  onOpenTutor,
  onStepContextChange,
}) => {
  const [tab, setTab] = useState<PracticeTabId>(initialTab);
  const [locked, setLocked] = useState(false);

  return (
    <div className="space-y-5">
      {!locked && (
        <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="editorial-kicker text-[#0F7E5C] dark:text-[#32D583]">
                02 / PRACTICE &amp; ASSESSMENT ARENA
              </div>
              <h1 className="mt-1 font-display text-2xl font-bold text-[var(--ink-primary)]">
                Adaptive Interviews, Human Rooms, Coding Battles &amp; Assessments
              </h1>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'interviews', label: 'Interview Studio & Human Rooms', icon: <ShieldCheck className="h-3.5 w-3.5" /> },
                  { id: 'battles', label: 'Timed Coding Battles', icon: <Swords className="h-3.5 w-3.5" /> },
                  { id: 'questions', label: 'Question Breakdown Studio', icon: <HelpCircle className="h-3.5 w-3.5" /> },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                    tab === item.id
                      ? 'bg-[#0F7E5C] text-white'
                      : 'border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'interviews' && (
        <InterviewStudioView
          reducedMotion={reducedMotion}
          themeMode={themeMode}
          myUserId={myUserId}
          onStrictChange={(nextLocked) => {
            setLocked(nextLocked);
            onStrictChange?.(nextLocked);
          }}
          onRefreshNotifications={onRefreshNotifications}
        />
      )}

      {tab === 'battles' && (
        <CodingBattleView
          reducedMotion={reducedMotion}
          themeMode={themeMode}
          onRefreshNotifications={onRefreshNotifications}
        />
      )}

      {tab === 'questions' && (
        <QuestionStudioView
          level={level}
          reducedMotion={reducedMotion}
          themeMode={themeMode}
          onOpenTutor={onOpenTutor}
          onStepContextChange={onStepContextChange}
        />
      )}
    </div>
  );
};
