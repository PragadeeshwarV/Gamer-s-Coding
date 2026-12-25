import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Eraser,
  FolderOpen,
  History,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  apiClient,
  type CodeRevisionItem,
  type PlaygroundRunResult,
  type RuntimeLanguageInfo,
  type SavedProgramItem,
} from '../services/api';
import { LANGUAGE_MAP } from '@shared/languages';
import type { ProgrammingLanguage } from '@shared/types';
import { CodeEditorPane } from './CodeEditorPane';
import { LanguageSelector } from './LanguageSelector';
import { FeatureOpeningScene } from './scene3d/FeatureOpeningScene';

interface Props {
  reducedMotion: boolean;
  themeMode: 'light' | 'dark';
  initialProgramId?: string | null;
  initialCode?: string | null;
  initialLanguage?: string | null;
  onRefreshNotifications?: () => void;
}

export const PlaygroundView: React.FC<Props> = ({
  reducedMotion,
  themeMode,
  initialProgramId,
  initialCode,
  initialLanguage,
  onRefreshNotifications,
}) => {
  const [language, setLanguage] = useState<ProgrammingLanguage>(
    (initialLanguage as ProgrammingLanguage) || 'python'
  );
  const [runtimeCatalog, setRuntimeCatalog] = useState<RuntimeLanguageInfo[]>([]);
  const [title, setTitle] = useState('My Playground Program');
  const [code, setCode] = useState(initialCode || LANGUAGE_MAP.python.defaultTemplate);
  const [customInput, setCustomInput] = useState('Engineer');
  const [testCases, setTestCases] = useState<Array<{ label: string; call: string; expected: string }>>([
    { label: 'Sample check', call: "greet('Engineer')", expected: "'Hello, Engineer!'" },
  ]);
  const [activeProgramId, setActiveProgramId] = useState<string | null>(initialProgramId || null);
  const [programs, setPrograms] = useState<SavedProgramItem[]>([]);
  const [revisions, setRevisions] = useState<CodeRevisionItem[]>([]);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [runResult, setRunResult] = useState<PlaygroundRunResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<'output' | 'saved' | 'history'>('output');
  const [openingDone, setOpeningDone] = useState<boolean>(() => Boolean(reducedMotion));
  const revisionsReqRef = useRef(0);

  const loadRevisions = async (programId?: string | null) => {
    const reqId = ++revisionsReqRef.current;
    try {
      const rRes = await apiClient.listPlaygroundRevisions(programId || undefined);
      if (reqId === revisionsReqRef.current) setRevisions(rRes.revisions);
    } catch (err) {
      if (reqId === revisionsReqRef.current) {
        setRevisions([]);
        setStatusMsg(err instanceof Error ? err.message : 'Could not load revision history.');
      }
    }
  };

  const openProgram = (p: SavedProgramItem) => {
    setActiveProgramId(p.id);
    setTitle(p.title);
    setLanguage((p.language as ProgrammingLanguage) || 'python');
    setCode(p.code);
    setCustomInput(p.customInput || '');
    setTestCases(p.testCases || []);
    setRunResult(null);
    setStatusMsg(`Loaded "${p.title}".`);
    void loadRevisions(p.id);
  };

  const loadSavedAndHistory = async (programId?: string | null, openMatch = false) => {
    try {
      const [pRes, lRes] = await Promise.all([
        apiClient.listPlaygroundPrograms(),
        apiClient.getPlaygroundLanguages().catch(() => ({ languages: [] as RuntimeLanguageInfo[] })),
      ]);
      setPrograms(pRes.programs);
      if (lRes.languages?.length) {
        setRuntimeCatalog(lRes.languages);
      }
      if (openMatch && programId) {
        const match = pRes.programs.find((p) => p.id === programId);
        if (match) openProgram(match);
        else void loadRevisions(null);
      } else {
        await loadRevisions(programId);
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not load saved playground data.');
      void loadRevisions(programId);
    }
  };

  useEffect(() => {
    void loadSavedAndHistory(initialProgramId || null, Boolean(initialProgramId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLanguageChange = (nextLang: ProgrammingLanguage) => {
    setLanguage(nextLang);
    setRunResult(null);
    if (!activeProgramId) {
      setCode(LANGUAGE_MAP[nextLang]?.defaultTemplate || '');
      setTestCases(
        nextLang === 'python'
          ? [{ label: 'Sample check', call: "greet('Mayura')", expected: "'Hello, Mayura!'" }]
          : nextLang === 'javascript'
          ? [{ label: 'Add check', call: 'add(4, 6)', expected: '10' }]
          : nextLang === 'typescript'
          ? [{ label: 'Square check', call: 'square(5)', expected: '25' }]
          : []
      );
    }
  };

  const handleRun = async () => {
    setRunning(true);
    setStatusMsg(null);
    setRightTab('output');
    const programId = activeProgramId;
    try {
      const res = await apiClient.runPlayground({
        programId: programId || undefined,
        title,
        language,
        code,
        customInput,
        testCases: testCases.filter((tc) => tc.call.trim() || tc.expected.trim()),
      });
      setRunResult(res);
      if (res.newlyUnlocked?.length) {
        setStatusMsg(`Unlocked achievement: ${res.newlyUnlocked.join(', ')}!`);
      }
      onRefreshNotifications?.();
      await loadRevisions(programId);
    } catch (err) {
      setRunResult(null);
      setStatusMsg(err instanceof Error ? err.message : 'Execution failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg(null);
    let savedProgramId = activeProgramId;
    try {
      const outText = (runResult?.stdout || []).map(String).join('\n');
      const errText = runResult?.error?.message || '';
      if (activeProgramId) {
        await apiClient.updatePlaygroundProgram(activeProgramId, {
          title,
          language,
          code,
          customInput,
          testCases,
          lastOutput: outText,
          lastError: errText,
        });
        savedProgramId = activeProgramId;
        setStatusMsg(`Saved new revision of "${title}".`);
      } else {
        const created = await apiClient.savePlaygroundProgram({
          title,
          language,
          code,
          customInput,
          testCases,
          lastOutput: outText,
          lastError: errText,
        });
        savedProgramId = created.id;
        setActiveProgramId(created.id);
        setStatusMsg(`Saved "${created.title}" permanently!`);
      }
      onRefreshNotifications?.();
      await loadSavedAndHistory(savedProgramId);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not save program.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProgram = async (programId: string) => {
    try {
      await apiClient.deletePlaygroundProgram(programId);
      if (programId === activeProgramId) {
        setActiveProgramId(null);
        setRunResult(null);
        setStatusMsg('Deleted saved program. Editor contents stay open as unsaved.');
        await loadSavedAndHistory(null);
      } else {
        setStatusMsg('Deleted saved program.');
        await loadSavedAndHistory(activeProgramId);
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not delete saved program.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {!openingDone && (
        <FeatureOpeningScene
          scope="playground"
          reducedMotion={reducedMotion}
          onComplete={() => setOpeningDone(true)}
        />
      )}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
          <div>
            <div className="editorial-kicker text-[#DC415F] dark:text-[#DC415F]">
              17-LANGUAGE ISOLATED SANDBOX
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-[var(--ink-primary)]">
              Code Playground
            </h1>
            <p className="text-xs text-[var(--ink-secondary)]">
              Execute scripts, query SQLite tables, or render HTML/CSS previews with custom stdin, test suites, and persisted revisions.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs font-bold text-[#DC415F] dark:text-[#DC415F]">
            {runResult ? (runResult.success ? 'EXECUTION PASS' : 'HALTED ON ERROR') : 'SANDBOX READY'}
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Program title"
            placeholder="Program title"
            className="min-w-[180px] flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)]"
          />

          <LanguageSelector
            value={language}
            onChange={handleLanguageChange}
            runtimeCatalog={runtimeCatalog}
            ariaLabel="Playground language"
          />

          <button
            type="button"
            onClick={() => void handleRun()}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-bold text-white hover:bg-[#B82E49] disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            {running
              ? 'Running...'
              : LANGUAGE_MAP[language]?.category === 'markup_style'
              ? 'Render Preview'
              : LANGUAGE_MAP[language]?.category === 'query'
              ? 'Run SQL Query'
              : 'Run Code'}
          </button>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DC415F]/40 bg-[var(--bg-muted)] px-3.5 py-2 text-xs font-bold text-[#DC415F] dark:text-[#F5B0BE]"
          >
            <Save className="h-3.5 w-3.5" />
            {activeProgramId ? 'Save Revision' : 'Save Program'}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveProgramId(null);
              setCode(LANGUAGE_MAP[language]?.defaultTemplate || '');
              setRunResult(null);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-xs font-semibold text-[var(--ink-secondary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>

          <button
            type="button"
            onClick={() => {
              setCode('');
              setRunResult(null);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-xs font-semibold text-[var(--ink-secondary)]"
          >
            <Eraser className="h-3.5 w-3.5" /> Clear
          </button>
        </div>

        {statusMsg && (
          <div className="rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] px-3 py-2 text-xs font-semibold text-[#065F46]">
            {statusMsg}
          </div>
        )}

        {(() => {
          const langDef = LANGUAGE_MAP[language];
          const rt = runtimeCatalog.find((r) => r.id === language);
          if (!langDef) return null;
          return (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[11px] text-[var(--ink-secondary)]">
              <span>
                <strong className="text-[var(--ink-primary)]">{langDef.label}</strong> ({langDef.category.replace('_', ' / ')}) — {langDef.summary}
              </span>
              {rt && !rt.executionSupported && (
                <span className="rounded-full bg-[#FFFBEB] px-2.5 py-0.5 font-bold text-[#B45309]">
                  Host Runtime Unavailable ({rt.runtimeLabel}) — Editor &amp; Save Active
                </span>
              )}
            </div>
          );
        })()}

        {/* Split Editor + Output / Saved / Revisions */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-3 min-w-0">
            <CodeEditorPane
              code={code}
              language={language as ProgrammingLanguage}
              onChange={setCode}
              themeMode={themeMode}
              height="330px"
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 space-y-1.5">
                <label className="block text-[11px] font-bold text-[var(--ink-primary)]">
                  Custom Input (stdin lines)
                </label>
                <textarea
                  rows={3}
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  placeholder="Enter stdin input lines..."
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink-primary)]"
                />
              </div>

              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[var(--ink-primary)]">Test Cases</span>
                  <button
                    type="button"
                    onClick={() =>
                      setTestCases((prev) => [...prev, { label: `Case ${prev.length + 1}`, call: '', expected: '' }])
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-bold text-[#DC415F]"
                  >
                    <Plus className="h-3 w-3" /> Add
                  </button>
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1.5">
                  {testCases.map((tc, idx) => (
                    <div key={idx} className="flex items-center gap-1.5 text-[11px]">
                      <input
                        value={tc.call}
                        onChange={(e) =>
                          setTestCases((prev) => prev.map((x, i) => (i === idx ? { ...x, call: e.target.value } : x)))
                        }
                        placeholder="call e.g. add(2,3)"
                        className="w-1/2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 font-mono"
                      />
                      <input
                        value={tc.expected}
                        onChange={(e) =>
                          setTestCases((prev) => prev.map((x, i) => (i === idx ? { ...x, expected: e.target.value } : x)))
                        }
                        placeholder="expected"
                        className="w-1/2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setTestCases((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-red-500 p-1"
                        aria-label="Remove test case"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-3 min-w-0">
            <div className="flex gap-1.5 rounded-xl bg-[var(--bg-muted)] p-1 text-xs font-semibold">
              {([
                ['output', 'Output & Tests'],
                ['saved', `Saved (${programs.length})`],
                ['history', `History (${revisions.length})`],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRightTab(id)}
                  className={`flex-1 rounded-lg px-2 py-1.5 ${
                    rightTab === id ? 'bg-[var(--bg-surface)] text-[#DC415F] shadow-2xs' : 'text-[var(--ink-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {rightTab === 'output' && (
              <motion.div initial={reducedMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3 text-xs">
                {(() => {
                  const evts = (runResult?.trace as { events?: Array<{ webDetail?: { htmlDocument?: string }; sqlDetail?: { tables?: Array<{ name: string; columns: string[]; rows: unknown[][] }> } }> } | undefined)?.events || [];
                  const lastEvt = evts[evts.length - 1];
                  const htmlDoc = lastEvt?.webDetail?.htmlDocument;
                  const sqlTables = lastEvt?.sqlDetail?.tables;

                  return (
                    <>
                      {htmlDoc && (
                        <div className="space-y-1">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                            Sandboxed {language.toUpperCase()} Live Preview
                          </div>
                          <iframe
                            title="Sandboxed Web Preview"
                            sandbox=""
                            srcDoc={htmlDoc}
                            className="h-52 w-full rounded-xl border border-[var(--border-hairline)] bg-white"
                          />
                        </div>
                      )}

                      {sqlTables && sqlTables.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#DC415F]">
                            In-Memory SQLite Practice Database Tables
                          </div>
                          {sqlTables.map((tbl) => (
                            <div key={tbl.name} className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2">
                              <div className="mb-1 text-[11px] font-bold text-[var(--ink-primary)]">{tbl.name}</div>
                              <table className="w-full text-left text-[11px] font-mono">
                                <thead>
                                  <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-secondary)]">
                                    {tbl.columns.map((c) => <th key={c} className="px-2 py-1">{c}</th>)}
                                  </tr>
                                </thead>
                                <tbody>
                                  {tbl.rows.map((row, ri) => (
                                    <tr key={ri} className="border-b border-[var(--border-hairline)]/40">
                                      {row.map((cell, ci) => <td key={ci} className="px-2 py-1">{String(cell)}</td>)}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ))}
                        </div>
                      )}

                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                          Standard Output
                        </div>
                        <pre className="mt-1 max-h-40 overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 font-mono text-xs text-[var(--ink-primary)]">
                          {runResult
                            ? runResult.stdout.length > 0
                              ? runResult.stdout.map(String).join('\n')
                              : '(no stdout)'
                            : 'Click "Run Code" to execute in the sandbox.'}
                        </pre>
                      </div>
                    </>
                  );
                })()}

                {runResult?.error && (
                  <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D] space-y-1">
                    <div className="font-bold">{runResult.error.errorType || 'Execution Error'}</div>
                    <div>{runResult.error.message}</div>
                    {runResult.error.friendlyExplanation && (
                      <div className="text-[11px] opacity-90">{runResult.error.friendlyExplanation}</div>
                    )}
                  </div>
                )}

                {runResult && runResult.testResults.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-[var(--ink-primary)]">
                      Test Results ({runResult.passedCount}/{runResult.totalCount} passed)
                    </div>
                    {runResult.testResults.map((tr, i) => (
                      <div
                        key={i}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 ${
                          tr.passed
                            ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#065F46]'
                            : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#7F1D1D]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                          {tr.passed ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                          {tr.label}
                        </span>
                        <span className="font-mono text-[10px]">
                          got {tr.actual} (exp {tr.expected})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}

            {rightTab === 'saved' && (
              <div className="max-h-96 overflow-y-auto space-y-2">
                {programs.length === 0 ? (
                  <p className="text-xs text-[var(--ink-secondary)]">No saved programs yet.</p>
                ) : (
                  programs.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => openProgram(p)}
                        className="flex flex-1 items-center gap-2 text-left min-w-0"
                      >
                        <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#DC415F]" />
                        <span className="truncate font-semibold text-[var(--ink-primary)]">{p.title}</span>
                        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[10px]">
                          {p.language}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteProgram(p.id)}
                        className="p-1 text-red-500"
                        aria-label={`Delete saved program ${p.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {rightTab === 'history' && (
              <div className="max-h-96 overflow-y-auto space-y-2">
                {revisions.length === 0 ? (
                  <p className="text-xs text-[var(--ink-secondary)]">Run code to record execution history.</p>
                ) : (
                  revisions.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setCode(r.code);
                        setLanguage(r.language as typeof language);
                        setCustomInput(r.customInput);
                        setRunResult(null);
                        setStatusMsg(`Restored revision from ${r.createdAt ? new Date(r.createdAt).toLocaleTimeString() : 'history'}.`);
                      }}
                      className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 text-left text-xs hover:border-[#DC415F]"
                    >
                      <div className="flex items-center justify-between font-semibold text-[var(--ink-primary)]">
                        <span className="inline-flex items-center gap-1.5">
                          <History className="h-3 w-3 text-[#DC415F]" />
                          {r.title}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--ink-secondary)]">{r.language}</span>
                      </div>
                      <div className="mt-1 truncate font-mono text-[10px] text-[var(--ink-secondary)]">
                        {r.errorText ? `Error: ${r.errorText}` : r.outputText || '(run recorded)'}
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
