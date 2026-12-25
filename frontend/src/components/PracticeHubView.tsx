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
  onOpenTracer?: (code: string, lang: ProgrammingLanguage) => void;
  onOpenRoadmaps?: () => void;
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
  onOpenTracer,
  onOpenRoadmaps,
  onStepContextChange,
}) => {
  const [tab, setTab] = useState<PracticeTabId>(initialTab);
  const [locked, setLocked] = useState(false);

  return (
    <div className="env-studio space-y-4 rounded-3xl p-1 sm:p-2">
      {!locked && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 shadow-xs">
          <div className="editorial-kicker text-[#DC415F]">
            02 / PRACTICE &amp; INTERVIEW STUDIO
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
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                  tab === item.id
                    ? 'bg-[#DC415F] text-white shadow-2xs'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:border-[#DC415F]/40 hover:text-[var(--ink-primary)]'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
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
          onOpenTracer={onOpenTracer}
          onOpenRoadmaps={onOpenRoadmaps}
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
