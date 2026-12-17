import type { LanguageDefinition, ProgrammingLanguage } from './types';

export const SUPPORTED_LANGUAGES: LanguageDefinition[] = [
  {
    id: 'python',
    label: 'Python 3',
    shortLabel: 'Python',
    monacoLanguage: 'python',
    extensions: ['.py'],
    executionMode: 'native_vm',
    badgeText: 'Live Native Tracer',
    summary: 'Full AST + sys.settrace line-by-line execution with Stack, Heap, Linked Lists, and Recursion.',
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    shortLabel: 'JS',
    monacoLanguage: 'javascript',
    extensions: ['.js', '.jsx', '.mjs'],
    executionMode: 'native_vm',
    badgeText: 'Live Native VM',
    summary: 'Isolated Node.js VM tracer with variables, loops, conditions, functions, and arrays.',
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    shortLabel: 'TS',
    monacoLanguage: 'typescript',
    extensions: ['.ts', '.tsx'],
    executionMode: 'native_vm',
    badgeText: 'Live TS Transpile + VM',
    summary: 'Validates TypeScript syntax, transpiles to JavaScript with line mapping, and runs live in Node VM.',
    limitations: 'Static type-checking across external npm packages is not included; runtime types are traced live.',
  },
  {
    id: 'java',
    label: 'Java',
    shortLabel: 'Java',
    monacoLanguage: 'java',
    extensions: ['.java'],
    executionMode: 'native_compiler',
    badgeText: 'JDK Compiler + Tracer',
    summary: 'Compiles with javac when available and traces variables, loops, methods, and arrays step by step.',
    limitations: 'External Maven/Gradle packages are disabled in the sandbox.',
  },
  {
    id: 'c',
    label: 'C',
    shortLabel: 'C',
    monacoLanguage: 'c',
    extensions: ['.c', '.h'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core C Tracer',
    summary: 'Traces C variables, pointers (& and *), arrays, loops, functions, and printf step by step.',
    limitations: 'Uses our safe educational C interpreter when gcc is absent; standard libc headers beyond stdio/stdlib are limited.',
  },
  {
    id: 'cpp',
    label: 'C++',
    shortLabel: 'C++',
    monacoLanguage: 'cpp',
    extensions: ['.cpp', '.cc', '.cxx', '.hpp'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core C++ Tracer',
    summary: 'Traces C++ variables, vectors/arrays, pointers, loops, functions, and cout step by step.',
    limitations: 'Uses our safe educational C++ interpreter when g++ is absent; advanced templates and external libraries are not compiled.',
  },
  {
    id: 'csharp',
    label: 'C#',
    shortLabel: 'C#',
    monacoLanguage: 'csharp',
    extensions: ['.cs'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core C# Tracer',
    summary: 'Traces C# variables, lists/arrays, loops, conditions, methods, and Console.WriteLine.',
    limitations: 'Runs in our educational C# subset interpreter for fast step-by-step visualization without heavy NuGet/MSBuild projects.',
  },
  {
    id: 'go',
    label: 'Go',
    shortLabel: 'Go',
    monacoLanguage: 'go',
    extensions: ['.go'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core Go Tracer',
    summary: 'Traces Go variables (:=), slices, loops, functions, and fmt.Println step by step.',
    limitations: 'Uses our educational Go interpreter when the Go toolchain is absent; goroutines/channels are not traced.',
  },
  {
    id: 'rust',
    label: 'Rust',
    shortLabel: 'Rust',
    monacoLanguage: 'rust',
    extensions: ['.rs'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core Rust Tracer',
    summary: 'Traces Rust let/mut bindings, vec!/arrays, ranges, functions, and println! step by step.',
    limitations: 'Uses our educational Rust interpreter when rustc is absent; full borrow-checker lifetimes and crates are not run.',
  },
  {
    id: 'php',
    label: 'PHP',
    shortLabel: 'PHP',
    monacoLanguage: 'php',
    extensions: ['.php'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core PHP Tracer',
    summary: 'Traces PHP $variables, indexed arrays, loops, functions, and echo output step by step.',
    limitations: 'Uses our educational PHP interpreter when php CLI is absent; web server globals ($_POST, DB extensions) are not emulated.',
  },
  {
    id: 'dart',
    label: 'Dart',
    shortLabel: 'Dart',
    monacoLanguage: 'dart',
    extensions: ['.dart'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core Dart Tracer',
    summary: 'Traces Dart variables, lists, loops, functions, and print() step by step.',
    limitations: 'Uses our educational Dart interpreter when Dart SDK is absent; Flutter widget trees are not rendered.',
  },
  {
    id: 'sql',
    label: 'SQL',
    shortLabel: 'SQL',
    monacoLanguage: 'sql',
    extensions: ['.sql'],
    executionMode: 'sqlite_memory',
    badgeText: 'Live SQLite Engine',
    summary: 'Runs real SQL statements in an in-memory SQLite database and animates tables and query results.',
    limitations: 'Uses SQLite dialect in memory; vendor-specific stored procedures are not supported.',
  },
  {
    id: 'html',
    label: 'HTML',
    shortLabel: 'HTML',
    monacoLanguage: 'html',
    extensions: ['.html', '.htm'],
    executionMode: 'dom_preview',
    badgeText: 'DOM Builder + Preview',
    summary: 'Parses HTML tags step by step, animates the DOM tree, and renders a live sandboxed page preview.',
    limitations: 'External network scripts/assets are sandboxed for safety.',
  },
  {
    id: 'css',
    label: 'CSS',
    shortLabel: 'CSS',
    monacoLanguage: 'css',
    extensions: ['.css'],
    executionMode: 'dom_preview',
    badgeText: 'Box Model + Live Style',
    summary: 'Parses selectors and rules step by step, animates the Box Model, and previews live styling on sample elements.',
    limitations: 'Preprocessors like SCSS/LESS must be plain CSS.',
  },
];

export const LANGUAGE_MAP: Record<ProgrammingLanguage, LanguageDefinition> = SUPPORTED_LANGUAGES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ProgrammingLanguage, LanguageDefinition>
);

export function detectLanguageFromFilename(filename: string): ProgrammingLanguage | null {
  const lower = filename.toLowerCase();
  for (const lang of SUPPORTED_LANGUAGES) {
    if (lang.extensions.some((ext) => lower.endsWith(ext))) {
      return lang.id;
    }
  }
  return null;
}

export const ALL_CODE_EXTENSIONS = SUPPORTED_LANGUAGES.flatMap((l) => l.extensions);
