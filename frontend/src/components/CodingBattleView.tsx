import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Play, Plus, Swords, Trophy, Users } from 'lucide-react';
import type { ProgrammingLanguage } from '@shared/types';
import { LANGUAGE_MAP } from '@shared/languages';
import {
  apiClient,
  type BattleProblem,
  type BattleSubmissionResult,
  type CodingBattleItem,
  type RuntimeLanguageInfo,
} from '../services/api';
import { CodeEditorPane } from './CodeEditorPane';
import { LanguageSelector } from './LanguageSelector';
import { MiniStudioHeader3D } from './scene3d/AnimeStudioScenes';

interface Props {
  reducedMotion: boolean;
  themeMode: 'light' | 'dark';
  onRefreshNotifications?: () => void;
}

export const CodingBattleView: React.FC<Props> = ({
  reducedMotion,
  themeMode,
  onRefreshNotifications,
}) => {
  const [problems, setProblems] = useState<BattleProblem[]>([]);
  const [battles, setBattles] = useState<CodingBattleItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<
    Array<{ participantName: string; totalScore: number; matches: number; bestScore: number }>
  >([]);
  const [selectedProblemId, setSelectedProblemId] = useState('battle-two-sum');
  const [opponentType, setOpponentType] = useState<'ai_practice' | 'open_invite'>('ai_practice');
  const [language, setLanguage] = useState<ProgrammingLanguage>('python');
  const [runtimeCatalog, setRuntimeCatalog] = useState<RuntimeLanguageInfo[]>([]);
  const [inviteJoinCode, setInviteJoinCode] = useState('');
  const [activeBattle, setActiveBattle] = useState<CodingBattleItem | null>(null);
  const [code, setCode] = useState('');
  const [remainingSec, setRemainingSec] = useState(600);
  const [submitting, setSubmitting] = useState(false);
  const [lastSub, setLastSub] = useState<BattleSubmissionResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [pRes, bRes, lRes] = await Promise.all([
        apiClient.getBattleProblems(),
        apiClient.listBattles(),
        apiClient.getPlaygroundLanguages().catch(() => ({ languages: [] })),
      ]);
      setProblems(pRes.problems);
      setBattles(bRes.battles);
      setLeaderboard(bRes.leaderboard);
      if (lRes.languages?.length) setRuntimeCatalog(lRes.languages);
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    if (!activeBattle || activeBattle.status === 'completed') return;
    const id = window.setInterval(() => setRemainingSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [activeBattle]);

  const startMatch = async () => {
    setErrorMsg(null);
    setLastSub(null);
    try {
      const bat = await apiClient.createBattle({
        problemId: selectedProblemId,
        language,
        opponentType,
        durationSec: 600,
      });
      setActiveBattle(bat);
      setCode(bat.problem.starterCode[language] || LANGUAGE_MAP[language]?.defaultTemplate || bat.problem.starterCode.python || '');
      setRemainingSec(bat.durationSec);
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
    try {
      const bat = await apiClient.joinBattle(inviteJoinCode.trim());
      setActiveBattle(bat);
      const nextLang = (bat.language as ProgrammingLanguage) || 'python';
      setLanguage(nextLang);
      setCode(bat.problem.starterCode[bat.language] || LANGUAGE_MAP[nextLang]?.defaultTemplate || bat.problem.starterCode.python || '');
      setRemainingSec(bat.durationSec);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invite code not found.');
    }
  };

  const submitCode = async () => {
    if (!activeBattle) return;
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

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <MiniStudioHeader3D
        kind="battle"
        kicker="TIMED EVALUATION ARENA"
        title="Coding Battle Arena"
        subtitle="Compete against deterministic server-evaluated test harnesses via Open Invite Matches or AI Practice opponents."
        reducedMotion={reducedMotion}
      />

      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
          <div className="text-xs font-semibold text-[var(--ink-secondary)]">
            Live Match Setup &amp; Server Leaderboard
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs font-bold text-[#DC415F]">
            {activeBattle ? activeBattle.opponentLabel : 'SANDBOX VERIFIED'}
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D]">
            {errorMsg}
          </div>
        )}

        {!activeBattle ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
              <h2 className="font-display text-base font-bold text-[var(--ink-primary)]">Start a Battle</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <select
                  value={selectedProblemId}
                  onChange={(e) => setSelectedProblemId(e.target.value)}
                  aria-label="Battle problem challenge"
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-primary)]"
                >
                  {problems.length === 0 ? (
                    <option value="">Default Practice Challenge</option>
                  ) : (
                    problems.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.difficulty})
                      </option>
                    ))
                  )}
                </select>

                <select
                  value={opponentType}
                  onChange={(e) => setOpponentType(e.target.value as 'ai_practice' | 'open_invite')}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--ink-primary)]"
                >
                  <option value="ai_practice">AI Practice Challenger (Labeled Practice)</option>
                  <option value="open_invite">Open Invite Match (Share Code)</option>
                </select>

                <LanguageSelector
                  value={language}
                  onChange={setLanguage}
                  runtimeCatalog={runtimeCatalog}
                  allowedCategories={['executable']}
                  ariaLabel="Battle coding language"
                />
              </div>

              <button
                type="button"
                onClick={() => void startMatch()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#B82E49]"
              >
                <Plus className="h-4 w-4" /> Create Battle Match
              </button>

              <form onSubmit={joinMatch} className="flex gap-2 border-t border-[var(--border-hairline)] pt-3">
                <input
                  value={inviteJoinCode}
                  onChange={(e) => setInviteJoinCode(e.target.value)}
                  placeholder="Enter invite code (e.g. A1B2C3)"
                  className="min-w-0 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs uppercase text-[var(--ink-primary)]"
                />
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-[#18181B] px-4 py-2 text-xs font-bold text-white hover:bg-[#DC415F]"
                >
                  <Users className="h-3.5 w-3.5" /> Join Match
                </button>
              </form>
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-2">
                <div className="flex items-center gap-1.5 font-display text-sm font-bold text-[var(--ink-primary)]">
                  <Trophy className="h-4 w-4 text-[#D97706]" /> Leaderboard
                </div>
                {leaderboard.length === 0 ? (
                  <p className="text-xs text-[var(--ink-secondary)]">Complete a battle to rank on the leaderboard.</p>
                ) : (
                  leaderboard.map((row, idx) => (
                    <div
                      key={row.participantName}
                      className="flex items-center justify-between rounded-xl bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
                    >
                      <span className="font-semibold text-[var(--ink-primary)]">
                        #{idx + 1} {row.participantName}
                      </span>
                      <span className="font-bold text-[#DC415F]">{row.totalScore} pts</span>
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-2">
                <div className="flex items-center gap-1.5 font-display text-sm font-bold text-[var(--ink-primary)]">
                  <Swords className="h-4 w-4 text-[#DC415F]" /> Recent Battles
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1.5">
                  {battles.slice(0, 6).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setActiveBattle(b);
                        setCode(b.problem.starterCode[b.language] || b.problem.starterCode.python || '');
                      }}
                      className="flex w-full items-center justify-between rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-left text-xs hover:border-[#DC415F]"
                    >
                      <span className="font-semibold text-[var(--ink-primary)]">{b.title}</span>
                      <span className="font-mono text-[10px] text-[var(--ink-secondary)]">{b.inviteCode}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#DC415F]">
                  {activeBattle.opponentLabel} · Invite Code: <span className="font-mono">{activeBattle.inviteCode}</span>
                </div>
                <h2 className="font-display text-lg font-bold text-[var(--ink-primary)]">
                  {activeBattle.problem.title}
                </h2>
                <p className="text-xs text-[var(--ink-secondary)]">{activeBattle.problem.description}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs font-bold">
                  <Clock className="h-3.5 w-3.5 text-[#D97706]" />
                  {Math.floor(remainingSec / 60)}:{String(remainingSec % 60).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveBattle(null)}
                  className="rounded-xl border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold"
                >
                  Back
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-7 space-y-3">
                <CodeEditorPane
                  code={code}
                  language={language as ProgrammingLanguage}
                  onChange={setCode}
                  themeMode={themeMode}
                  height="300px"
                />
                <button
                  type="button"
                  onClick={() => void submitCode()}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#B82E49] disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5" />
                  {submitting ? 'Evaluating Tests...' : 'Submit Battle Solution'}
                </button>
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-3 text-xs">
                <div className="font-bold text-[var(--ink-primary)]">Match Standings &amp; Test Results</div>
                {lastSub && (
                  <div className="rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] p-3 text-[#065F46]">
                    <div className="font-bold">
                      Your Submission: {lastSub.passedCount}/{lastSub.totalCount} tests · Score {lastSub.score}
                    </div>
                  </div>
                )}
                {activeBattle.submissions.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2"
                  >
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#DC415F]" />
                      {s.participantName}
                    </span>
                    <span className="font-bold text-[#DC415F]">
                      {s.score} pts ({s.passedCount}/{s.totalCount})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
