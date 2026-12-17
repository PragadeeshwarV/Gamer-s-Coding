import React, { useEffect, useRef } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type { editor } from 'monaco-editor';
import type { ProgrammingLanguage } from '@shared/types';

interface Props {
  code: string;
  language: ProgrammingLanguage;
  activeLine?: number;
  errorLine?: number;
  onChange: (value: string) => void;
  height?: string;
}

export const CodeEditorPane: React.FC<Props> = ({
  code,
  language,
  activeLine,
  errorLine,
  onChange,
  height = '340px',
}) => {
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const decorationsRef = useRef<string[]>([]);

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
          className: 'bg-[#EFF6FF]',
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
          className: 'bg-[#FEE2E2]',
          overviewRuler: { color: '#DC2626', position: 4 },
        },
      });
    }

    decorationsRef.current = ed.deltaDecorations(decorationsRef.current, decs);
  }, [activeLine, errorLine]);

  return (
    <div className="overflow-hidden rounded-xl border border-[#E5DFD5] bg-white shadow-2xs">
      <Editor
        height={height}
        language={language}
        value={code}
        onChange={(v) => onChange(v ?? '')}
        onMount={handleMount}
        theme="vs"
        options={{
          minimap: { enabled: true },
          fontSize: 13.5,
          fontFamily: "'JetBrains Mono', monospace",
          lineNumbers: 'on',
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 4,
          padding: { top: 12, bottom: 12 },
          renderLineHighlight: 'all',
        }}
      />
    </div>
  );
};
