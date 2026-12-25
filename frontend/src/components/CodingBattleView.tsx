import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  Cpu,
  DoorOpen,
  Play,
  RefreshCw,
  RotateCcw,
  Route,
  ShieldAlert,
  Swords,
  Terminal,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import type { ProgrammingLanguage } from '@shared/types';
import { LANGUAGE_MAP } from '@shared/languages';
import {
  apiClient,
  type BattleProblem,
  type BattleRunResult,
  type BattleSubmissionResult,
  type CodingBattleItem,
  type RuntimeLanguageInfo,
} from '../services/api';
import { CodeEditorPane } from './CodeEditorPane';
import { LanguageSelector } from './LanguageSelector';
import { MiniStudioHeader3D } from './scene3d/AnimeStudioScenes';
import { FeatureOpeningScene } from './scene3d/FeatureOpeningScene';

interface Props {
  reducedMotion: boolean;
  themeMode: 'light' | 'dark';
  onRefreshNotifications?: () => void;
  onOpenTracer?: (code: string, language: ProgrammingLanguage) => void;
  onOpenRoadmaps?: () => void;
}

const DRAFT_PREFIX = 'gc_battle_draft_v1_';

function loadDraft(battleId: string, lang: string): string | null {
  try {
    return window.localStorage.getItem(`${DRAFT_PREFIX}${battleId}_${lang}`);
  } catch {
    return null;
  }
}

function saveDraft(battleId: string, lang: string, code: string): void {
  try {
    window.localStorage.setItem(`${DRAFT_PREFIX}${battleId}_${lang}`, code);
  } catch {
    // ignore storage limits
  }
}

function clearDraft(battleId: string, lang: string): void {
  try {
    window.localStorage.removeItem(`${DRAFT_PREFIX}${battleId}_${lang}`);
  } catch {
    // ignore
  }
}

