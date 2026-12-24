import React, { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  Code2,
  Compass,
  Cpu,
  NotebookPen,
  Play,
  RefreshCw,
} from 'lucide-react';
import type { ExecutionTraceResponse, LearningLevel, ProgrammingLanguage } from '@shared/types';
import {
  apiClient,
  type LearnerAnalyticsResponse,
  type MlSimulationResponse,
} from '../services/api';
import { LearnAnythingView } from './LearnAnythingView';
import { RoadmapsView } from './RoadmapsView';
import { CodeExplorerView } from './CodeExplorerView';
import { LearningToolsView } from './LearningToolsView';

export type LearnTabId = 'roadmaps' | 'topics' | 'explorer' | 'ai_ml_analytics' | 'notes';

interface Props {
  level: LearningLevel;
  reducedMotion: boolean;
  themeMode: 'light' | 'dark';
  initialTopicId?: string;
  initialTab?: LearnTabId;
  onOpenTutor: (prompt?: string, lessonTitle?: string) => void;
  onOpenInPlayground: (code: string, lang: string) => void;
  onRefreshNotifications?: () => void;
  onStepContextChange?: (
    code: string,
    lang: ProgrammingLanguage,
    trace: ExecutionTraceResponse | null,
    step: number,
    title?: string
  ) => void;
}

