import React, { useEffect, useRef, useState } from 'react';
import Editor, { loader, type OnMount } from '@monaco-editor/react';
import type { editor } from 'monaco-editor';
import type { ProgrammingLanguage } from '@shared/types';
import { LANGUAGE_MAP } from '@shared/languages';

interface Props {
  code: string;
  language: ProgrammingLanguage;
  activeLine?: number;
  errorLine?: number;
  onChange: (value: string) => void;
  height?: string;
  themeMode?: 'light' | 'dark';
}

export const CodeEditorPane: React.FC<Props> = ({
  code,
  language,
  activeLine,
  errorLine,
  onChange,
  themeMode = 'light',
}) => {
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const decorationsRef = useRef<string[]>([]);
  const [monacoReady, setMonacoReady] = useState(false);

  useEffect(() => {
    let alive = true;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return () => {
        alive = false;
      };
    }

    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 1800) : null;

    fetch('https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs/loader.js', {
      method: 'HEAD',
      mode: 'no-cors',
      signal: ctrl?.signal,
    })
      .then(() => loader.init())
      .then(() => {
        if (alive) setMonacoReady(true);
      })
      .catch(() => {
        // Offline or CDN blocked: keep crisp built-in monospace editor active without page errors
        if (alive) setMonacoReady(false);
      })
      .finally(() => {
        if (timer !== null) window.clearTimeout(timer);
      });

    return () => {
      alive = false;
      if (timer !== null) window.clearTimeout(timer);
      ctrl?.abort();
    };
  }, []);

  const handleMount: OnMount = (ed) => {
    editorRef.current = ed;
  };

  useEffect(() => {
    const ed = editorRef.current;
    if (!ed) return;
    const decs: editor.IModelDeltaDecoration[] = [];

    if (activeLine && activeLine > 0) {
      decs.push({
        range: {
          startLineNumber: activeLine,
          startColumn: 1,
          endLineNumber: activeLine,
          endColumn: 1,
        },
        options: {
          isWholeLine: true,
          className: themeMode === 'dark' ? 'bg-[#1E3A8A]/45' : 'bg-[#DBEAFE]/70',
          glyphMarginClassName: 'bg-[#2563EB] rounded-full',
          overviewRuler: { color: '#2563EB', position: 4 },
        },
      });
      ed.revealLineInCenterIfOutsideViewport(activeLine);
    }

    if (errorLine && errorLine > 0) {
      decs.push({
        range: {
          startLineNumber: errorLine,
          startColumn: 1,
          endLineNumber: errorLine,
          endColumn: 1,
        },
        options: {
          isWholeLine: true,
          className: themeMode === 'dark' ? 'bg-[#7F1D1D]/50' : 'bg-[#FEE2E2]',
          overviewRuler: { color: '#DC2626', position: 4 },
        },
      });
    }

    decorationsRef.current = ed.deltaDecorations(decorationsRef.current, decs);
  }, [activeLine, errorLine, themeMode]);

  const monacoLang = LANGUAGE_MAP[language]?.monacoLanguage || 'plaintext';

  return (
    <div className="w-full min-w-0 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xs h-[250px] sm:h-[360px] lg:h-[410px]">
      {monacoReady ? (
        <Editor
          height="100%"
          language={monacoLang}
          value={code}
          onChange={(v) => onChange(v ?? '')}
          onMount={handleMount}
          theme={themeMode === 'dark' ? 'vs-dark' : 'vs'}
          options={{
            minimap: { enabled: false },
            fontSize: 13.5,
            fontFamily: "'JetBrains Mono', monospace",
            lineNumbers: 'on',
            lineNumbersMinChars: 3,
            folding: false,
            wordWrap: 'on',
            wrappingIndent: 'same',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 4,
            padding: { top: 10, bottom: 10 },
            renderLineHighlight: 'all',
            scrollbar: { alwaysConsumeMouseWheel: false },
          }}
        />
      ) : (
        <div className="flex h-full w-full flex-col">
          {(activeLine || errorLine) && (
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1 font-mono text-[11px] text-[var(--ink-secondary)]">
              <span>{language.toUpperCase()} EDITOR</span>
              <span>
                {errorLine ? `Error at line ${errorLine}` : `Active step line ${activeLine}`}
              </span>
            </div>
          )}
          <textarea
            aria-label={`${language} code editor`}
            value={code}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={false}
            className="h-full w-full resize-none bg-transparent p-3 font-mono text-[13px] leading-relaxed text-[var(--ink-primary)] focus:outline-none"
          />
        </div>
      )}
    </div>
  );
};
