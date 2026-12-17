import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  FileCode2,
  FolderOpen,
  GitFork,
  Layers,
  Play,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  CodebaseAnalysisResponse,
  CodebaseSymbol,
  ExecutionTraceResponse,
  LearningLevel,
  ProgrammingLanguage,
} from '@shared/types';
import { CODE_SAMPLES } from '@shared/samples';
import { apiClient } from '../services/api';
import { CodeEditorPane } from './CodeEditorPane';
import { ExecutionStageOrchestrator } from './visualizers/ExecutionStageOrchestrator';

interface Props {
  level: LearningLevel;
  reducedMotion: boolean;
  initialCode?: string;
  initialLanguage?: ProgrammingLanguage;
  onOpenTutor: (prompt?: string) => void;
  onStepContextChange?: (
    code: string,
    lang: ProgrammingLanguage,
    trace: ExecutionTraceResponse | null,
    step: number
  ) => void;
}

function buildSampleLargeProject(): Array<{ path: string; content: string }> {
  const helpers = Array.from({ length: 45 }, (_, i) =>
    `def compute_metric_${i + 1}(value):\n    """Compute normalized metric #${i + 1} for telemetry chunk."""\n    adjusted = value + ${i + 1}\n    if adjusted % 2 == 0:\n        return adjusted * 2\n    return adjusted + 3\n`
  ).join('\n');

  return [
    {
      path: 'src/main.py',
      content: `from metrics_engine import run_pipeline\nfrom formatter import format_summary\n\ndef main():\n    readings = [10, 15, 22, 31]\n    result = run_pipeline(readings)\n    report = format_summary(result)\n    print(report)\n    return report\n\nmain()`,
    },
    {
      path: 'src/metrics_engine.py',
      content: `${helpers}\ndef run_pipeline(readings):\n    """Transform each reading and return total score."""\n    total = 0\n    for r in readings:\n        total = total + compute_metric_1(r)\n    return total\n`,
    },
    {
      path: 'src/formatter.py',
      content: `def format_summary(score):\n    """Convert numeric score into a user-friendly status banner."""\n    if score > 50:\n        return "Healthy Score: " + str(score)\n    return "Low Score: " + str(score)\n`,
    },
  ];
}