export const LearnHubView: React.FC<Props> = ({
  level,
  reducedMotion,
  themeMode,
  initialTopicId,
  initialTab,
  onOpenTutor,
  onOpenInPlayground,
  onRefreshNotifications,
  onStepContextChange,
}) => {
  const [tab, setTab] = useState<LearnTabId>(
    initialTab || (initialTopicId ? 'topics' : 'roadmaps')
  );

  // ML Lab & Weakness Analytics State
  const [analytics, setAnalytics] = useState<LearnerAnalyticsResponse | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [mlAlgo, setMlAlgo] = useState<'linear_regression' | 'kmeans'>('linear_regression');
  const [learningRate, setLearningRate] = useState(0.08);
  const [mlSim, setMlSim] = useState<MlSimulationResponse | null>(null);
  const [runningSim, setRunningSim] = useState(false);

  const loadAnalytics = async () => {
    setLoadingAnalytics(true);
    try {
      const data = await apiClient.getLearnerAnalytics();
      setAnalytics(data);
    } catch {
      // handled gracefully in empty state
    } finally {
      setLoadingAnalytics(false);
    }
  };

  const runMlSim = async () => {
    setRunningSim(true);
    try {
      const sim = await apiClient.simulateMlAlgorithm({
        algorithm: mlAlgo,
        learningRate,
        iterations: 12,
        kClusters: 2,
      });
      setMlSim(sim);
    } catch {
      // ignore
    } finally {
      setRunningSim(false);
    }
  };

  useEffect(() => {
    if (tab === 'ai_ml_analytics') {
      void loadAnalytics();
      if (!mlSim) void runMlSim();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  return (
    <div className="space-y-4">
      {/* Calm Inline Sub-Workspace Switcher — keeps actual Learn workspace centered above the fold */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#DC415F]">
            01 / LEARN
          </span>
          <span className="hidden h-4 w-px bg-[var(--border-hairline)] sm:inline-block" />
          <span className="hidden font-display text-sm font-bold text-[var(--ink-primary)] sm:inline-block">
            {tab === 'roadmaps'
              ? 'Learning Roadmaps'
              : tab === 'topics'
              ? 'DSA & Topic Lessons'
              : tab === 'explorer'
              ? 'Code Time Machine'
              : tab === 'ai_ml_analytics'
              ? 'AI/ML & Knowledge Gaps'
              : 'Notes & Quizzes'}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'roadmaps', label: 'Career Roadmaps', icon: <Compass className="h-3.5 w-3.5" /> },
              { id: 'topics', label: 'DSA & Topic Lessons', icon: <BookOpen className="h-3.5 w-3.5" /> },
              { id: 'explorer', label: 'Code Time Machine', icon: <Code2 className="h-3.5 w-3.5" /> },
              { id: 'ai_ml_analytics', label: 'AI/ML & Gap Lab', icon: <Cpu className="h-3.5 w-3.5" /> },
              { id: 'notes', label: 'Notes & Quizzes', icon: <NotebookPen className="h-3.5 w-3.5" /> },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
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

      {tab === 'roadmaps' && (
        <RoadmapsView
          reducedMotion={reducedMotion}
          onOpenInPlayground={onOpenInPlayground}
          onRefreshNotifications={onRefreshNotifications}
        />
      )}

      {tab === 'topics' && (
        <LearnAnythingView
          level={level}
          reducedMotion={reducedMotion}
          themeMode={themeMode}
          initialTopicId={initialTopicId}
          onOpenTutor={onOpenTutor}
          onStepContextChange={onStepContextChange}
        />
      )}

      {tab === 'explorer' && (
        <CodeExplorerView
          level={level}
          reducedMotion={reducedMotion}
          themeMode={themeMode}
          onOpenTutor={(q) => onOpenTutor(q)}
          onStepContextChange={(c, lang, tr, idx) => onStepContextChange?.(c, lang, tr, idx)}
        />
      )}

      {tab === 'notes' && (
        <LearningToolsView
          reducedMotion={reducedMotion}
          onOpenLesson={() => setTab('topics')}
          onOpenTutor={onOpenTutor}
        />
      )}

      {tab === 'ai_ml_analytics' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* ML Learner Weakness Detection */}
          <section className="space-y-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="editorial-kicker text-[#DC415F]">
                  ML WEAKNESS CLUSTERING
                </div>
                <h2 className="mt-1 font-display text-lg font-bold text-[var(--ink-primary)]">
                  Personal Knowledge Gap Analytics
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void loadAnalytics()}
                disabled={loadingAnalytics}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-bold text-[var(--ink-primary)]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingAnalytics ? 'animate-spin' : ''}`} />
                Recompute
              </button>
            </div>

            {analytics ? (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-[var(--bg-muted)] p-3">
                    <div className="font-mono text-lg font-bold text-[var(--ink-primary)]">
                      {analytics.activitySummary.xp}
                    </div>
                    <div className="text-[10px] text-[var(--ink-secondary)]">Total XP</div>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-muted)] p-3">
                    <div className="font-mono text-lg font-bold text-[var(--ink-primary)]">
                      {analytics.activitySummary.challengesLogged}
                    </div>
                    <div className="text-[10px] text-[var(--ink-secondary)]">Drills Logged</div>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-muted)] p-3">
                    <div className="font-mono text-lg font-bold text-[var(--ink-primary)]">
                      {analytics.weaknessClusters.length}
                    </div>
                    <div className="text-[10px] text-[var(--ink-secondary)]">Focus Clusters</div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-[var(--ink-primary)]">
                    Recommended Revision Priorities
                  </div>
                  {analytics.recommendations.map((rec) => (
                    <div
                      key={rec.topic}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
                    >
                      <div>
                        <span className="rounded-md bg-[#DC415F]/12 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#DC415F]">
                          {rec.priority}
                        </span>
                        <div className="mt-1 text-xs font-semibold text-[var(--ink-primary)]">
                          {rec.action}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('topics')}
                        className="shrink-0 rounded-lg bg-[#DC415F] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#B82E49]"
                      >
                        Study
                      </button>
                    </div>
                  ))}
                </div>

                {analytics.masteryScores.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-[var(--ink-primary)]">
                      Topic Mastery Breakdown
                    </div>
                    {analytics.masteryScores.map((m) => (
                      <div key={m.topic} className="space-y-1">
                        <div className="flex justify-between font-mono text-[11px]">
                          <span>{m.topic}</span>
                          <span>{m.masteryScore}% ({m.cluster})</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                          <div
                            className="h-full rounded-full bg-[#DC415F]"
                            style={{ width: `${m.masteryScore}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-secondary)]">
                Complete lessons, challenges, or mock interviews to populate live mastery metrics.
              </p>
            )}
          </section>

          {/* Interactive ML Algorithm Convergence Lab */}
          <section className="space-y-4 rounded-3xl border border-white/15 bg-obsidian-studio p-5 text-white lg:col-span-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="editorial-kicker text-[#DC415F]">INTERACTIVE ML LAB</div>
                <h2 className="mt-1 font-display text-lg font-bold">
                  Watch Gradient Descent &amp; K-Means Converge
                </h2>
              </div>
              <Activity className="h-5 w-5 text-[#DC415F]" />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={mlAlgo}
                onChange={(e) => setMlAlgo(e.target.value as 'linear_regression' | 'kmeans')}
                className="rounded-xl border border-white/20 bg-black/50 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <option value="linear_regression">Linear Regression (Gradient Descent)</option>
                <option value="kmeans">K-Means Clustering (2D Centroids)</option>
              </select>

              {mlAlgo === 'linear_regression' && (
                <label className="flex items-center gap-2 text-xs text-zinc-300">
                  <span>LR: {learningRate.toFixed(2)}</span>
                  <input
                    type="range"
                    min="0.01"
                    max="0.14"
                    step="0.01"
                    value={learningRate}
                    onChange={(e) => setLearningRate(Number(e.target.value))}
                    className="accent-[#DC415F]"
                  />
                </label>
              )}

              <button
                type="button"
                onClick={() => void runMlSim()}
                disabled={runningSim}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#B82E49]"
              >
                <Play className="h-3.5 w-3.5" />
                {runningSim ? 'Running...' : 'Simulate Training'}
              </button>
            </div>

            {mlSim && (
              <div className="space-y-3 rounded-2xl border border-white/10 bg-black/45 p-4">
                <div className="font-mono text-xs font-bold text-[#F5B0BE]">{mlSim.title}</div>
                <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1 font-mono text-[11px]">
                  {mlSim.steps.map((st, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-1.5"
                    >
                      <span className="text-[#DC415F]">
                        {mlAlgo === 'kmeans' ? `Epoch ${String(st.step)}` : `Iter ${String(st.iteration)}`}
                      </span>
                      <span className="text-zinc-200">
                        {mlAlgo === 'kmeans'
                          ? `Inertia: ${String(st.inertia)} · Centroids: ${JSON.stringify(st.centroids)}`
                          : `w=${String(st.weight)} b=${String(st.bias)} · MSE=${String(st.mseLoss)}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
