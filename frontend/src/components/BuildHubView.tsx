import React, { useCallback, useEffect, useState } from 'react';
import {
  Database,
  FileSearch,
  GitBranch,
  Hammer,
  Layers,
  Play,
  Plus,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import {
  apiClient,
  type BuildProjectItem,
  type RagDocumentItem,
  type RagQueryResponse,
  type SqliteSandboxResponse,
} from '../services/api';
import { PlaygroundView } from './PlaygroundView';
import { BuildRagPipeline3D } from './scene3d/AnimeStudioScenes';

export type BuildTabId = 'playground' | 'database' | 'system_design' | 'git_sim' | 'rag_studio' | 'projects';

interface Props {
  reducedMotion: boolean;
  themeMode: 'light' | 'dark';
  initialTab?: BuildTabId;
  initialProgramId?: string | null;
  initialCode?: string | null;
  initialLanguage?: string | null;
  onRefreshNotifications?: () => void;
}

interface ArchNode {
  id: string;
  label: string;
  tier: string;
  healthy: boolean;
}

interface SimCommit {
  sha: string;
  branch: string;
  message: string;
  parent: string | null;
}

const DEFAULT_SQL_SETUP = `CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, role TEXT);
CREATE TABLE submissions (id INTEGER PRIMARY KEY, user_id INTEGER, score INTEGER);
INSERT INTO users VALUES (1, 'Aditi', 'backend'), (2, 'Rohan', 'ai_ml');
INSERT INTO submissions VALUES (1, 1, 94), (2, 2, 88);`;

const DEFAULT_SQL_QUERY = `SELECT u.name, u.role, s.score
FROM users u
JOIN submissions s ON u.id = s.user_id
ORDER BY s.score DESC;`;

export const BuildHubView: React.FC<Props> = ({
  reducedMotion,
  themeMode,
  initialTab = 'playground',
  initialProgramId,
  initialCode,
  initialLanguage,
  onRefreshNotifications,
}) => {
  const [tab, setTab] = useState<BuildTabId>(initialTab);

  // Saved Build Projects
  const [projects, setProjects] = useState<BuildProjectItem[]>([]);
  const [projTitle, setProjTitle] = useState('');
  const [projSummary, setProjSummary] = useState('');
  const [projMsg, setProjMsg] = useState<string | null>(null);

  // Database SQLite Sandbox
  const [setupSql, setSetupSql] = useState(DEFAULT_SQL_SETUP);
  const [querySql, setQuerySql] = useState(DEFAULT_SQL_QUERY);
  const [sqlResult, setSqlResult] = useState<SqliteSandboxResponse | null>(null);
  const [runningSql, setRunningSql] = useState(false);

  // System Design & Failure Simulator
  const [nodes, setNodes] = useState<ArchNode[]>([
    { id: 'edge', label: 'Reverse Proxy / TLS', tier: 'Ingress', healthy: true },
    { id: 'api', label: 'FastAPI Worker Pool', tier: 'Compute', healthy: true },
    { id: 'cache', label: 'LRU Memory Cache', tier: 'Cache', healthy: true },
    { id: 'db', label: 'Primary PostgreSQL', tier: 'Storage', healthy: true },
  ]);

  // Educational Git DAG Simulator (safe in-browser sandbox)
  const [branches, setBranches] = useState<Record<string, string>>({ main: 'c101' });
  const [currentBranch, setCurrentBranch] = useState('main');
  const [stagedFile, setStagedFile] = useState('app.py');
  const [commitMsg, setCommitMsg] = useState('feat: add health endpoint');
  const [newBranchName, setNewBranchName] = useState('feature/auth');
  const [commits, setCommits] = useState<SimCommit[]>([
    { sha: 'c100', branch: 'main', message: 'init repository', parent: null },
    { sha: 'c101', branch: 'main', message: 'setup workspace layout', parent: 'c100' },
  ]);

  // RAG Knowledge Base Studio
  const [ragDocs, setRagDocs] = useState<RagDocumentItem[]>([]);
  const [ragTitle, setRagTitle] = useState('');
  const [ragContent, setRagContent] = useState('');
  const [ragQuery, setRagQuery] = useState('');
  const [ragResp, setRagResp] = useState<RagQueryResponse | null>(null);
  const [ragBusy, setRagBusy] = useState(false);

  const loadProjects = useCallback(async () => {
    try {
      const res = await apiClient.listBuildProjects();
      setProjects(res.projects || []);
    } catch {
      // ignore
    }
  }, []);

  const loadRagDocs = useCallback(async () => {
    try {
      const res = await apiClient.listRagDocuments();
      setRagDocs(res.documents || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (tab === 'projects' || tab === 'system_design') {
      void loadProjects();
    }
    if (tab === 'rag_studio') {
      void loadRagDocs();
    }
  }, [tab, loadProjects, loadRagDocs]);

  const handleRunSql = async () => {
    setRunningSql(true);
    try {
      const res = await apiClient.runSqliteSandbox({ setupSql, querySql });
      setSqlResult(res);
    } finally {
      setRunningSql(false);
    }
  };

  const handleSaveProjectSnapshot = async (category: string, title: string, summary: string, payload: Record<string, unknown>) => {
    try {
      await apiClient.saveBuildProject({ title, category, summary, payload });
      setProjMsg(`Saved "${title}" to your permanent Build portfolio.`);
      await loadProjects();
    } catch (err) {
      setProjMsg(err instanceof Error ? err.message : 'Could not save build artifact.');
    }
  };

  const handleGitCommit = () => {
    if (!commitMsg.trim()) return;
    const parent = branches[currentBranch] || null;
    const sha = `c${100 + commits.length}`;
    setCommits((prev) => [...prev, { sha, branch: currentBranch, message: `${commitMsg.trim()} [${stagedFile}]`, parent }]);
    setBranches((prev) => ({ ...prev, [currentBranch]: sha }));
    setCommitMsg('');
  };

  const handleCreateBranch = () => {
    const clean = newBranchName.trim().replace(/\s+/g, '-');
    if (!clean || branches[clean]) return;
    setBranches((prev) => ({ ...prev, [clean]: branches[currentBranch] }));
    setCurrentBranch(clean);
  };

  const handleIngestRag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ragTitle.trim() || !ragContent.trim()) return;
    setRagBusy(true);
    try {
      await apiClient.ingestRagDocument({ title: ragTitle.trim(), content: ragContent.trim(), sourceType: 'workspace' });
      setRagTitle('');
      setRagContent('');
      await loadRagDocs();
    } finally {
      setRagBusy(false);
    }
  };

  const handleQueryRag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ragQuery.trim()) return;
    setRagBusy(true);
    try {
      const res = await apiClient.queryRag({ query: ragQuery.trim(), topK: 4 });
      setRagResp(res);
    } finally {
      setRagBusy(false);
    }
  };

  const failedNodes = nodes.filter((n) => !n.healthy);

  return (
    <div className="space-y-4">
      {/* Calm Architectural Engineering Workbench Strip */}
      <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#DC415F]">
              03 / BUILD · ENGINEERING WORKBENCH
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-[var(--ink-primary)]">
              Playground, Isolated Database Studio, System Design, Git &amp; RAG
            </h1>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'playground', label: 'Code Playground', icon: <Hammer className="h-3.5 w-3.5" /> },
                { id: 'database', label: 'Database Studio', icon: <Database className="h-3.5 w-3.5" /> },
                { id: 'system_design', label: 'System Design Lab', icon: <Layers className="h-3.5 w-3.5" /> },
                { id: 'git_sim', label: 'Git Workflow Lab', icon: <GitBranch className="h-3.5 w-3.5" /> },
                { id: 'rag_studio', label: 'RAG Pipeline', icon: <FileSearch className="h-3.5 w-3.5" /> },
                { id: 'projects', label: 'Saved Artifacts', icon: <Save className="h-3.5 w-3.5" /> },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                  tab === item.id
                    ? 'bg-[#DC415F] text-white shadow-2xs'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:border-[#DC415F]/50 hover:text-[var(--ink-primary)]'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>
        </div>
        {projMsg && (
          <div className="mt-3 rounded-xl border border-[#DC415F]/35 bg-[#DC415F]/10 px-3 py-2 text-xs font-semibold text-[#B82E49] dark:text-[#F5B0BE]">
            {projMsg}
          </div>
        )}
      </div>

      {tab === 'playground' && (
        <PlaygroundView
          reducedMotion={reducedMotion}
          themeMode={themeMode}
          initialProgramId={initialProgramId}
          initialCode={initialCode}
          initialLanguage={initialLanguage}
          onRefreshNotifications={onRefreshNotifications}
        />
      )}

      {tab === 'database' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-6">
            <div className="flex items-center justify-between">
              <div className="font-display text-sm font-bold text-[var(--ink-primary)]">
                Ephemeral In-Memory SQLite Sandbox
              </div>
              <span className="rounded-md bg-[var(--bg-muted)] px-2 py-0.5 font-mono text-[10px]">
                ISOLATED :memory:
              </span>
            </div>
            <label className="block space-y-1 text-xs font-semibold">
              <span>Schema &amp; Seed Script</span>
              <textarea
                rows={5}
                value={setupSql}
                onChange={(e) => setSetupSql(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-mono text-xs"
              />
            </label>
            <label className="block space-y-1 text-xs font-semibold">
              <span>Query Statement</span>
              <textarea
                rows={4}
                value={querySql}
                onChange={(e) => setQuerySql(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 font-mono text-xs"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleRunSql()}
                disabled={runningSql}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-bold text-white hover:bg-[#B82E49]"
              >
                <Play className="h-3.5 w-3.5" />
                {runningSql ? 'Executing...' : 'Execute SQL'}
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleSaveProjectSnapshot('database', 'SQL Schema Snapshot', 'Verified SQLite table & query design', {
                    setupSql,
                    querySql,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] px-3.5 py-2 text-xs font-bold text-[var(--ink-primary)]"
              >
                <Save className="h-3.5 w-3.5" />
                Save Schema
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-6">
            <div className="font-display text-sm font-bold text-[var(--ink-primary)]">
              Query Output &amp; Schema Inspector
            </div>
            {sqlResult ? (
              sqlResult.success ? (
                <div className="space-y-4">
                  <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)]">
                    <table className="w-full text-left font-mono text-xs">
                      <thead className="bg-[var(--bg-muted)]">
                        <tr>
                          {sqlResult.columns.map((c) => (
                            <th key={c} className="px-3 py-2 font-bold">
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-hairline)]">
                        {sqlResult.rows.map((row, idx) => (
                          <tr key={idx}>
                            {sqlResult.columns.map((c) => (
                              <td key={c} className="px-3 py-2">
                                {String(row[c] ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-[var(--ink-secondary)]">
                      Tables in Sandbox ({sqlResult.tables.length})
                    </div>
                    {sqlResult.tables.map((t) => (
                      <div key={t.name} className="rounded-xl bg-[var(--bg-canvas)] p-2 font-mono text-[11px]">
                        <strong>{t.name}:</strong> {t.ddl}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-[#EF4444]/40 bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
                  SQL Error: {sqlResult.error}
                </div>
              )
            ) : (
              <p className="text-xs text-[var(--ink-secondary)]">
                Run the query to inspect table DDL and result rows inside a fresh isolated SQLite sandbox.
              </p>
            )}
          </div>
        </div>
      )}

      {tab === 'system_design' && (
        <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--ink-primary)]">
                Interactive System Topology &amp; Fault Injection Simulator
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Click any tier node to simulate node failure and observe blast-radius propagation across the request path.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                void handleSaveProjectSnapshot('system_design', 'Service Topology Blueprint', 'Resilience simulation snapshot', {
                  nodes,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#B82E49]"
            >
              <Save className="h-3.5 w-3.5" />
              Save Topology
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            {nodes.map((node, idx) => (
              <button
                key={node.id}
                type="button"
                onClick={() =>
                  setNodes((prev) => prev.map((n) => (n.id === node.id ? { ...n, healthy: !n.healthy } : n)))
                }
                className={`rounded-2xl border p-4 text-left transition-all ${
                  node.healthy
                    ? 'border-[#10B981]/40 bg-[#ECFDF5]/60 dark:bg-[#064E3B]/25'
                    : 'border-[#EF4444] bg-[#FEF2F2] dark:bg-[#7F1D1D]/30'
                }`}
              >
                <div className="font-mono text-[10px] font-bold uppercase text-[var(--ink-secondary)]">
                  0{idx + 1} · {node.tier}
                </div>
                <div className="mt-1 font-display text-sm font-bold text-[var(--ink-primary)]">
                  {node.label}
                </div>
                <div className={`mt-2 font-mono text-[11px] font-bold ${node.healthy ? 'text-[#059669]' : 'text-[#DC2626]'}`}>
                  {node.healthy ? 'HEALTHY (Tap to Fault)' : 'DEGRADED / DOWN'}
                </div>
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-xs">
            <strong>Blast Radius Readout: </strong>
            {failedNodes.length === 0
              ? 'All 4 tiers healthy. Requests terminate TLS, check LRU cache first (~1ms), and fall through cleanly to worker pools and primary storage.'
              : `Degraded node(s): ${failedNodes.map((n) => n.label).join(', ')}. ${
                  failedNodes.some((n) => n.id === 'cache')
                    ? 'Cache miss storm hits Primary PostgreSQL directly—enable request coalescing & read replicas. '
                    : ''
                }${
                  failedNodes.some((n) => n.id === 'db')
                    ? 'Write transactions blocked—failover to synchronous standby or queue writes in dead-letter buffer.'
                    : ''
                }`}
          </div>
        </div>
      )}

      {tab === 'git_sim' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-5">
            <h2 className="font-display text-lg font-bold text-[var(--ink-primary)]">
              Educational Git Workflow Simulator
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Practice branching, commits, and HEAD updates inside a safe in-memory DAG sandbox (zero writes to your real git workspace).
            </p>
            <div className="space-y-2">
              <div className="text-xs font-bold">Active Branch: <span className="font-mono text-[#DC415F]">{currentBranch}</span></div>
              <div className="flex gap-2">
                <input
                  value={stagedFile}
                  onChange={(e) => setStagedFile(e.target.value)}
                  placeholder="File name"
                  className="w-1/3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs"
                />
                <input
                  value={commitMsg}
                  onChange={(e) => setCommitMsg(e.target.value)}
                  placeholder="Commit message..."
                  className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={handleGitCommit}
                  className="rounded-xl bg-[#DC415F] px-3 py-2 text-xs font-bold text-white hover:bg-[#B82E49]"
                >
                  git commit
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  placeholder="Branch name"
                  className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={handleCreateBranch}
                  className="rounded-xl border border-[var(--border-hairline)] px-3 py-2 text-xs font-bold text-[var(--ink-primary)]"
                >
                  git checkout -b
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {Object.keys(branches).map((br) => (
                <button
                  key={br}
                  type="button"
                  onClick={() => setCurrentBranch(br)}
                  className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold ${
                    currentBranch === br
                      ? 'bg-[#DC415F] text-white'
                      : 'bg-[var(--bg-muted)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {br} ({branches[br]})
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-7">
            <div className="font-mono text-xs font-bold uppercase text-[var(--ink-secondary)]">
              Commit DAG History ({commits.length} nodes)
            </div>
            {[...commits].reverse().map((c) => (
              <div
                key={c.sha}
                className="flex items-center justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="rounded-md bg-[#DC415F]/15 px-2 py-0.5 font-mono font-bold text-[#DC415F]">
                    {c.sha}
                  </span>
                  <span className="font-semibold text-[var(--ink-primary)]">{c.message}</span>
                </div>
                <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                  {c.branch} · parent: {c.parent || 'root'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'rag_studio' && (
        <div className="space-y-5">
          <BuildRagPipeline3D
            docCount={ragDocs.length}
            chunkCount={ragDocs.reduce((acc, d) => acc + (d.chunkCount || 0), 0)}
            retrievedCount={ragResp?.citations.length ?? 0}
            latencyMs={ragResp?.metrics?.latencyMs ?? null}
            reducedMotion={reducedMotion}
          />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleIngestRag}
            className="space-y-3 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-5"
          >
            <h2 className="font-display text-lg font-bold text-[var(--ink-primary)]">
              Index Document into Per-User Vector Store
            </h2>
            <input
              value={ragTitle}
              onChange={(e) => setRagTitle(e.target.value)}
              placeholder="Document title (e.g. Redis Architecture Notes)"
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
            <textarea
              rows={5}
              value={ragContent}
              onChange={(e) => setRagContent(e.target.value)}
              placeholder="Paste technical notes, documentation, or code explanations (min 10 chars)..."
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs"
            />
            <button
              type="submit"
              disabled={ragBusy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-bold text-white hover:bg-[#B82E49]"
            >
              <Plus className="h-3.5 w-3.5" />
              Chunk &amp; Embed Document
            </button>

            <div className="space-y-1.5 pt-2">
              <div className="font-mono text-[10px] font-bold uppercase text-[var(--ink-secondary)]">
                Indexed Sources ({ragDocs.length})
              </div>
              {ragDocs.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-[var(--ink-primary)]">{d.title}</div>
                    <div className="font-mono text-[10px] text-[var(--ink-secondary)]">
                      {d.chunkCount} chunks · {d.embeddingBackend}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void apiClient.deleteRagDocument(d.id).then(loadRagDocs)}
                    aria-label="Delete document"
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </form>

          <div className="space-y-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-7">
            <h2 className="font-display text-lg font-bold text-[var(--ink-primary)]">
              Citation-Grounded RAG Query &amp; Retrieval Metrics
            </h2>
            <form onSubmit={handleQueryRag} className="flex gap-2">
              <input
                value={ragQuery}
                onChange={(e) => setRagQuery(e.target.value)}
                placeholder="Ask a question over your indexed documents..."
                className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={ragBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-bold text-white hover:bg-[#B82E49]"
              >
                <Send className="h-3.5 w-3.5" />
                Retrieve &amp; Answer
              </button>
            </form>

            {ragResp && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2 font-mono text-[10px]">
                  <span className="rounded-md bg-[var(--bg-muted)] px-2 py-1">Mode: {ragResp.mode}</span>
                  <span className="rounded-md bg-[var(--bg-muted)] px-2 py-1">
                    Avg Similarity: {ragResp.metrics.avgScore}
                  </span>
                  <span className="rounded-md bg-[var(--bg-muted)] px-2 py-1">
                    Latency: {ragResp.metrics.latencyMs}ms
                  </span>
                </div>
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-xs leading-relaxed whitespace-pre-wrap">
                  {ragResp.answer}
                </div>
                {ragResp.citations.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-mono text-[10px] font-bold uppercase text-[var(--ink-secondary)]">
                      Retrieved Source Citations
                    </div>
                    {ragResp.citations.map((cit, i) => (
                      <div
                        key={cit.chunkId}
                        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs"
                      >
                        <div className="font-mono text-[10px] font-bold text-[#DC415F]">
                          [{i + 1}] {cit.documentTitle} · chunk #{cit.chunkIndex + 1} · score {cit.score}
                        </div>
                        <p className="mt-1 text-[var(--ink-secondary)]">{cit.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {tab === 'projects' && (
        <div className="space-y-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[var(--ink-primary)]">
              Saved Software Engineering &amp; Deployment Artifacts
            </h2>
            <div className="flex flex-wrap gap-2">
              <input
                value={projTitle}
                onChange={(e) => setProjTitle(e.target.value)}
                placeholder="Project / API / Spec title..."
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
              />
              <input
                value={projSummary}
                onChange={(e) => setProjSummary(e.target.value)}
                placeholder="Architecture summary..."
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!projTitle.trim()) return;
                  void handleSaveProjectSnapshot('workspace', projTitle.trim(), projSummary.trim(), {
                    createdFrom: 'BuildHubView',
                  });
                  setProjTitle('');
                  setProjSummary('');
                }}
                className="rounded-xl bg-[#DC415F] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#B82E49]"
              >
                Save Spec
              </button>
            </div>
          </div>

          {projects.length === 0 ? (
            <p className="text-xs text-[var(--ink-secondary)]">
              No saved build artifacts yet. Save schemas from Database Studio, architectures from System Design Lab, or project specs above.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {projects.map((p) => (
                <div
                  key={p.id}
                  className="flex items-start justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4"
                >
                  <div>
                    <span className="rounded-md bg-[#DC415F]/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#DC415F]">
                      {p.category}
                    </span>
                    <div className="mt-1 font-display text-sm font-bold text-[var(--ink-primary)]">
                      {p.title}
                    </div>
                    <p className="mt-1 text-xs text-[var(--ink-secondary)]">{p.summary || 'Persisted build artifact'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void apiClient.deleteBuildProject(p.id).then(loadProjects)}
                    aria-label="Delete artifact"
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