export const CodeExplorerView: React.FC<Props> = ({
  level,
  reducedMotion,
  initialCode,
  initialLanguage,
  onOpenTutor,
  onStepContextChange,
}) => {
  const [subMode, setSubMode] = useState<'single' | 'project'>('single');
  const [language, setLanguage] = useState<ProgrammingLanguage>(initialLanguage || 'python');
  const [code, setCode] = useState<string>(initialCode || CODE_SAMPLES[0].code);
  const [trace, setTrace] = useState<ExecutionTraceResponse | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [running, setRunning] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Large Project Explorer state
  const [projectFiles, setProjectFiles] = useState<Array<{ path: string; content: string }>>([]);
  const [codebase, setCodebase] = useState<CodebaseAnalysisResponse | null>(null);
  const [selectedFilePath, setSelectedFilePath] = useState<string>('');
  const [symbolQuery, setSymbolQuery] = useState('');
  const [selectedSymbol, setSelectedSymbol] = useState<CodebaseSymbol | null>(null);

  const handleRunTrace = async (overrideCode?: string, overrideLang?: ProgrammingLanguage) => {
    const src = overrideCode ?? code;
    const lang = overrideLang ?? language;
    setRunning(true);
    setStatusNotice(null);
    try {
      const res = await apiClient.executeTrace(src, lang);
      setTrace(res);
      setStepIdx(0);
      onStepContextChange?.(src, lang, res, 0);
    } catch (err) {
      setStatusNotice(`Could not reach backend tracer: ${String(err)}`);
    } finally {
      setRunning(false);
    }
  };

  const handleSingleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ext = file.name.split('.').pop()?.toLowerCase();
    const detectedLang: ProgrammingLanguage = ext === 'js' || ext === 'mjs' ? 'javascript' : 'python';
    setLanguage(detectedLang);
    setCode(text);
    setStatusNotice(`Loaded "${file.name}" (${text.split('\n').length} lines).`);
    if (text.split('\n').length > 100) {
      // Automatically index large files into Codebase Explorer too!
      const res = await apiClient.analyzeCodebase(file.name, [{ path: file.name, content: text }]);
      setProjectFiles([{ path: file.name, content: text }]);
      setCodebase(res);
      setSelectedFilePath(file.name);
      setSubMode('project');
    }
  };

  const handleMultiFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const res = await apiClient.uploadCodebaseFiles(files);
      const uploaded = res.uploadedFiles || [];
      setProjectFiles(uploaded);
      setCodebase(res);
      setSelectedFilePath(res.files[0]?.path || '');
      setSubMode('project');
      setStatusNotice(`Analyzed ${res.totalFiles} files (${res.totalLines} lines).`);
    } catch (err) {
      setStatusNotice(`Upload validation notice: ${String(err)}`);
    }
  };

  const loadSampleLargeProject = async () => {
    const files = buildSampleLargeProject();
    setProjectFiles(files);
    const res = await apiClient.analyzeCodebase('Telemetry Pipeline (Sample Project)', files);
    setCodebase(res);
    setSelectedFilePath(res.files[0]?.path || '');
    setSubMode('project');
    setStatusNotice(`Loaded multi-file sample project (${res.totalLines} lines across ${res.totalFiles} files).`);
  };

  const inspectSymbolInVisualizer = (sym: CodebaseSymbol) => {
    setSelectedSymbol(sym);
    const fileObj = projectFiles.find((f) => f.path === sym.filePath);
    if (!fileObj) return;
    const lines = fileObj.content.split(/\r?\n/);
    const snippet = lines.slice(Math.max(0, sym.startLine - 1), sym.endLine).join('\n');
    const lang: ProgrammingLanguage = sym.filePath.endsWith('.js') ? 'javascript' : 'python';
    setLanguage(lang);
    setCode(snippet);
    setStatusNotice(
      `Isolated \`${sym.name}\` from ${sym.filePath} (lines ${sym.startLine}–${sym.endLine}). Edit or click Run & Animate!`
    );
  };

  const activeFileContent = useMemo(() => {
    return projectFiles.find((f) => f.path === selectedFilePath)?.content || '';
  }, [projectFiles, selectedFilePath]);

  const filteredSymbols = useMemo(() => {
    if (!codebase) return [];
    const all = codebase.files.flatMap((f) => f.symbols);
    if (!symbolQuery.trim()) return all;
    const q = symbolQuery.toLowerCase();
    return all.filter((s) => s.name.toLowerCase().includes(q) || s.filePath.toLowerCase().includes(q));
  }, [codebase, symbolQuery]);

  const handleSaveSession = async () => {
    await apiClient.saveSession({
      title: `${language.toUpperCase()} Visual Trace (${code.split('\n')[0].slice(0, 28)})`,
      mode: 'code',
      language,
      content: code,
    });
    setStatusNotice('Saved this session to your learning history!');
  };

  const handleBookmark = async () => {
    await apiClient.addBookmark({
      title: code.split('\n')[0].slice(0, 40) || 'Code Snippet',
      category: language,
      targetId: `code_${Date.now()}`,
      snippet: code,
    });
    setStatusNotice('Added snippet to your bookmarks!');
  };

  return (
    <div className="space-y-5">
      {/* Top Mode & Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DFD5] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-1">
            <button
              type="button"
              onClick={() => setSubMode('single')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                subMode === 'single' ? 'bg-[#1C1917] text-white' : 'text-[#57534E]'
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Live Execution Studio
            </button>
            <button
              type="button"
              onClick={() => setSubMode('project')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                subMode === 'project' ? 'bg-[#1C1917] text-white' : 'text-[#57534E]'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Large Codebase Explorer
            </button>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F3EFE9]">
            <Upload className="h-3.5 w-3.5" />
            Upload File
            <input type="file" accept=".py,.js,.ts,.txt" onChange={handleSingleFileUpload} className="hidden" />
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#F3EFE9]">
            <Layers className="h-3.5 w-3.5" />
            Upload Project Files
            <input type="file" multiple accept=".py,.js,.ts,.tsx,.jsx" onChange={handleMultiFileUpload} className="hidden" />
          </label>

          <button
            type="button"
            onClick={() => void loadSampleLargeProject()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] hover:bg-[#DBEAFE]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Load 300+ Line Sample Project
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleBookmark()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E5DFD5] px-2.5 py-1.5 text-xs font-semibold text-[#44403C] hover:bg-[#FAF8F5]"
          >
            <Bookmark className="h-3.5 w-3.5" />
            Bookmark
          </button>
          <button
            type="button"
            onClick={() => void handleSaveSession()}
            className="rounded-lg border border-[#E5DFD5] px-2.5 py-1.5 text-xs font-semibold text-[#44403C] hover:bg-[#FAF8F5]"
          >
            Save Session
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5 text-xs font-medium text-[#1E3A8A]">
          {statusNotice}
        </div>
      )}

      {/* Large Codebase Explorer Panel */}
      {subMode === 'project' && (
        <div className="space-y-4 rounded-2xl border border-[#E5DFD5] bg-white p-5 shadow-xs">
          {!codebase ? (
            <div className="py-8 text-center">
              <FolderOpen className="mx-auto h-10 w-10 text-[#2563EB]" />
              <h3 className="mt-2 text-base font-bold text-[#1C1917]">Explore Multi-File or 1,000+ Line Projects</h3>
              <p className="mx-auto mt-1 max-w-lg text-sm text-[#57534E]">
                Upload multiple source files or click <strong>Load 300+ Line Sample Project</strong> above to generate an interactive function map, dependency graph, and symbol explorer.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DFD5] pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1C1917]">{codebase.projectName}</h3>
                  <p className="text-xs text-[#57534E]">{codebase.overviewSummary}</p>
                </div>
                <div className="flex gap-2 text-xs font-semibold">
                  <span className="rounded-lg bg-[#FAF8F5] px-2.5 py-1 border border-[#E5DFD5]">
                    {codebase.totalFiles} Files
                  </span>
                  <span className="rounded-lg bg-[#FAF8F5] px-2.5 py-1 border border-[#E5DFD5]">
                    {codebase.totalLines} Lines
                  </span>
                </div>
              </div>

              {/* Architecture Flow */}
              <div className="rounded-xl border border-[#FDBA74] bg-[#FFF7ED] p-4">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#9A3412]">
                  <GitFork className="h-3.5 w-3.5" />
                  Visual Execution &amp; Architecture Map (Click a Function to Isolate)
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {codebase.architectureFlow.map((node, i) => {
                    const sym = codebase.files.flatMap((f) => f.symbols).find((s) => s.id === node.symbolId);
                    return (
                      <React.Fragment key={node.label + i}>
                        <button
                          type="button"
                          onClick={() => sym && inspectSymbolInVisualizer(sym)}
                          className={`rounded-xl border px-3 py-2 text-left text-xs transition-all ${
                            selectedSymbol?.id === node.symbolId
                              ? 'border-[#EA580C] bg-white ring-2 ring-[#FED7AA]'
                              : 'border-[#FDBA74] bg-white hover:bg-[#FFEDD5]'
                          }`}
                        >
                          <div className="font-mono font-bold text-[#9A3412]">{node.label}()</div>
                          <div className="text-[10px] text-[#78716C]">{node.filePath}</div>
                        </button>
                        {i < codebase.architectureFlow.length - 1 && (
                          <span className="text-xs font-bold text-[#EA580C]">→</span>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* 3-Column Explorer: Files | Symbols | File Preview */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-3 lg:col-span-3">
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#57534E]">Files</div>
                  <div className="space-y-1">
                    {codebase.files.map((f) => (
                      <button
                        key={f.path}
                        type="button"
                        onClick={() => setSelectedFilePath(f.path)}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs ${
                          selectedFilePath === f.path
                            ? 'bg-[#1C1917] text-white font-semibold'
                            : 'hover:bg-white text-[#1C1917]'
                        }`}
                      >
                        <span className="truncate font-mono">{f.path}</span>
                        <span className="ml-2 shrink-0 text-[10px] opacity-70">{f.lineCount}L</span>
                      </button>
                    ))}
                  </div>
                  {codebase.dependencyEdges.length > 0 && (
                    <div className="mt-4 border-t border-[#E5DFD5] pt-3">
                      <div className="mb-1 text-[11px] font-bold text-[#57534E]">Dependencies</div>
                      {codebase.dependencyEdges.map((d, i) => (
                        <div key={i} className="font-mono text-[11px] text-[#44403C]">
                          {d.from} → {d.to}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-3 lg:col-span-4">
                  <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-[#E5DFD5] bg-white px-2.5 py-1.5">
                    <Search className="h-3.5 w-3.5 text-[#78716C]" />
                    <input
                      type="text"
                      value={symbolQuery}
                      onChange={(e) => setSymbolQuery(e.target.value)}
                      placeholder="Search functions or classes..."
                      className="w-full text-xs focus:outline-none"
                    />
                  </div>
                  <div className="max-h-[280px] space-y-1.5 overflow-y-auto">
                    {filteredSymbols.map((sym) => (
                      <button
                        key={sym.id}
                        type="button"
                        onClick={() => inspectSymbolInVisualizer(sym)}
                        className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors ${
                          selectedSymbol?.id === sym.id
                            ? 'border-[#2563EB] bg-[#EFF6FF]'
                            : 'border-[#E5DFD5] bg-white hover:bg-[#FAF8F5]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-[#1C1917]">{sym.signature}</span>
                          <span className="rounded bg-[#F3EFE9] px-1.5 py-0.5 text-[10px] text-[#57534E]">
                            L{sym.startLine}-{sym.endLine}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#57534E]">{sym.beginnerSummary}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-3 lg:col-span-5">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold text-[#57534E]">
                    <span className="font-mono">{selectedFilePath}</span>
                    <span>Original Line Numbers Preserved</span>
                  </div>
                  <pre className="max-h-[300px] overflow-auto rounded-lg border border-[#E5DFD5] bg-white p-3 font-mono text-[11px] leading-relaxed text-[#1C1917]">
                    {activeFileContent
                      .split(/\r?\n/)
                      .slice(0, 120)
                      .map((ln, idx) => `${String(idx + 1).padStart(3, ' ')} | ${ln}`)
                      .join('\n')}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sample Snippets Strip + Live Editor & Visual Stage */}
      <div className="rounded-2xl border border-[#E5DFD5] bg-white p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-[#57534E] mr-1">Try Examples:</span>
            {CODE_SAMPLES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setLanguage(s.language);
                  setCode(s.code);
                  void handleRunTrace(s.code, s.language);
                }}
                className="rounded-lg border border-[#E5DFD5] bg-[#FAF8F5] px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:border-[#2563EB] hover:bg-[#EFF6FF]"
              >
                {s.title}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as ProgrammingLanguage)}
              aria-label="Programming language"
              className="rounded-lg border border-[#E5DFD5] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-semibold text-[#1C1917]"
            >
              <option value="python">Python 3</option>
              <option value="javascript">JavaScript</option>
            </select>

            <button
              type="button"
              onClick={() => void handleRunTrace()}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {running ? 'Tracing...' : 'Run & Animate'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-5">
            <CodeEditorPane
              code={code}
              language={language}
              activeLine={trace?.events[stepIdx]?.line}
              errorLine={trace?.error?.line}
              onChange={setCode}
              height="430px"
            />
          </div>
          <div className="xl:col-span-7">
            <ExecutionStageOrchestrator
              trace={trace}
              level={level}
              currentStepIndex={stepIdx}
              onStepChange={(idx) => {
                setStepIdx(idx);
                onStepContextChange?.(code, language, trace, idx);
              }}
              reducedMotion={reducedMotion}
              onOpenTutor={(q) => onOpenTutor(q)}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
