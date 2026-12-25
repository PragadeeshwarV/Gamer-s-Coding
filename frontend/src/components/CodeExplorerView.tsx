import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  FileCode2,
  FolderOpen,
  FolderUp,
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
import {
  ALL_CODE_EXTENSIONS,
  LANGUAGE_MAP,
  SUPPORTED_LANGUAGES,
  detectLanguageFromFilename,
} from '@shared/languages';
import { apiClient } from '../services/api';
import { SectionLogo } from './BrandSystem';
import { MayuraMascot } from './MayuraMascot';
import { CodeEditorPane } from './CodeEditorPane';
import { ExecutionStageOrchestrator } from './visualizers/ExecutionStageOrchestrator';
import { MiniStudioHeader3D } from './scene3d/AnimeStudioScenes';
import { FeatureOpeningScene } from './scene3d/FeatureOpeningScene';

interface Props {
  level: LearningLevel;
  reducedMotion: boolean;
  themeMode?: 'light' | 'dark';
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

const ACCEPTED_FILE_STRING = [
  ...ALL_CODE_EXTENSIONS,
  '.zip',
  '.txt',
  '.md',
  '.json',
  '.pdf',
  '.docx',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
].join(',');

const IGNORED_FOLDER_SEGMENTS = new Set(['node_modules', '.git', 'dist', 'build', '__pycache__', '.venv', '.next']);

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
  themeMode = 'light',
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
  const runTraceReqRef = useRef(0);

  const clearTrace = (nextCode: string, nextLang: ProgrammingLanguage) => {
    runTraceReqRef.current += 1;
    setTrace(null);
    setStepIdx(0);
    onStepContextChange?.(nextCode, nextLang, null, 0);
  };

  // Upload & Feedback states
  const [openingDone, setOpeningDone] = useState<boolean>(() => Boolean(reducedMotion));
  const [dragActive, setDragActive] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [uploadedFilePreview, setUploadedFilePreview] = useState<{
    name: string;
    lines: number;
    sizeKb: string;
    imageUrl?: string;
  } | null>(null);

  // Large Project Explorer state
  const [projectFiles, setProjectFiles] = useState<Array<{ path: string; content: string }>>([]);
  const [codebase, setCodebase] = useState<CodebaseAnalysisResponse | null>(null);
  const [selectedFilePath, setSelectedFilePath] = useState<string>('');
  const [symbolQuery, setSymbolQuery] = useState('');
  const [selectedSymbol, setSelectedSymbol] = useState<CodebaseSymbol | null>(null);

