import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Code2, Database, Globe, Search } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '@shared/languages';
import type { LanguageDefinition, ProgrammingLanguage } from '@shared/types';
import type { RuntimeLanguageInfo } from '../services/api';

interface Props {
  value: ProgrammingLanguage;
  onChange: (lang: ProgrammingLanguage) => void;
  runtimeCatalog?: RuntimeLanguageInfo[];
  allowedCategories?: Array<'executable' | 'query' | 'markup_style'>;
  ariaLabel?: string;
  compact?: boolean;
}

const CATEGORY_LABELS: Record<LanguageDefinition['category'], string> = {
  executable: 'Executable Programming Languages',
  query: 'Database & Query Language',
  markup_style: 'Markup & Styling (Live Preview)',
};

export const LanguageSelector: React.FC<Props> = ({
  value,
  onChange,
  runtimeCatalog = [],
  allowedCategories = ['executable', 'query', 'markup_style'],
  ariaLabel = 'Select programming language',
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);

  const runtimeMap = useMemo(() => {
    const map: Record<string, RuntimeLanguageInfo> = {};
    runtimeCatalog.forEach((r) => {
      map[r.id] = r;
    });
    return map;
  }, [runtimeCatalog]);

  const currentDef = useMemo(
    () => SUPPORTED_LANGUAGES.find((l) => l.id === value) || SUPPORTED_LANGUAGES[0],
    [value]
  );

  const currentRuntime = runtimeMap[currentDef.id];

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [open]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = SUPPORTED_LANGUAGES.filter((l) => {
      if (!allowedCategories.includes(l.category)) return false;
      if (!q) return true;
      return (
        l.label.toLowerCase().includes(q) ||
        l.id.toLowerCase().includes(q) ||
        l.badgeText.toLowerCase().includes(q) ||
        l.extensions.some((ext) => ext.includes(q))
      );
    });
    return allowedCategories
      .map((cat) => ({
        category: cat,
        title: CATEGORY_LABELS[cat],
        items: list.filter((i) => i.category === cat),
      }))
      .filter((g) => g.items.length > 0);
  }, [query, allowedCategories]);

  return (
    <div ref={rootRef} className="relative inline-block min-w-[180px] max-w-full">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={ariaLabel}
        aria-expanded={open}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 ${
          compact ? 'py-1.5 text-xs' : 'py-2 text-xs'
        } font-bold text-[var(--ink-primary)] hover:border-[#DC415F] transition-colors`}
      >
        <span className="flex items-center gap-1.5 truncate">
          {currentDef.category === 'query' ? (
            <Database className="h-3.5 w-3.5 shrink-0 text-[#DC415F]" />
          ) : currentDef.category === 'markup_style' ? (
            <Globe className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
          ) : (
            <Code2 className="h-3.5 w-3.5 shrink-0 text-[#DC415F]" />
          )}
          <span className="truncate">{currentDef.label}</span>
          <span
            className={`hidden sm:inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
              currentRuntime && !currentRuntime.executionSupported
                ? 'bg-[#FFFBEB] text-[#92400E]'
                : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
            }`}
          >
            {currentRuntime ? currentRuntime.runtimeLabel : currentDef.badgeText}
          </span>
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)]" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 z-50 mt-1.5 w-[290px] sm:w-[340px] max-w-[90vw] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 shadow-xl space-y-2"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--ink-secondary)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Python, C++, Java, SQL, Kotlin..."
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--ink-primary)] focus:border-[#DC415F] focus:outline-none"
            />
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2.5 pr-0.5">
            {grouped.length === 0 ? (
              <div className="p-3 text-center text-xs text-[var(--ink-secondary)]">
                No matching language found.
              </div>
            ) : (
              grouped.map((group) => (
                <div key={group.category} className="space-y-1">
                  <div className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-[var(--ink-secondary)]">
                    {group.title}
                  </div>
                  {group.items.map((lang) => {
                    const rt = runtimeMap[lang.id];
                    const supported = rt ? rt.executionSupported : lang.executionMode !== 'runtime_unavailable';
                    const isSelected = lang.id === value;
                    return (
                      <button
                        key={lang.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onChange(lang.id);
                          setOpen(false);
                          setQuery('');
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                          isSelected
                            ? 'bg-[#FDF2F4] dark:bg-[#2A151B]/60 text-[#DC415F] dark:text-[#F5B0BE]'
                            : 'hover:bg-[var(--bg-muted)] text-[var(--ink-primary)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold flex items-center gap-1.5">
                            <span>{lang.label}</span>
                            <span className="font-mono text-[10px] font-normal text-[var(--ink-secondary)]">
                              {lang.extensions[0]}
                            </span>
                          </div>
                          <div className="text-[10px] text-[var(--ink-secondary)] truncate">
                            {rt ? rt.runtimeLabel : lang.badgeText}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                              supported
                                ? 'bg-[#ECFDF5] text-[#065F46]'
                                : 'bg-[#FFFBEB] text-[#B45309]'
                            }`}
                          >
                            {supported ? (lang.category === 'markup_style' ? 'Preview' : lang.category === 'query' ? 'SQLite' : 'Ready') : 'No Runtime'}
                          </span>
                          {isSelected && <Check className="h-3.5 w-3.5 text-[#DC415F]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