export const CodingBattleView: React.FC<Props> = ({
  reducedMotion,
  themeMode,
  onRefreshNotifications,
  onOpenTracer,
  onOpenRoadmaps,
}) => {
  const [openingDone, setOpeningDone] = useState<boolean>(() => Boolean(reducedMotion));

  // Catalog & persisted records
  const [problems, setProblems] = useState<BattleProblem[]>([]);
  const [practiceHistory, setPracticeHistory] = useState<CodingBattleItem[]>([]);
  const [multiplayerHistory, setMultiplayerHistory] = useState<CodingBattleItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<
    Array<{ participantName: string; totalScore: number; matches: number; bestScore: number }>
  >([]);
  const [runtimeCatalog, setRuntimeCatalog] = useState<RuntimeLanguageInfo[]>([]);

  // Setup state
  const [opponentType, setOpponentType] = useState<'ai_practice' | 'open_invite'>('ai_practice');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<string>('all');
  const [selectedProblemId, setSelectedProblemId] = useState<string>('battle-two-sum');
  const [language, setLanguage] = useState<ProgrammingLanguage>('python');
  const [timedMode, setTimedMode] = useState<boolean>(true);
  const [durationPreset, setDurationPreset] = useState<number>(600);
  const [showAdvancedSetup, setShowAdvancedSetup] = useState<boolean>(false);
  const [confirmStartOpen, setConfirmStartOpen] = useState<boolean>(false);
  const [inviteJoinCode, setInviteJoinCode] = useState<string>('');
  const [historyTab, setHistoryTab] = useState<'practice' | 'multiplayer'>('practice');

  // Active match state
  const [activeBattle, setActiveBattle] = useState<CodingBattleItem | null>(null);
  const [code, setCode] = useState<string>('');
  const [customInput, setCustomInput] = useState<string>('');
  const [showCustomInput, setShowCustomInput] = useState<boolean>(false);
  const [remainingSec, setRemainingSec] = useState<number>(600);
  const [confirmResetOpen, setConfirmResetOpen] = useState<boolean>(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState<boolean>(false);
  const [runningSample, setRunningSample] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [sampleResult, setSampleResult] = useState<BattleRunResult | null>(null);
  const [lastSub, setLastSub] = useState<BattleSubmissionResult | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [pRes, bRes] = await Promise.all([
        apiClient.getBattleProblems(),
        apiClient.listBattles(),
      ]);
      setProblems(pRes.problems);
      const prac = bRes.practiceHistory || bRes.battles.filter((b) => b.opponentType === 'ai_practice');
      const mult = bRes.multiplayerHistory || bRes.battles.filter((b) => b.opponentType === 'open_invite');
      setPracticeHistory(prac);
      setMultiplayerHistory(mult);
      setLeaderboard(bRes.leaderboard);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach battle service.');
    }
  };

  useEffect(() => {
    void loadData();
    void apiClient
      .getPlaygroundLanguages()
      .then((lRes) => {
        if (lRes.languages?.length) setRuntimeCatalog(lRes.languages);
      })
      .catch(() => {});
  }, []);

  const topics = useMemo(() => {
    const vals = Array.from(new Set(problems.map((p) => p.topic || 'Algorithms')));
    return ['all', ...vals];
  }, [problems]);

  const filteredProblems = useMemo(() => {
    return problems.filter((p) => {
      if (topicFilter !== 'all' && (p.topic || 'Algorithms') !== topicFilter) return false;
      if (difficultyFilter !== 'all' && p.difficulty !== difficultyFilter) return false;
      return true;
    });
  }, [problems, topicFilter, difficultyFilter]);

  useEffect(() => {
    if (filteredProblems.length > 0 && !filteredProblems.some((p) => p.id === selectedProblemId)) {
      setSelectedProblemId(filteredProblems[0].id);
    }
  }, [filteredProblems, selectedProblemId]);

  const selectedProblem = useMemo(
    () => problems.find((p) => p.id === selectedProblemId) || filteredProblems[0] || problems[0] || null,
    [problems, filteredProblems, selectedProblemId]
  );

  // Countdown tick only when timed & active & not finished/closed
  useEffect(() => {
    if (
      !activeBattle ||
      activeBattle.status !== 'active' ||
      activeBattle.isUntimed ||
      activeBattle.durationSec <= 0
    ) {
      return;
    }
    const id = window.setInterval(() => setRemainingSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [activeBattle]);

  // Persist code draft safely across reloads / navigation
  useEffect(() => {
    if (activeBattle && code) {
      saveDraft(activeBattle.id, language, code);
    }
  }, [activeBattle, language, code]);

  const enterMatch = (bat: CodingBattleItem, targetLang?: ProgrammingLanguage) => {
    const nextLang = targetLang || (bat.language as ProgrammingLanguage) || 'python';
    setActiveBattle(bat);
    setLanguage(nextLang);
    const saved = loadDraft(bat.id, nextLang);
    const starter =
      bat.problem.starterCode[nextLang] ||
      LANGUAGE_MAP[nextLang]?.defaultTemplate ||
      bat.problem.starterCode.python ||
      '';
    setCode(saved ?? starter);
    setRemainingSec(bat.durationSec);
    setSampleResult(null);
    setLastSub(null);
    setConfirmResetOpen(false);
    setConfirmCloseOpen(false);
    setErrorMsg(null);
    setStatusMsg(null);
  };

  const confirmAndStartMatch = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setConfirmStartOpen(false);
    try {
      const bat = await apiClient.createBattle({
        problemId: selectedProblem?.id || selectedProblemId,
        language,
        opponentType,
        durationSec: timedMode ? durationPreset : 0,
      });
      enterMatch(bat, language);
      onRefreshNotifications?.();
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create battle.');
    }
  };

  const joinMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteJoinCode.trim()) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const bat = await apiClient.joinBattle(inviteJoinCode.trim());
      enterMatch(bat, (bat.language as ProgrammingLanguage) || 'python');
      setInviteJoinCode('');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invite code not found or room closed.');
    }
  };

  const handleLanguageChangeInMatch = (nextLang: ProgrammingLanguage) => {
    setLanguage(nextLang);
    if (!activeBattle) return;
    const saved = loadDraft(activeBattle.id, nextLang);
    const starter =
      activeBattle.problem.starterCode[nextLang] ||
      LANGUAGE_MAP[nextLang]?.defaultTemplate ||
      '';
    setCode(saved ?? starter);
    setSampleResult(null);
  };

  const handleResetStarter = () => {
    if (!activeBattle) return;
    const starter =
      activeBattle.problem.starterCode[language] ||
      LANGUAGE_MAP[language]?.defaultTemplate ||
      activeBattle.problem.starterCode.python ||
      '';
    clearDraft(activeBattle.id, language);
    setCode(starter);
    setConfirmResetOpen(false);
    setStatusMsg('Editor reset to clean starter template.');
  };

  const runSampleTests = async () => {
    if (!activeBattle || !code.trim()) return;
    setRunningSample(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.runBattleSample(activeBattle.id, {
        code,
        language,
        customInput,
        useSampleTests: true,
      });
      setSampleResult(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sample execution failed.');
    } finally {
      setRunningSample(false);
    }
  };

  const submitCode = async () => {
    if (!activeBattle || !code.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.submitBattle(activeBattle.id, { code, language });
      setLastSub(res.submission);
      setActiveBattle(res.battle);
      onRefreshNotifications?.();
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const refreshActiveRoom = async () => {
    if (!activeBattle) return;
    try {
      const listRes = await apiClient.listBattles();
      const updated = listRes.battles.find((b) => b.id === activeBattle.id);
      if (updated) setActiveBattle(updated);
      setPracticeHistory(listRes.practiceHistory || []);
      setMultiplayerHistory(listRes.multiplayerHistory || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not refresh room state.');
    }
  };

  const handleToggleReady = async () => {
    if (!activeBattle) return;
    setErrorMsg(null);
    try {
      const updated = await apiClient.toggleBattleReady(activeBattle.id);
      setActiveBattle(updated);
      setStatusMsg('Readiness status updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update readiness.');
    }
  };

  const handleLeaveRoom = async () => {
    if (!activeBattle) return;
    try {
      await apiClient.leaveBattleRoom(activeBattle.id);
      setActiveBattle(null);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not leave room.');
    }
  };

  const handleCloseRoom = async () => {
    if (!activeBattle) return;
    try {
      const closed = await apiClient.closeBattleRoom(activeBattle.id);
      setActiveBattle(closed);
      setConfirmCloseOpen(false);
      setStatusMsg('Room closed permanently.');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Only the creator can close this room.');
    }
  };

  const handleCopyInvite = async (codeText: string) => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setStatusMsg(`Invite code: ${codeText}`);
    }
  };

  const handleRetrySameChallenge = async () => {
    if (!activeBattle) return;
    try {
      const fresh = await apiClient.createBattle({
        problemId: activeBattle.problem.id,
        language,
        opponentType: activeBattle.opponentType,
        durationSec: activeBattle.durationSec,
      });
      enterMatch(fresh, language);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start rematch.');
    }
  };

  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {!openingDone ? (
        <FeatureOpeningScene
          scope="coding_battles"
          reducedMotion={reducedMotion}
          onComplete={() => setOpeningDone(true)}
        />
      ) : (
        <MiniStudioHeader3D
          kind="battle"
          kicker="PRACTICE & BENCHMARKING"
          title="Coding Battles & Timed Practice"
          subtitle="Solve algorithmic challenges in timed or untimed sessions against an explicit AI practice baseline or an invite-only multiplayer room."
          reducedMotion={reducedMotion}
        />
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {errorMsg}
          </span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-800 hover:bg-red-100"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </button>
        </div>
      )}

      {statusMsg && (
        <div className="rounded-2xl border border-[#DC415F]/30 bg-[#DC415F]/8 px-4 py-2 text-xs font-semibold text-[#B82E49] dark:text-[#F5B0BE]">
          {statusMsg}
        </div>
      )}

      {!activeBattle ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* SETUP PANEL */}
            <div className="space-y-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xs lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#DC415F]">
                    STEP 01 · MATCH CONFIGURATION
                  </div>
                  <h2 className="mt-0.5 flex items-center gap-2 text-lg font-extrabold text-[var(--ink-primary)]">
                    <Swords className="h-5 w-5 text-[#DC415F]" /> Configure Coding Challenge
                  </h2>
                </div>
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1 font-mono text-[11px] font-semibold text-[var(--ink-secondary)]">
                  {filteredProblems.length} Challenges
                </span>
              </div>

              {/* Opponent mode */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  data-testid="battle-mode-ai"
                  onClick={() => setOpponentType('ai_practice')}
                  className={`rounded-2xl border p-3.5 text-left transition-colors ${
                    opponentType === 'ai_practice'
                      ? 'border-[#DC415F] bg-[#DC415F]/[0.07]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[#DC415F]/40'
                  }`}
                >
                  <div className="text-xs font-extrabold text-[var(--ink-primary)]">
                    Practice vs AI Challenger
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                    Simulated benchmark opponent. Clearly labelled as AI practice, never a real candidate.
                  </div>
                </button>
                <button
                  type="button"
                  data-testid="battle-mode-invite"
                  onClick={() => setOpponentType('open_invite')}
                  className={`rounded-2xl border p-3.5 text-left transition-colors ${
                    opponentType === 'open_invite'
                      ? 'border-[#DC415F] bg-[#DC415F]/[0.07]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[#DC415F]/40'
                  }`}
                >
                  <div className="text-xs font-extrabold text-[var(--ink-primary)]">
                    Human Open Invite Room
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                    Share an invite code, track participant readiness, and compare final scores only.
                  </div>
                </button>
              </div>

              {/* Beginner-friendly primary selectors: Language, Challenge & Session Pace */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--ink-secondary)]">
                    Challenge Topic
                  </label>
                  <select
                    value={topicFilter}
                    onChange={(e) => setTopicFilter(e.target.value)}
                    aria-label="Filter by topic"
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    {topics.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp === 'all' ? 'All Topics' : tp}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[var(--ink-secondary)]">
                    Programming Language
                  </label>
                  <LanguageSelector
                    value={language}
                    onChange={setLanguage}
                    runtimeCatalog={runtimeCatalog}
                    compact
                  />
                </div>
              </div>

              {/* Challenge Picker */}
              <div>
                <label className="mb-1.5 block text-[11px] font-bold text-[var(--ink-secondary)]">
                  Select Challenge
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {filteredProblems.map((p) => {
                    const active = selectedProblem?.id === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        data-testid={`battle-problem-${p.id}`}
                        onClick={() => setSelectedProblemId(p.id)}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#DC415F] bg-[#DC415F]/[0.06]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[#DC415F]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--ink-primary)]">{p.title}</span>
                          <span className="rounded-md bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#DC415F]">
                            {p.difficulty}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-[var(--ink-secondary)]">
                          {p.topic || 'Algorithms'} · {p.testCases.length} tests
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Timed vs Untimed & Advanced Settings disclosure */}
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[#DC415F]" />
                    <span className="text-xs font-bold text-[var(--ink-primary)]">Session Timing</span>
                  </div>
                  <div className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      data-testid="battle-timing-timed"
                      onClick={() => setTimedMode(true)}
                      className={`rounded-lg px-2.5 py-1 ${
                        timedMode ? 'bg-[#DC415F] text-white' : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      Timed
                    </button>
                    <button
                      type="button"
                      data-testid="battle-timing-untimed"
                      onClick={() => setTimedMode(false)}
                      className={`rounded-lg px-2.5 py-1 ${
                        !timedMode ? 'bg-[#DC415F] text-white' : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      Untimed Practice
                    </button>
                  </div>
                </div>

                {timedMode ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[300, 600, 900, 1800].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setDurationPreset(sec)}
                        className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold ${
                          durationPreset === sec
                            ? 'border-[#DC415F] bg-[#DC415F]/10 text-[#DC415F]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                        }`}
                      >
                        {sec / 60} min
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-[var(--ink-secondary)]">
                    No countdown pressure. Score is based strictly on test accuracy (speed bonus disabled).
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => setShowAdvancedSetup((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#DC415F]"
                >
                  {showAdvancedSetup ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {showAdvancedSetup ? 'Hide Difficulty & Scoring Rules' : 'Advanced Filters & Scoring Rules'}
                </button>

                {showAdvancedSetup && (
                  <div className="space-y-2 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
                    <div>
                      <span className="mb-1 block text-[11px] font-bold text-[var(--ink-secondary)]">
                        Difficulty Filter
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {['all', 'beginner', 'intermediate', 'advanced'].map((diff) => (
                          <button
                            key={diff}
                            type="button"
                            onClick={() => setDifficultyFilter(diff)}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold capitalize ${
                              difficultyFilter === diff
                                ? 'border-[#DC415F] bg-[#DC415F] text-white'
                                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                            }`}
                          >
                            {diff}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                      Evaluation rule: up to 100 pts for passing test cases; timed all-pass submissions earn up to +25 speed bonus pts based on remaining time.
                    </p>
                  </div>
                )}
              </div>

              {/* Start Confirmation Flow */}
              {!confirmStartOpen ? (
                <button
                  type="button"
                  data-testid="battle-prepare-start"
                  onClick={() => setConfirmStartOpen(true)}
                  disabled={!selectedProblem}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#DC415F] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#B82E49] disabled:opacity-50"
                >
                  <Play className="h-4 w-4" /> Review &amp; Start Match
                </button>
              ) : (
                <div
                  data-testid="battle-confirm-panel"
                  className="space-y-2.5 rounded-2xl border border-[#DC415F]/50 bg-[#DC415F]/[0.05] p-4"
                >
                  <div className="text-xs font-extrabold text-[var(--ink-primary)]">
                    Confirm Match Setup
                  </div>
                  <div className="text-[11px] text-[var(--ink-secondary)]">
                    Challenge: <strong className="text-[var(--ink-primary)]">{selectedProblem?.title}</strong> · Mode:{' '}
                    <strong className="text-[var(--ink-primary)]">
                      {opponentType === 'ai_practice' ? 'AI Practice' : 'Open Invite Room'}
                    </strong>{' '}
                    · Language: <strong className="text-[var(--ink-primary)]">{language}</strong> · Timer:{' '}
                    <strong className="text-[var(--ink-primary)]">
                      {timedMode ? `${durationPreset / 60} min` : 'Untimed'}
                    </strong>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="battle-confirm-start-btn"
                      onClick={() => void confirmAndStartMatch()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-bold text-white hover:bg-[#B82E49]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirm &amp; Enter Workspace
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmStartOpen(false)}
                      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-secondary)]"
                    >
                      Adjust Settings
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: SELECTED CHALLENGE BRIEF + JOIN ROOM */}
            <div className="space-y-5 lg:col-span-5">
              {selectedProblem && (
                <div className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#DC415F]">
                      PROBLEM BRIEF · {selectedProblem.topic || 'Algorithms'}
                    </span>
                    <span className="rounded-full border border-[var(--border-hairline)] px-2.5 py-0.5 font-mono text-[10px] uppercase text-[var(--ink-secondary)]">
                      {selectedProblem.difficulty}
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-[var(--ink-primary)]">
                    {selectedProblem.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                    {selectedProblem.description}
                  </p>

                  {selectedProblem.examples && selectedProblem.examples.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="font-mono text-[10px] font-bold uppercase text-[var(--ink-secondary)]">
                        Examples
                      </div>
                      {selectedProblem.examples.map((ex, i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 font-mono text-[11px]"
                        >
                          <div>In: {ex.input}</div>
                          <div className="font-bold text-[#DC415F]">Out: {ex.output}</div>
                          {ex.note && <div className="mt-0.5 text-[10px] text-[var(--ink-secondary)]">{ex.note}</div>}
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedProblem.constraints && selectedProblem.constraints.length > 0 && (
                    <div>
                      <div className="font-mono text-[10px] font-bold uppercase text-[var(--ink-secondary)]">
                        Constraints &amp; Rules
                      </div>
                      <ul className="mt-1 space-y-1 text-[11px] text-[var(--ink-secondary)]">
                        {selectedProblem.constraints.map((c, idx) => (
                          <li key={idx}>• {c}</li>
                        ))}
                        {selectedProblem.rules?.map((r, idx) => (
                          <li key={`rule-${idx}`}>• {r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Join Open Invite Room */}
              <div className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xs">
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink-primary)]">
                  <Users className="h-4 w-4 text-[#DC415F]" /> Join Open Invite Room
                </h3>
                <form onSubmit={joinMatch} className="flex gap-2">
                  <input
                    value={inviteJoinCode}
                    onChange={(e) => setInviteJoinCode(e.target.value)}
                    placeholder="Enter 6-char invite code..."
                    aria-label="Invite code"
                    className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs uppercase text-[var(--ink-primary)]"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#1D1E23] px-4 py-2 text-xs font-bold text-white hover:bg-[#DC415F]"
                  >
                    Join Room
                  </button>
                </form>
              </div>
            </div>
          </div>

          {/* SEPARATED HISTORY & LEADERBOARD */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xs lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[var(--ink-primary)]">Battle History</h3>
                <div className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setHistoryTab('practice')}
                    className={`rounded-lg px-3 py-1 ${
                      historyTab === 'practice' ? 'bg-[#DC415F] text-white' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    AI Practice ({practiceHistory.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryTab('multiplayer')}
                    className={`rounded-lg px-3 py-1 ${
                      historyTab === 'multiplayer' ? 'bg-[#DC415F] text-white' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    Multiplayer Rooms ({multiplayerHistory.length})
                  </button>
                </div>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {(historyTab === 'practice' ? practiceHistory : multiplayerHistory).map((bat) => (
                  <div
                    key={bat.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold text-[var(--ink-primary)]">{bat.title}</div>
                      <div className="font-mono text-[10px] text-[var(--ink-secondary)]">
                        {bat.language} · {bat.difficulty} · {bat.isUntimed ? 'Untimed' : `${Math.round(bat.durationSec / 60)}m`} · Code: {bat.inviteCode} · Status: {bat.status}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => enterMatch(bat)}
                      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-bold text-[#DC415F] hover:border-[#DC415F]"
                    >
                      {bat.status === 'active' ? 'Resume' : 'Review'}
                    </button>
                  </div>
                ))}
                {(historyTab === 'practice' ? practiceHistory : multiplayerHistory).length === 0 && (
                  <p className="py-4 text-center text-xs text-[var(--ink-secondary)]">
                    No {historyTab === 'practice' ? 'AI practice' : 'open invite multiplayer'} matches recorded yet.
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xs lg:col-span-5">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-[var(--ink-primary)]">
                <Trophy className="h-4 w-4 text-[#DC415F]" /> Persistent Participant Standings
              </h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {leaderboard.map((row, idx) => (
                  <div
                    key={row.participantName}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  >
                    <span>
                      <strong className="text-[#DC415F]">#{idx + 1}</strong> {row.participantName} ({row.matches} runs)
                    </span>
                    <span className="font-mono font-bold text-[var(--ink-primary)]">
                      {row.totalScore} pts (best {row.bestScore})
                    </span>
                  </div>
                ))}
                {leaderboard.length === 0 && (
                  <p className="py-4 text-center text-xs text-[var(--ink-secondary)]">
                    Complete a match submission to record verified standings.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ACTIVE WORKSPACE & RESULTS */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-2xs">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#DC415F]">
                  {activeBattle.opponentLabel}
                </span>
                <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--ink-secondary)]">
                  {activeBattle.status}
                </span>
                {activeBattle.opponentType === 'open_invite' && (
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite(activeBattle.inviteCode)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#DC415F]/40 bg-[#DC415F]/8 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#DC415F]"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedCode ? 'Copied' : `Invite: ${activeBattle.inviteCode}`}
                  </button>
                )}
              </div>
              <h2 className="mt-1 truncate text-base font-extrabold text-[var(--ink-primary)]">
                {activeBattle.problem.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#DC415F]/30 bg-[#DC415F]/8 px-3 py-1.5 font-mono text-sm font-black text-[#DC415F]">
                <Clock className="h-4 w-4" />
                {activeBattle.isUntimed ? 'UNTIMED' : `${mm}:${ss}`}
              </div>
              <button
                type="button"
                onClick={() => void refreshActiveRoom()}
                title="Refresh room status"
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 text-xs text-[var(--ink-secondary)] hover:border-[#DC415F]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              {activeBattle.opponentType === 'open_invite' && activeBattle.status === 'active' && (
                <button
                  type="button"
                  onClick={() => void handleToggleReady()}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-bold text-[var(--ink-primary)] hover:border-[#DC415F]"
                >
                  Toggle Ready
                </button>
              )}
              {activeBattle.canClose && activeBattle.status !== 'closed' && (
                <button
                  type="button"
                  onClick={() => setConfirmCloseOpen(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800 hover:bg-red-100"
                >
                  <ShieldAlert className="h-3.5 w-3.5" /> Close Room
                </button>
              )}
              {!activeBattle.canClose && activeBattle.opponentType === 'open_invite' && (
                <button
                  type="button"
                  onClick={() => void handleLeaveRoom()}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-bold text-[var(--ink-secondary)]"
                >
                  <DoorOpen className="h-3.5 w-3.5" /> Leave Room
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveBattle(null)}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-bold text-[var(--ink-primary)]"
              >
                All Battles
              </button>
            </div>
          </div>

          {confirmCloseOpen && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-950">
              <span>Closing this room prevents further submissions for all invited participants.</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleCloseRoom()}
                  className="rounded-lg bg-red-600 px-3 py-1.5 font-bold text-white hover:bg-red-700"
                >
                  Confirm Close Room
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCloseOpen(false)}
                  className="rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* LEFT: Problem, Examples, Room Readiness & Final Standings */}
            <div className="space-y-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-5">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#DC415F]">
                  SPECIFICATION · {activeBattle.problem.topic || 'Algorithms'}
                </span>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-primary)]">
                  {activeBattle.problem.description}
                </p>
              </div>

              {activeBattle.problem.examples && activeBattle.problem.examples.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-mono text-[10px] font-bold uppercase text-[var(--ink-secondary)]">
                    Sample Test Cases
                  </div>
                  {activeBattle.problem.examples.map((ex, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 font-mono text-[11px]"
                    >
                      <div>Input: {ex.input}</div>
                      <div className="font-bold text-[#DC415F]">Expected: {ex.output}</div>
                    </div>
                  ))}
                </div>
              )}

              {activeBattle.problem.constraints && activeBattle.problem.constraints.length > 0 && (
                <div className="space-y-1 border-t border-[var(--border-hairline)] pt-2.5 text-[11px] text-[var(--ink-secondary)]">
                  <div className="font-mono text-[10px] font-bold uppercase">Constraints</div>
                  {activeBattle.problem.constraints.map((c, idx) => (
                    <div key={idx}>• {c}</div>
                  ))}
                </div>
              )}

              {/* Room Roster / Readiness */}
              <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-2.5">
                <div className="font-mono text-[10px] font-bold uppercase text-[var(--ink-secondary)]">
                  Participants ({activeBattle.participants.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeBattle.participants.map((p, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)]"
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          p.isAi ? 'bg-slate-400' : p.ready ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      {p.name}
                      <span className="font-mono text-[9px] uppercase text-[var(--ink-secondary)]">
                        {p.isAi ? 'AI' : p.ready ? 'Ready' : 'Joined'}
                      </span>
                    </span>
                  ))}
                </div>
                <p className="text-[10px] text-[var(--ink-secondary)]">
                  Code privacy: participant drafts remain private; only evaluated scores and pass counts are shared.
                </p>
              </div>

              {/* Match Submissions */}
              <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
                <div className="font-mono text-[10px] font-bold uppercase text-[var(--ink-secondary)]">
                  Evaluated Submissions ({activeBattle.submissions.length})
                </div>
                {activeBattle.submissions.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  >
                    <span className="font-bold text-[var(--ink-primary)]">
                      {s.participantName} {s.isAi && <em className="font-normal opacity-65">(AI Benchmark)</em>}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#DC415F]">
                      {s.passedCount}/{s.totalCount} tests · {s.score} pts
                    </span>
                  </div>
                ))}
                {activeBattle.submissions.length === 0 && (
                  <p className="text-[11px] text-[var(--ink-secondary)]">
                    Run Sample Tests locally first, then Submit Solution when ready.
                  </p>
                )}
              </div>
            </div>

            {/* RIGHT: Editor, Run Sample, Custom Input, Submit & Review */}
            <div className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-[180px] flex-1">
                  <LanguageSelector
                    value={language}
                    onChange={handleLanguageChangeInMatch}
                    runtimeCatalog={runtimeCatalog}
                    compact
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCustomInput((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#DC415F]"
                  >
                    <Terminal className="h-3.5 w-3.5" /> Stdin
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[#DC415F]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset
                  </button>
                </div>
              </div>

              {confirmResetOpen && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
                  <span>Discard current edits and restore starter code for {language}?</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleResetStarter}
                      className="rounded-lg bg-amber-700 px-2.5 py-1 font-bold text-white"
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetOpen(false)}
                      className="rounded-lg border border-amber-400 bg-white px-2.5 py-1 font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {showCustomInput && (
                <div className="space-y-1 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                  <label className="block font-mono text-[10px] font-bold uppercase text-[var(--ink-secondary)]">
                    Custom Input (stdin lines)
                  </label>
                  <textarea
                    rows={2}
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder="Optional lines passed to input() during sample run..."
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--ink-primary)]"
                  />
                </div>
              )}

              <CodeEditorPane
                language={language}
                code={code}
                onChange={setCode}
                themeMode={themeMode}
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="battle-run-samples"
                  onClick={() => void runSampleTests()}
                  disabled={runningSample || !code.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs font-bold text-[var(--ink-primary)] hover:border-[#DC415F] disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5 text-[#DC415F]" />
                  {runningSample ? 'Running Sample Tests...' : 'Run Sample Tests'}
                </button>

                <button
                  type="button"
                  data-testid="battle-submit-solution"
                  onClick={() => void submitCode()}
                  disabled={submitting || activeBattle.status === 'closed' || !code.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#B82E49] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submitting ? 'Evaluating Submission...' : 'Submit Final Solution'}
                </button>
              </div>

              {/* Sample Test Output */}
              {sampleResult && (
                <div
                  data-testid="battle-sample-results"
                  className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                    <span className="text-[var(--ink-primary)]">
                      Sample Run: {sampleResult.passedCount}/{sampleResult.totalCount} Passed
                    </span>
                    <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                      {Math.round(sampleResult.executionTimeMs || 0)} ms
                    </span>
                  </div>
                  {sampleResult.error?.message && (
                    <div className="rounded-lg bg-red-50 px-2.5 py-1.5 font-mono text-[11px] text-red-800">
                      Error{sampleResult.error.line ? ` (line ${sampleResult.error.line})` : ''}:{' '}
                      {sampleResult.error.message}
                    </div>
                  )}
                  {sampleResult.stdout.length > 0 && (
                    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--ink-secondary)]">
                      stdout: {sampleResult.stdout.filter((x) => !x.startsWith('__GC_TC__')).join('\n') || '(none)'}
                    </div>
                  )}
                  <div className="space-y-1">
                    {sampleResult.testResults.map((t, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 font-mono text-[11px]">
                        <span className={`inline-flex items-center gap-1 ${t.passed ? 'text-emerald-700' : 'text-red-700'}`}>
                          {t.passed ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                          {t.label}
                        </span>
                        <span className="truncate text-[var(--ink-secondary)]">
                          got {t.actual} (exp {t.expected})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Final Submission Results & Review Actions */}
              {lastSub && (
                <div
                  data-testid="battle-submission-results"
                  className="space-y-3 rounded-2xl border border-[#DC415F]/35 bg-[#DC415F]/[0.04] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-extrabold text-[var(--ink-primary)]">
                      Submission Evaluated: {lastSub.passedCount}/{lastSub.totalCount} Tests Passed
                    </div>
                    <span className="rounded-full bg-[#DC415F] px-3 py-1 font-mono text-xs font-black text-white">
                      {lastSub.score} pts
                    </span>
                  </div>

                  {lastSub.scoreBreakdown && (
                    <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 text-center font-mono text-[10px]">
                      <div>
                        <div className="text-[var(--ink-secondary)]">ACCURACY</div>
                        <div className="font-bold text-[var(--ink-primary)]">{lastSub.scoreBreakdown.accuracyPoints} pts</div>
                      </div>
                      <div>
                        <div className="text-[var(--ink-secondary)]">SPEED BONUS</div>
                        <div className="font-bold text-[#DC415F]">
                          {lastSub.scoreBreakdown.isUntimed ? '0 (Untimed)' : `+${lastSub.scoreBreakdown.speedBonus}`}
                        </div>
                      </div>
                      <div>
                        <div className="text-[var(--ink-secondary)]">ELAPSED</div>
                        <div className="font-bold text-[var(--ink-primary)]">{lastSub.scoreBreakdown.elapsedSec}s</div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    {lastSub.testResults.map((t, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 font-mono text-[11px]">
                        <span className={t.passed ? 'text-emerald-700' : 'text-red-700'}>
                          {t.passed ? 'PASS' : 'FAIL'} · {t.label}
                        </span>
                        <span className="truncate text-[var(--ink-secondary)]">
                          actual={t.actual} | expected={t.expected}
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="text-[11px] text-[var(--ink-secondary)]">
                    {lastSub.passedCount === lastSub.totalCount
                      ? 'All test cases passed cleanly. Try inspecting execution frames in Code Tracer or tackling a harder problem.'
                      : 'Some test cases did not match expected output. Review failed cases above, test custom cases, or trace line-by-line.'}
                  </p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleRetrySameChallenge()}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-bold text-[var(--ink-primary)] hover:border-[#DC415F]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Retry Challenge
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveBattle(null)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-bold text-[var(--ink-primary)] hover:border-[#DC415F]"
                    >
                      New Challenge <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    {onOpenTracer && (
                      <button
                        type="button"
                        onClick={() => onOpenTracer(code, language)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#DC415F]/40 bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-bold text-[#DC415F]"
                      >
                        <Cpu className="h-3.5 w-3.5" /> Inspect in Code Tracer
                      </button>
                    )}
                    {onOpenRoadmaps && (
                      <button
                        type="button"
                        onClick={onOpenRoadmaps}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-bold text-[var(--ink-primary)]"
                      >
                        <Route className="h-3.5 w-3.5" /> Related Roadmaps
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