  const handleRunTrace = async (overrideCode?: string, overrideLang?: ProgrammingLanguage) => {
    const src = overrideCode ?? code;
    const lang = overrideLang ?? language;
    const reqId = ++runTraceReqRef.current;
    setRunning(true);
    setErrorNotice(null);
    setTrace(null);
    setStepIdx(0);
    onStepContextChange?.(src, lang, null, 0);
    try {
      const res = await apiClient.executeTrace(src, lang);
      if (reqId !== runTraceReqRef.current) return;
      setTrace(res);
      setStepIdx(0);
      onStepContextChange?.(src, lang, res, 0);
    } catch (err) {
      if (reqId !== runTraceReqRef.current) return;
      setTrace(null);
      setStepIdx(0);
      onStepContextChange?.(src, lang, null, 0);
      setErrorNotice(`Could not reach backend tracer: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      if (reqId === runTraceReqRef.current) setRunning(false);
    }
  };

  const handleLanguageChange = (nextLang: ProgrammingLanguage) => {
    setLanguage(nextLang);
    setTrace(null);
    setStepIdx(0);
    const sample = CODE_SAMPLES.find((s) => s.language === nextLang);
    if (sample) {
      setCode(sample.code);
      runTraceReqRef.current += 1;
      onStepContextChange?.(sample.code, nextLang, null, 0);
      setStatusNotice(`Switched to ${LANGUAGE_MAP[nextLang].label} (${LANGUAGE_MAP[nextLang].badgeText}). Loaded starter example.`);
    } else {
      runTraceReqRef.current += 1;
      onStepContextChange?.(code, nextLang, null, 0);
    }
  };

  const handleEditorChange = (nextCode: string) => {
    setCode(nextCode);
    clearTrace(nextCode, language);
  };

  const handleSingleOrSmartUpload = async (file: File) => {
    setErrorNotice(null);
    setStatusNotice(null);
    setUploadProgress(5);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext === 'zip') {
      await handleMultiOrFolderUpload([file]);
      return;
    }
    const isBinaryDoc = ['pdf', 'docx', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'].includes(ext);

    try {
      if (isBinaryDoc) {
        const res = await apiClient.uploadQuestionFile(file, (pct) => setUploadProgress(pct));
        const text = res.extractedText || '';
        setUploadedFilePreview({
          name: file.name,
          lines: text ? text.split('\n').length : 0,
          sizeKb: (file.size / 1024).toFixed(1),
          imageUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
        });
        if (text) {
          setCode(text);
          clearTrace(text, language);
          setStatusNotice(`Extracted text/code from "${file.name}" using ${res.engine}.`);
        } else {
          setErrorNotice(res.warning || `Could not extract text from "${file.name}".`);
        }
        return;
      }

      // Source code or text file
      setUploadProgress(40);
      const text = await file.text();
      setUploadProgress(100);
      const detectedLang = detectLanguageFromFilename(file.name) || language;
      setLanguage(detectedLang);
      setCode(text);
      clearTrace(text, detectedLang);
      setUploadedFilePreview({
        name: file.name,
        lines: text.split(/\r?\n/).length,
        sizeKb: (file.size / 1024).toFixed(1),
      });
      setStatusNotice(
        `Loaded "${file.name}" (${text.split(/\r?\n/).length} lines • Detected ${LANGUAGE_MAP[detectedLang].label}).`
      );

      if (text.split(/\r?\n/).length > 100) {
        const res = await apiClient.analyzeCodebase(file.name, [{ path: file.name, content: text }]);
        setProjectFiles([{ path: file.name, content: text }]);
        setCodebase(res);
        setSelectedFilePath(file.name);
        setSubMode('project');
      }
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : String(err));
    } finally {
      window.setTimeout(() => setUploadProgress(null), 500);
    }
  };

  const handleMultiOrFolderUpload = async (fileList: FileList | File[]) => {
    setErrorNotice(null);
    setStatusNotice(null);

    const filtered = Array.from(fileList).filter((f) => {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      const parts = rel.replace(/\\/g, '/').split('/');
      if (parts.some((p) => IGNORED_FOLDER_SEGMENTS.has(p))) return false;
      const ext = '.' + (f.name.split('.').pop()?.toLowerCase() || '');
      return (
        ALL_CODE_EXTENSIONS.includes(ext) ||
        ['.zip', '.txt', '.md', '.json', '.pdf', '.docx', '.png', '.jpg', '.jpeg', '.webp'].includes(ext)
      );
    });

    if (filtered.length === 0) {
      setErrorNotice('No supported code, ZIP, or document files were found in that selection.');
      return;
    }

    const hasZip = filtered.some((f) => f.name.toLowerCase().endsWith('.zip'));
    if (filtered.length === 1 && !hasZip) {
      await handleSingleOrSmartUpload(filtered[0]);
      return;
    }

    setUploadProgress(5);
    try {
      const res = await apiClient.uploadCodebaseFiles(filtered.slice(0, 120), (pct) => setUploadProgress(pct));
      const uploaded = res.uploadedFiles || [];
      setProjectFiles(uploaded);
      setCodebase(res);
      setSelectedFilePath(res.files[0]?.path || '');
      if (uploaded[0]) {
        const firstLang = detectLanguageFromFilename(uploaded[0].path) || 'python';
        setLanguage(firstLang);
        setCode(uploaded[0].content);
        clearTrace(uploaded[0].content, firstLang);
      }
      setSubMode('project');
      setStatusNotice(
        `Uploaded & analyzed ${res.totalFiles} files (${res.totalLines} lines)` +
          (res.skippedFiles && res.skippedFiles.length > 0 ? ` • skipped ${res.skippedFiles.length} unsupported file(s)` : '.')
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : String(err));
    } finally {
      window.setTimeout(() => setUploadProgress(null), 500);
    }
  };

  const loadSampleLargeProject = async () => {
    setErrorNotice(null);
    try {
      const files = buildSampleLargeProject();
      setProjectFiles(files);
      const res = await apiClient.analyzeCodebase('Telemetry Pipeline (Sample Project)', files);
      setCodebase(res);
      setSelectedFilePath(res.files[0]?.path || '');
      setSubMode('project');
      setStatusNotice(`Loaded multi-file sample project (${res.totalLines} lines across ${res.totalFiles} files).`);
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Failed to load sample project.');
    }
  };

  const inspectSymbolInVisualizer = (sym: CodebaseSymbol) => {
    setSelectedSymbol(sym);
    const fileObj = projectFiles.find((f) => f.path === sym.filePath);
    if (!fileObj) return;
    const lines = fileObj.content.split(/\r?\n/);
    const snippet = lines.slice(Math.max(0, sym.startLine - 1), sym.endLine).join('\n');
    const lang = detectLanguageFromFilename(sym.filePath) || 'python';
    setLanguage(lang);
    setCode(snippet);
    clearTrace(snippet, lang);
    setStatusNotice(
      `Isolated \`${sym.name}\` from ${sym.filePath} (lines ${sym.startLine}–${sym.endLine}). Click Run & Animate!`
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
    setErrorNotice(null);
    try {
      await apiClient.saveSession({
        title: `${language.toUpperCase()} Visual Trace (${code.split('\n')[0].slice(0, 28)})`,
        mode: 'code',
        language,
        content: code,
      });
      setStatusNotice('Saved this session to your learning history!');
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Failed to save session.');
    }
  };

  const handleBookmark = async () => {
    setErrorNotice(null);
    try {
      await apiClient.addBookmark({
        title: code.split('\n')[0].slice(0, 40) || 'Code Snippet',
        category: language,
        targetId: `code_${Date.now()}`,
        snippet: code,
      });
      setStatusNotice('Added snippet to your bookmarks!');
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Failed to bookmark snippet.');
    }
  };

  const currentLangDef = LANGUAGE_MAP[language];

  return (
    <div className="space-y-5">
      {!openingDone ? (
        <FeatureOpeningScene
          scope="code_tracer"
          reducedMotion={reducedMotion}
          onComplete={() => setOpeningDone(true)}
        />
      ) : (
        <MiniStudioHeader3D
          kind="timeline"
          kicker="UNDERSTAND MY CODE · EXECUTION TIMELINE"
          title="Code Time Machine & Multi-File Trace Studio"
          subtitle="Inspect live variable bindings, stack frames, memory pointers, and AST structure line-by-line across 17 languages."
          reducedMotion={reducedMotion}
        />
      )}

      {/* Synchronized Code Execution Telemetry Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 shadow-xs">
        <MayuraMascot
          state={trace?.error ? 'incorrect_encouragement' : trace ? 'explaining' : 'teaching'}
          message={
            trace?.error
              ? 'Execution paused on an error—inspect the highlighted line and stack state.'
              : trace
              ? 'Timeline synchronized: step through lines to track variable mutations and output.'
              : 'Paste or upload source files to inspect live step-by-step execution.'
          }
          size="xs"
          reducedMotion={reducedMotion}
        />
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1 font-mono text-[11px] font-bold text-[#DC415F]">
          <SectionLogo section="code_studio" size={16} />
          SYNCHRONIZED WORKBENCH
        </span>
      </div>

      {/* Top Mode & Upload Bar */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-1">
              <button
                type="button"
                onClick={() => setSubMode('single')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  subMode === 'single' ? 'bg-[#DC415F] text-white' : 'text-[var(--ink-secondary)]'
                }`}
              >
                <SectionLogo section="code_studio" variant="glyph" size={15} />
                Live Code Studio
              </button>
              <button
                type="button"
                onClick={() => setSubMode('project')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  subMode === 'project' ? 'bg-[#DC415F] text-white' : 'text-[var(--ink-secondary)]'
                }`}
              >
                <SectionLogo section="projects" variant="glyph" size={15} />
                Project &amp; Folder Explorer
              </button>
            </div>

            <button
              type="button"
              onClick={() => void loadSampleLargeProject()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] hover:bg-[#DBEAFE]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Try Sample Project
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleBookmark()}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-muted)]"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Bookmark
            </button>
            <button
              type="button"
              onClick={() => void handleSaveSession()}
              className="rounded-lg border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-muted)]"
            >
              Save Session
            </button>
          </div>
        </div>

        {/* Real Drag-and-Drop File / Multi-File / Folder Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (e.dataTransfer.files?.length) {
              void handleMultiOrFolderUpload(e.dataTransfer.files);
            }
          }}
          className={`rounded-2xl border-2 border-dashed p-3.5 transition-colors ${
            dragActive
              ? 'border-[#DC415F] bg-[#FDF2F4]/70 dark:bg-[#2A151B]/30'
              : 'border-[var(--border-hairline)] bg-[var(--bg-muted)]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              <div className="font-bold text-[var(--ink-primary)]">
                Drag &amp; Drop Code Files, ZIP Archives, Images, PDFs, or Project Folders
              </div>
              <div className="text-[11px] text-[var(--ink-secondary)]">
                Supports 14 languages, .zip archives, folders, PDFs, DOCX &amp; code screenshots
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#DC415F]">
                <Upload className="h-3.5 w-3.5 text-[#DC415F]" />
                Single File / Image
                <input
                  type="file"
                  accept={ACCEPTED_FILE_STRING}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleSingleOrSmartUpload(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#DC415F]">
                <Layers className="h-3.5 w-3.5 text-[#DC415F]" />
                Multiple Files
                <input
                  type="file"
                  multiple
                  accept={ACCEPTED_FILE_STRING}
                  onChange={(e) => {
                    if (e.target.files?.length) void handleMultiOrFolderUpload(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#18181B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#DC415F]">
                <FolderUp className="h-3.5 w-3.5" />
                Upload Folder
                <input
                  type="file"
                  multiple
                  {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                  onChange={(e) => {
                    if (e.target.files?.length) void handleMultiOrFolderUpload(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DC415F]/40 bg-[#FDF2F4] px-3 py-1.5 text-xs font-semibold text-[#DC415F] hover:bg-[#FCE7EB]">
                <FolderOpen className="h-3.5 w-3.5" />
                Upload ZIP
                <input
                  type="file"
                  accept=".zip"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleMultiOrFolderUpload([f]);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {uploadProgress !== null && (
            <div className="mt-2.5 space-y-1">
              <div className="flex justify-between text-[11px] font-semibold text-[#DC415F]">
                <span>Uploading &amp; analyzing files...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
                <div className="h-full bg-[#DC415F] transition-all duration-200" style={{ width: `${uploadProgress}%` }} />
              </div>
            </div>
          )}

          {uploadedFilePreview && (
            <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
              {uploadedFilePreview.imageUrl && (
                <img
                  src={uploadedFilePreview.imageUrl}
                  alt={uploadedFilePreview.name}
                  className="h-10 w-14 rounded border object-cover"
                />
              )}
              <div>
                <span className="font-bold text-[var(--ink-primary)]">{uploadedFilePreview.name}</span>
                <span className="ml-2 text-[11px] text-[var(--ink-secondary)]">
                  {uploadedFilePreview.lines} lines • {uploadedFilePreview.sizeKb} KB
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {errorNotice && (
        <div className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#7F1D1D]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
          <span>{errorNotice}</span>
        </div>
      )}

      {statusNotice && (
        <div className="rounded-xl border border-[#93C5FD]/60 bg-[#EFF6FF] px-4 py-2.5 text-xs font-medium text-[#1E3A8A] dark:bg-[#1E3A8A]/30 dark:text-[#DBEAFE]">
          {statusNotice}
        </div>
      )}

      {/* Large Codebase Explorer Panel */}
      {subMode === 'project' && (
        <div className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xs">
          {!codebase ? (
            <div className="py-6 text-center">
              <FolderOpen className="mx-auto h-10 w-10 text-[#DC415F]" />
              <h3 className="mt-2 text-base font-bold text-[var(--ink-primary)]">
                Explore Multi-File Projects &amp; Folders
              </h3>
              <p className="mx-auto mt-1 max-w-lg text-sm text-[var(--ink-secondary)]">
                Upload multiple source files or an entire project folder above, or click <strong>Try Sample Project</strong>.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                <div>
                  <h3 className="text-base font-bold text-[var(--ink-primary)]">{codebase.projectName}</h3>
                  <p className="text-xs text-[var(--ink-secondary)]">{codebase.overviewSummary}</p>
                </div>
                <div className="flex gap-2 text-xs font-semibold">
                  <span className="rounded-lg bg-[var(--bg-muted)] px-2.5 py-1 border border-[var(--border-hairline)]">
                    {codebase.totalFiles} Files
                  </span>
                  <span className="rounded-lg bg-[var(--bg-muted)] px-2.5 py-1 border border-[var(--border-hairline)]">
                    {codebase.totalLines} Lines
                  </span>
                </div>
              </div>

              {codebase.architectureFlow.length > 0 && (
                <div className="rounded-xl border border-[#FDBA74] bg-[#FFF7ED] p-4 dark:border-[#9A3412] dark:bg-[#7C2D12]/25">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#9A3412] dark:text-[#FDBA74]">
                    <GitFork className="h-3.5 w-3.5" />
                    Architecture Map (Click Any Function to Isolate &amp; Animate)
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
                                ? 'border-[#EA580C] bg-white text-[#1C1917] ring-2 ring-[#FED7AA]'
                                : 'border-[#FDBA74] bg-white text-[#1C1917] hover:bg-[#FFEDD5]'
                            }`}
                          >
                            <div className="font-mono font-bold text-[#9A3412]">{node.label}</div>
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
              )}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-3 lg:col-span-3 min-w-0">
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                    Files
                  </div>
                  <div className="max-h-[280px] space-y-1 overflow-y-auto">
                    {codebase.files.map((f) => (
                      <button
                        key={f.path}
                        type="button"
                        onClick={() => {
                          setSelectedFilePath(f.path);
                          const fileObj = projectFiles.find((pf) => pf.path === f.path);
                          if (fileObj) {
                            const nextLang = detectLanguageFromFilename(f.path) || language;
                            setLanguage(nextLang);
                            setCode(fileObj.content);
                            clearTrace(fileObj.content, nextLang);
                          }
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs ${
                          selectedFilePath === f.path
                            ? 'bg-[#DC415F] text-white font-semibold'
                            : 'hover:bg-[var(--bg-surface)] text-[var(--ink-primary)]'
                        }`}
                      >
                        <span className="truncate font-mono">{f.path}</span>
                        <span className="ml-2 shrink-0 text-[10px] opacity-75">{f.lineCount}L</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-3 lg:col-span-4 min-w-0">
                  <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5">
                    <Search className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                    <input
                      type="text"
                      value={symbolQuery}
                      onChange={(e) => setSymbolQuery(e.target.value)}
                      placeholder="Search functions, classes, queries..."
                      className="w-full bg-transparent text-xs text-[var(--ink-primary)] focus:outline-none"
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
                            ? 'border-[#DC415F] bg-[#FDF2F4] text-[#18181B]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono font-bold">{sym.signature}</span>
                          <span className="shrink-0 rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px]">
                            L{sym.startLine}-{sym.endLine}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] opacity-75">{sym.beginnerSummary}</p>
                      </button>
                    ))}
                    {filteredSymbols.length === 0 && (
                      <p className="p-2 text-xs text-[var(--ink-secondary)]">No matching symbols found.</p>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-3 lg:col-span-5 min-w-0">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold text-[var(--ink-secondary)]">
                    <span className="truncate font-mono">{selectedFilePath}</span>
                    <span>Line Preview</span>
                  </div>
                  <pre className="max-h-[280px] overflow-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 font-mono text-[11px] leading-relaxed text-[var(--ink-primary)]">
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

      {/* Language Picker + Sample Strip + Live Editor & Visual Stage */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* 14-Language Selector */}
          <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 sm:w-auto">
            <label className="text-xs font-bold text-[var(--ink-secondary)]" htmlFor="lang-select">
              Language:
            </label>
            <select
              id="lang-select"
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value as ProgrammingLanguage)}
              aria-label="Programming language"
              className="w-full min-w-0 max-w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-2 text-xs font-bold text-[var(--ink-primary)] sm:w-auto"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.label} — {lang.badgeText}
                </option>
              ))}
            </select>
            <span className="hidden md:inline-block rounded-full bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] text-[var(--ink-secondary)]">
              {currentLangDef.summary}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void handleRunTrace()}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#B82E49] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {running ? 'Tracing Steps...' : 'Run & Animate'}
          </button>
        </div>

        {/* Examples Strip across 14 languages */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="shrink-0 text-xs font-bold text-[var(--ink-secondary)] mr-1">Examples:</span>
          {CODE_SAMPLES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setLanguage(s.language);
                setCode(s.code);
                void handleRunTrace(s.code, s.language);
              }}
              className={`shrink-0 rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors ${
                language === s.language && code === s.code
                  ? 'border-[#DC415F] bg-[#DC415F] text-white'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)] hover:border-[#DC415F]'
              }`}
            >
              <span className="mr-1 opacity-70 uppercase text-[10px]">
                {LANGUAGE_MAP[s.language].shortLabel}
              </span>
              {s.title}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-5 min-w-0">
            <CodeEditorPane
              code={code}
              language={language}
              activeLine={trace?.events[stepIdx]?.line}
              errorLine={trace?.error?.line}
              onChange={handleEditorChange}
              themeMode={themeMode}
            />
          </div>
          <div className="xl:col-span-7 min-w-0">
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
