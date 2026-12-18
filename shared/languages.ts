import type { LanguageDefinition, ProgrammingLanguage } from './types';

export const SUPPORTED_LANGUAGES: LanguageDefinition[] = [
  {
    id: 'python',
    label: 'Python 3',
    shortLabel: 'Python',
    category: 'executable',
    monacoLanguage: 'python',
    extensions: ['.py'],
    executionMode: 'native_vm',
    badgeText: 'Live Python VM',
    summary: 'Full AST + sys.settrace execution with Stack, Heap, custom stdin, and test cases.',
    defaultTemplate:
      "name = input()\ndef greet(who):\n    return f'Hello, {who}!'\n\nprint(greet(name or 'Coder'))\n",
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    shortLabel: 'JS',
    category: 'executable',
    monacoLanguage: 'javascript',
    extensions: ['.js', '.jsx', '.mjs'],
    executionMode: 'native_vm',
    badgeText: 'Live Node VM',
    summary: 'Isolated Node.js VM tracer with variables, loops, functions, arrays, and unit tests.',
    defaultTemplate:
      "function add(a, b) {\n  return a + b;\n}\nconsole.log('Sum =', add(4, 6));\n",
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    shortLabel: 'TS',
    category: 'executable',
    monacoLanguage: 'typescript',
    extensions: ['.ts', '.tsx'],
    executionMode: 'native_vm',
    badgeText: 'Live TS Transpile + VM',
    summary: 'Transpiles TypeScript types safely and runs step by step in Node VM.',
    limitations: 'External npm packages are excluded from the sandbox.',
    defaultTemplate:
      "function square(n: number): number {\n  return n * n;\n}\nconst values: number[] = [2, 4, 6];\nconsole.log(values.map(square).join(', '));\n",
  },
  {
    id: 'java',
    label: 'Java',
    shortLabel: 'Java',
    category: 'executable',
    monacoLanguage: 'java',
    extensions: ['.java'],
    executionMode: 'native_compiler',
    badgeText: 'JDK Compiler / Tracer',
    summary: 'Compiles with javac when available on host, or runs step-by-step in our sandbox tracer.',
    limitations: 'External Maven/Gradle packages are disabled in the sandbox.',
    defaultTemplate:
      'public class Main {\n    public static void main(String[] args) {\n        int sum = 0;\n        for (int i = 1; i <= 5; i++) sum += i;\n        System.out.println("Sum = " + sum);\n    }\n}\n',
  },
  {
    id: 'c',
    label: 'C',
    shortLabel: 'C',
    category: 'executable',
    monacoLanguage: 'c',
    extensions: ['.c', '.h'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core C Tracer',
    summary: 'Traces C variables, pointers (& and *), arrays, loops, functions, and printf.',
    limitations: 'Uses our isolated C subset interpreter when gcc is absent.',
    defaultTemplate:
      '#include <stdio.h>\nint main() {\n    int total = 0;\n    for (int i = 1; i <= 5; i++) total += i;\n    printf("Total = %d\\n", total);\n    return 0;\n}\n',
  },
  {
    id: 'cpp',
    label: 'C++',
    shortLabel: 'C++',
    category: 'executable',
    monacoLanguage: 'cpp',
    extensions: ['.cpp', '.cc', '.cxx', '.hpp'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core C++ Tracer',
    summary: 'Traces C++ variables, vectors/arrays, loops, functions, and cout output.',
    limitations: 'Uses our isolated C++ subset interpreter when g++ is absent.',
    defaultTemplate:
      '#include <iostream>\n#include <vector>\nusing namespace std;\nint main() {\n    vector<int> nums = {2, 4, 6};\n    cout << "Count = " << nums.size() << endl;\n    return 0;\n}\n',
  },
  {
    id: 'csharp',
    label: 'C#',
    shortLabel: 'C#',
    category: 'executable',
    monacoLanguage: 'csharp',
    extensions: ['.cs'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core C# Tracer',
    summary: 'Traces C# variables, lists, loops, methods, and Console.WriteLine.',
    limitations: 'Runs core C# constructs without external NuGet dependencies.',
    defaultTemplate:
      'using System;\nclass Program {\n    static void Main() {\n        int[] nums = {3, 6, 9};\n        Console.WriteLine("First = " + nums[0]);\n    }\n}\n',
  },
  {
    id: 'go',
    label: 'Go',
    shortLabel: 'Go',
    category: 'executable',
    monacoLanguage: 'go',
    extensions: ['.go'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core Go Tracer',
    summary: 'Traces Go variables (:=), slices, loops, functions, and fmt.Println.',
    limitations: 'Uses core Go subset when Go toolchain is absent; goroutines are excluded.',
    defaultTemplate:
      'package main\nimport "fmt"\nfunc main() {\n    nums := []int{2, 4, 6}\n    fmt.Println("Items =", len(nums))\n}\n',
  },
  {
    id: 'rust',
    label: 'Rust',
    shortLabel: 'Rust',
    category: 'executable',
    monacoLanguage: 'rust',
    extensions: ['.rs'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core Rust Tracer',
    summary: 'Traces Rust let/mut bindings, vec!/arrays, loops, and println!.',
    limitations: 'Uses core Rust subset when rustc is absent; crates and lifetimes are not compiled.',
    defaultTemplate:
      'fn main() {\n    let mut total = 0;\n    for i in 1..=5 {\n        total += i;\n    }\n    println!("Total = {}", total);\n}\n',
  },
  {
    id: 'php',
    label: 'PHP',
    shortLabel: 'PHP',
    category: 'executable',
    monacoLanguage: 'php',
    extensions: ['.php'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core PHP Tracer',
    summary: 'Traces PHP $variables, arrays, loops, functions, and echo output.',
    limitations: 'Uses core PHP subset when php CLI is absent; web globals are disabled.',
    defaultTemplate:
      '<?php\n$nums = [10, 20, 30];\necho "Count = " . count($nums);\n',
  },
  {
    id: 'dart',
    label: 'Dart',
    shortLabel: 'Dart',
    category: 'executable',
    monacoLanguage: 'dart',
    extensions: ['.dart'],
    executionMode: 'educational_interpreter',
    badgeText: 'Core Dart Tracer',
    summary: 'Traces Dart variables, lists, loops, functions, and print() output.',
    limitations: 'Flutter UI widgets are not rendered inside the execution sandbox.',
    defaultTemplate:
      'void main() {\n  var scores = [85, 92, 98];\n  print("Top score: ${scores[2]}");\n}\n',
  },
  {
    id: 'ruby',
    label: 'Ruby',
    shortLabel: 'Ruby',
    category: 'executable',
    monacoLanguage: 'ruby',
    extensions: ['.rb'],
    executionMode: 'runtime_unavailable',
    badgeText: 'Host Runtime Check',
    summary: 'Runs in isolated Ruby subprocess when `ruby` CLI is installed on the host.',
    limitations: 'Execution requires the `ruby` runtime on the host server; editor, syntax highlighting, and save remain available.',
    defaultTemplate:
      'def greet(name)\n  "Hello, #{name}!"\nend\n\nputs greet("Gamer")\n',
  },
  {
    id: 'kotlin',
    label: 'Kotlin',
    shortLabel: 'Kotlin',
    category: 'executable',
    monacoLanguage: 'kotlin',
    extensions: ['.kt', '.kts'],
    executionMode: 'runtime_unavailable',
    badgeText: 'Host Runtime Check',
    summary: 'Compiles and executes when `kotlinc` CLI is installed on the host.',
    limitations: 'Execution requires the `kotlinc` compiler on the host server; editor, syntax highlighting, and save remain available.',
    defaultTemplate:
      'fun main() {\n    val items = listOf(1, 2, 3)\n    println("Kotlin ready: ${items.sum()}")\n}\n',
  },
  {
    id: 'swift',
    label: 'Swift',
    shortLabel: 'Swift',
    category: 'executable',
    monacoLanguage: 'swift',
    extensions: ['.swift'],
    executionMode: 'runtime_unavailable',
    badgeText: 'Host Runtime Check',
    summary: 'Executes in isolated subprocess when `swift` CLI is installed on the host.',
    limitations: 'Execution requires the `swift` toolchain on the host server; editor, syntax highlighting, and save remain available.',
    defaultTemplate:
      'let nums = [2, 4, 6]\nprint("Count = \\(nums.count)")\n',
  },
  {
    id: 'sql',
    label: 'SQL (SQLite Practice DB)',
    shortLabel: 'SQL',
    category: 'query',
    monacoLanguage: 'sql',
    extensions: ['.sql'],
    executionMode: 'sqlite_memory',
    badgeText: 'Live SQLite Practice DB',
    summary: 'Executes DDL & SELECT queries against an isolated in-memory practice SQLite database.',
    limitations: 'Runs SQLite dialect safely in memory; ATTACH and filesystem pragmas are blocked.',
    defaultTemplate:
      "CREATE TABLE learners (id INTEGER PRIMARY KEY, name TEXT, score INT);\nINSERT INTO learners VALUES (1, 'Asha', 92), (2, 'Dev', 87);\nSELECT name, score FROM learners WHERE score >= 85 ORDER BY score DESC;\n",
  },
  {
    id: 'html',
    label: 'HTML (Live DOM Preview)',
    shortLabel: 'HTML',
    category: 'markup_style',
    monacoLanguage: 'html',
    extensions: ['.html', '.htm'],
    executionMode: 'dom_preview',
    badgeText: 'Sandboxed Live Preview',
    summary: 'Parses HTML tags into a DOM tree and renders a live sandboxed preview pane.',
    limitations: 'External network scripts/resources are sandboxed for safety.',
    defaultTemplate:
      '<div class="card">\n  <h1>Gamer\'s Coding</h1>\n  <p>Edit this markup to see live sandboxed HTML rendering.</p>\n  <button>Explore Roadmaps</button>\n</div>\n',
  },
  {
    id: 'css',
    label: 'CSS (Live Style Preview)',
    shortLabel: 'CSS',
    category: 'markup_style',
    monacoLanguage: 'css',
    extensions: ['.css'],
    executionMode: 'dom_preview',
    badgeText: 'Box Model + Style Preview',
    summary: 'Parses CSS rules, inspects Box Model properties, and renders live styled preview.',
    limitations: 'Plain CSS only (no SCSS/LESS compiler).',
    defaultTemplate:
      '.card {\n  background: #f0fdfa;\n  border: 2px solid #0f766e;\n  padding: 18px;\n  border-radius: 14px;\n  color: #134e4a;\n}\n',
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
