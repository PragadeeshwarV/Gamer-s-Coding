import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CodeBlockProps {
  lang: string;
  code: string;
}

const CODE_KEYWORDS = new Set([
  'def', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or', 'True', 'False', 'None',
  'class', 'import', 'from', 'as', 'try', 'except', 'with', 'pass', 'break', 'continue', 'lambda', 'yield',
  'function', 'const', 'let', 'var', 'async', 'await', 'export', 'new', 'this', 'switch', 'case', 'default',
  'int', 'float', 'double', 'char', 'void', 'bool', 'string', 'public', 'private', 'static', 'struct', 'include',
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'CREATE', 'TABLE', 'UPDATE', 'SET', 'DELETE', 'JOIN', 'ON',
  'fn', 'mut', 'pub', 'impl', 'func', 'package', 'println', 'print', 'console',
]);

function highlightCodeLine(line: string, lineIdx: number): React.ReactNode {
  const tokenRegex = /(#.*$|\/\/.*$|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenKey = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = '';
    if (token.startsWith('#') || token.startsWith('//')) {
      cls = 'text-[#94A3B8] italic';
    } else if (token.startsWith('"') || token.startsWith("'")) {
      cls = 'text-[#86EFAC]';
    } else if (/^\d/.test(token)) {
      cls = 'text-[#FDE68A]';
    } else if (CODE_KEYWORDS.has(token) || CODE_KEYWORDS.has(token.toUpperCase())) {
      cls = 'text-[#93C5FD] font-semibold';
    }
    parts.push(
      cls ? (
        <span key={`${lineIdx}-${tokenKey++}`} className={cls}>
          {token}
        </span>
      ) : (
        <React.Fragment key={`${lineIdx}-${tokenKey++}`}>{token}</React.Fragment>
      )
    );
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts.length > 0 ? parts : '\u00A0';
}

const HighlightedCodeBlock: React.FC<CodeBlockProps> = ({ lang, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-[#1E293B] bg-[#0F172A] text-[#E2E8F0]">
      <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#1E293B]/70 px-3 py-1.5 text-[11px]">
        <span className="font-mono font-semibold uppercase tracking-wide text-[#94A3B8]">
          {lang || 'code'}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#CBD5E1] hover:bg-[#334155]"
        >
          {copied ? <Check className="h-3 w-3 text-[#4ADE80]" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed">
        <code>
          {code.split('\n').map((line, i) => (
            <div key={i} className="table-row">
              <span className="table-cell select-none pr-3 text-right text-[10px] text-[#475569]">
                {i + 1}
              </span>
              <span className="table-cell whitespace-pre">{highlightCodeLine(line, i)}</span>
            </div>
          ))}
        </code>
      </pre>
    </div>
  );
};

function renderInlineMarkdown(text: string, isUserBubble: boolean): React.ReactNode[] {
  const inlineRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = inlineRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={k++}
          className={`rounded px-1.5 py-0.5 font-mono text-[12px] ${
            isUserBubble
              ? 'bg-white/20 text-white'
              : 'bg-[var(--bg-surface)] text-[#DC415F] dark:text-[#F5B0BE] border border-[var(--border-hairline)]'
          }`}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={k++} className="font-bold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={k++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = inlineRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function renderMarkdownBlocks(segment: string, isUserBubble: boolean, baseKey: string): React.ReactNode[] {
  const lines = segment.split('\n');
  const out: React.ReactNode[] = [];
  let i = 0;
  let blockIdx = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    if (/^#{1,3}\s+/.test(trimmed)) {
      const level = trimmed.match(/^(#{1,3})/)?.[1].length || 3;
      const headingText = trimmed.replace(/^#{1,3}\s+/, '');
      const sizeClass = level === 1 ? 'text-base' : level === 2 ? 'text-[15px]' : 'text-sm';
      out.push(
        <h4 key={`${baseKey}-h-${blockIdx++}`} className={`mt-2 mb-1 font-extrabold ${sizeClass}`}>
          {renderInlineMarkdown(headingText, isUserBubble)}
        </h4>
      );
      i++;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      out.push(
        <ul key={`${baseKey}-ul-${blockIdx++}`} className="my-1.5 list-disc space-y-1 pl-5">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item, isUserBubble)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      out.push(
        <ol key={`${baseKey}-ol-${blockIdx++}`} className="my-1.5 list-decimal space-y-1 pl-5">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item, isUserBubble)}</li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^#{1,3}\s+/.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    out.push(
      <p key={`${baseKey}-p-${blockIdx++}`} className="my-1 leading-relaxed">
        {paraLines.map((pl, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <br />}
            {renderInlineMarkdown(pl, isUserBubble)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return out;
}

export const ChatMessageContent: React.FC<{ content: string; isUserBubble?: boolean }> = ({
  content,
  isUserBubble = false,
}) => {
  if (!content) return null;
  const fenceRegex = /```([A-Za-z0-9_+#-]*)\r?\n([\s\S]*?)```/g;
  const elements: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let segIdx = 0;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      const before = content.slice(lastIndex, match.index);
      elements.push(...renderMarkdownBlocks(before, isUserBubble, `seg-${segIdx++}`));
    }
    elements.push(
      <HighlightedCodeBlock
        key={`code-${segIdx++}`}
        lang={match[1] || 'code'}
        code={match[2].replace(/\n$/, '')}
      />
    );
    lastIndex = fenceRegex.lastIndex;
  }

  if (lastIndex < content.length) {
    elements.push(...renderMarkdownBlocks(content.slice(lastIndex), isUserBubble, `seg-${segIdx++}`));
  }

  return <div className="space-y-1 text-sm">{elements}</div>;
};
