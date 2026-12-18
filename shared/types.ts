export type ProgrammingLanguage =
  | 'python'
  | 'c'
  | 'cpp'
  | 'java'
  | 'javascript'
  | 'typescript'
  | 'dart'
  | 'go'
  | 'rust'
  | 'php'
  | 'csharp'
  | 'ruby'
  | 'kotlin'
  | 'swift'
  | 'sql'
  | 'html'
  | 'css';

export type LearningLevel = 'beginner' | 'intermediate' | 'advanced';

export type ExecutionMode =
  | 'native_vm'
  | 'native_compiler'
  | 'sqlite_memory'
  | 'dom_preview'
  | 'educational_interpreter'
  | 'runtime_unavailable';

export interface LanguageDefinition {
  id: ProgrammingLanguage;
  label: string;
  shortLabel: string;
  category: 'executable' | 'query' | 'markup_style';
  monacoLanguage: string;
  extensions: string[];
  executionMode: ExecutionMode;
  badgeText: string;
  summary: string;
  defaultTemplate: string;
  limitations?: string;
}

export type ExecutionEventType =
  | 'program_start'
  | 'variable_create'
  | 'variable_update'
  | 'math_operation'
  | 'condition_eval'
  | 'loop_init'
  | 'loop_iteration'
  | 'loop_exit'
  | 'function_declare'
  | 'function_call'
  | 'function_return'
  | 'array_access'
  | 'array_update'
  | 'array_swap'
  | 'array_insert'
  | 'array_delete'
  | 'linked_list_node_create'
  | 'linked_list_pointer_move'
  | 'linked_list_update'
  | 'object_create'
  | 'pointer_link'
  | 'sql_query'
  | 'dom_render'
  | 'print_output'
  | 'error'
  | 'program_end';

export interface VariableSnapshot {
  name: string;
  value: unknown;
  displayValue: string;
  typeName: string;
  scope: string;
  heapRefId?: string;
  pointsToVar?: string;
  addressLabel?: string;
  changed?: boolean;
  previousDisplayValue?: string;
}

export interface StackFrameSnapshot {
  frameId: string;
  functionName: string;
  line: number;
  depth: number;
  args: Record<string, string>;
  locals: VariableSnapshot[];
  returnValue?: string;
  isActive: boolean;
}

export interface HeapObjectSnapshot {
  id: string;
  kind: 'list' | 'dict' | 'object' | 'node' | 'tree_node' | 'set' | 'tuple';
  typeName: string;
  label: string;
  value: unknown;
  fields?: Record<string, { display: string; refId?: string }>;
  elements?: Array<{ index: number; display: string; refId?: string }>;
}

export interface LinkedListVisualNode {
  id: string;
  label: string;
  value: string;
  nextId: string | null;
  pointers: string[];
  highlighted?: boolean;
}

export interface LinkedListVisualState {
  nodes: LinkedListVisualNode[];
  headVar?: string;
  activeEdge?: { fromId: string; toId: string | null; pointerName: string };
}

export interface MathOperationDetail {
  targetVar: string;
  operator: string;
  leftOperand: { label: string; value: string; sourceVar?: string };
  rightOperand?: { label: string; value: string; sourceVar?: string };
  resultValue: string;
  expression: string;
}

export interface ConditionDetail {
  expression: string;
  result: boolean;
  takenBranch: 'if' | 'elif' | 'else' | 'loop_continue' | 'loop_exit';
  skippedReason: string;
}

export interface LoopDetail {
  loopId: string;
  loopType: 'for' | 'while';
  counterVar?: string;
  counterValue?: string;
  iteration: number;
  iterableLength?: number;
  activeIndex?: number;
  condition?: string;
  conditionResult?: boolean;
}

export interface ArrayOperationDetail {
  varName: string;
  operation: 'create' | 'access' | 'update' | 'swap' | 'insert' | 'delete' | 'compare';
  indices: number[];
  values: string[];
  elements: string[];
}

export interface SqlTableSnapshot {
  name: string;
  columns: string[];
  rows: Array<Array<string | number | null>>;
  highlightedRowIndices?: number[];
}

export interface SqlQueryDetail {
  statement: string;
  operation: 'CREATE' | 'INSERT' | 'SELECT' | 'UPDATE' | 'DELETE' | 'OTHER';
  tables: SqlTableSnapshot[];
  resultColumns?: string[];
  resultRows?: Array<Array<string | number | null>>;
  rowCount: number;
}

export interface WebDomNode {
  id: string;
  tag: string;
  attrs?: Record<string, string>;
  text?: string;
  depth: number;
  highlighted?: boolean;
}

export interface WebCssRule {
  selector: string;
  declarations: Record<string, string>;
  highlighted?: boolean;
}

export interface WebPreviewDetail {
  mode: 'html' | 'css';
  htmlDocument: string;
  domNodes: WebDomNode[];
  cssRules: WebCssRule[];
  activeSelector?: string;
  boxModel?: {
    margin: string;
    border: string;
    padding: string;
    width?: string;
    background?: string;
    color?: string;
  };
}

export interface ErrorDetail {
  errorType: string;
  message: string;
  line: number;
  friendlyExplanation: string;
  suggestedFix: string;
  fixedSnippet?: string;
}

export interface ExecutionEvent {
  stepIndex: number;
  eventType: ExecutionEventType;
  line: number;
  codeLine: string;
  timestampMs: number;
  explanation: {
    beginner: string;
    intermediate: string;
    advanced: string;
  };
  conceptTag:
    | 'variable'
    | 'math'
    | 'loop'
    | 'condition'
    | 'function'
    | 'array'
    | 'linked_list'
    | 'memory'
    | 'error'
    | 'io'
    | 'sql'
    | 'web';
  stack: StackFrameSnapshot[];
  heap: HeapObjectSnapshot[];
  linkedLists: LinkedListVisualState[];
  stdout: string[];
  changedVariables: string[];
  mathDetail?: MathOperationDetail;
  conditionDetail?: ConditionDetail;
  loopDetail?: LoopDetail;
  arrayDetail?: ArrayOperationDetail;
  sqlDetail?: SqlQueryDetail;
  webDetail?: WebPreviewDetail;
  errorDetail?: ErrorDetail;
  animationMetadata: {
    durationMs: number;
    emphasis: 'normal' | 'highlight' | 'branch' | 'return' | 'crash';
    soundCue?:
      | 'create'
      | 'update'
      | 'math'
      | 'branch_true'
      | 'branch_false'
      | 'call'
      | 'return'
      | 'error'
      | 'complete';
  };
}

export interface ExecutionTraceResponse {
  success: boolean;
  language: ProgrammingLanguage;
  executionMode?: ExecutionMode;
  capabilityNote?: string;
  limitations?: string;
  totalSteps: number;
  events: ExecutionEvent[];
  callGraph: {
    nodes: Array<{ id: string; label: string; calls: number; maxDepth: number }>;
    edges: Array<{ from: string; to: string; count: number }>;
  };
  complexityEstimate: {
    time: string;
    space: string;
    rationale: string;
  };
  detectedConcepts: string[];
  error?: ErrorDetail;
  executionTimeMs: number;
}

export interface SentenceBreakdown {
  id: string;
  sentence: string;
  role: 'context' | 'requirement' | 'input' | 'output' | 'constraint' | 'example';
  highlightedTerms: Array<{
    term: string;
    meaning: string;
    conceptId?: string;
  }>;
  beginnerTranslation: string;
  visualCue: string;
}

export interface QuestionExampleVisual {
  title: string;
  inputDisplay: string;
  outputDisplay: string;
  explanation: string;
  visualType: 'array' | 'linked_list' | 'tree' | 'dp_table' | 'hash_map' | 'pointers';
  initialState: Record<string, unknown>;
  steps: Array<{
    label: string;
    state: Record<string, unknown>;
  }>;
}

export interface QuestionAnalysisResponse {
  title: string;
  difficulty: 'Beginner' | 'Easy' | 'Medium' | 'Hard';
  coreGoal: string;
  plainEnglishSummary: string;
  sentences: SentenceBreakdown[];
  inputs: Array<{ name: string; type: string; description: string }>;
  outputs: Array<{ type: string; description: string }>;
  constraints: Array<{ rule: string; whyItMatters: string }>;
  terminology: Array<{ term: string; beginnerDefinition: string; visualAnalogy: string }>;
  examples: QuestionExampleVisual[];
  approaches: Array<{
    name: string;
    intuition: string;
    timeComplexity: string;
    spaceComplexity: string;
    pseudocodeSteps: string[];
  }>;
  guidedQuestions: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    hint: string;
    explanation: string;
  }>;
  hints: string[];
  starterCode: {
    python: string;
    javascript: string;
  };
  testHarnessCode: {
    python: string;
  };
}

export interface CodebaseSymbol {
  id: string;
  name: string;
  kind: 'function' | 'class' | 'method' | 'variable' | 'import' | 'query' | 'selector' | 'tag';
  filePath: string;
  startLine: number;
  endLine: number;
  signature: string;
  docstring?: string;
  calls: string[];
  calledBy: string[];
  complexityScore: number;
  beginnerSummary: string;
}

export interface CodebaseFileNode {
  path: string;
  name: string;
  language: string;
  lineCount: number;
  imports: string[];
  symbols: CodebaseSymbol[];
  previewSnippet: string;
}

export interface CodebaseAnalysisResponse {
  projectName: string;
  totalFiles: number;
  totalLines: number;
  files: CodebaseFileNode[];
  architectureFlow: Array<{
    step: number;
    label: string;
    symbolId?: string;
    filePath: string;
    description: string;
  }>;
  dependencyEdges: Array<{ from: string; to: string; label?: string }>;
  callGraphEdges: Array<{ from: string; to: string; fromFile: string; toFile: string }>;
  entryPoints: string[];
  overviewSummary: string;
}

export interface TutorMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface TutorRequest {
  question: string;
  level: LearningLevel;
  code?: string;
  language?: ProgrammingLanguage;
  currentStep?: ExecutionEvent | null;
  problemTitle?: string;
  provider?: 'offline' | 'openai' | 'gemini' | 'anthropic_compatible';
  apiKey?: string;
  model?: string;
}
