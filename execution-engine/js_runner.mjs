/**
 * Deterministic Sandboxed JavaScript & TypeScript Execution & Visual Trace Engine.
 * - For TypeScript, validates and transpiles via the local TypeScript compiler.
 * - Runs inside an isolated Node `vm` context with zero filesystem/network access.
 * - Produces rich ExecutionEvent records (variables, math, conditions, loops, arrays, functions, errors).
 */

import vm from 'node:vm';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const MAX_STEPS = 320;

let tsCompiler = null;
try {
  tsCompiler = require('../frontend/node_modules/typescript/lib/typescript.js');
} catch {
  tsCompiler = null;
}

function safeRepr(val, depth = 0) {
  if (depth > 2) return '...';
  if (val === undefined) return 'undefined';
  if (val === null) return 'null';
  if (typeof val === 'string') return JSON.stringify(val.slice(0, 120));
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    return (
      '[' +
      val.slice(0, 15).map((x) => safeRepr(x, depth + 1)).join(', ') +
      (val.length > 15 ? ', ...' : '') +
      ']'
    );
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val)
      .slice(0, 8)
      .map(([k, v]) => `${k}: ${safeRepr(v, depth + 1)}`);
    return `{ ${entries.join(', ')} }`;
  }
  return String(val);
}

function stripBasicTypeScript(source) {
  // Fallback only if typescript compiler package isn't found
  return source
    .replace(/\b(interface|type)\s+\w+[^{;]*(\{[^}]*\}|;)/g, '')
    .replace(/:\s*(?:number|string|boolean|any|void|unknown|never|object|\w+\[\]|Array<[^>]+>)(?=\s*[=,){;])/g, '');
}

function transpileTypeScript(source) {
  if (!tsCompiler) {
    return { jsCode: stripBasicTypeScript(source), error: null };
  }
  const result = tsCompiler.transpileModule(source, {
    reportDiagnostics: true,
    compilerOptions: {
      target: tsCompiler.ScriptTarget.ES2020,
      module: tsCompiler.ModuleKind.None,
      removeComments: false,
      strict: false,
    },
  });
  if (result.diagnostics && result.diagnostics.length > 0) {
    const diag = result.diagnostics[0];
    const msg = tsCompiler.flattenDiagnosticMessageText(diag.messageText, '\n');
    let line = 1;
    if (diag.file && typeof diag.start === 'number') {
      line = diag.file.getLineAndCharacterOfPosition(diag.start).line + 1;
    }
    return {
      jsCode: null,
      error: {
        errorType: 'TypeScriptSyntaxError',
        message: msg,
        line,
        friendlyExplanation: `TypeScript could not understand the syntax on line ${line}: ${msg}`,
        suggestedFix: 'Check types, colons, parentheses, or braces on the highlighted line.',
      },
    };
  }
  return { jsCode: result.outputText, error: null };
}

function extractTrackedVars(source) {
  const varNames = new Set();
  const declRegex = /\b(?:let|const|var)\s+([a-zA-Z_$][\w$]*)/g;
  let m;
  while ((m = declRegex.exec(source)) !== null) {
    varNames.add(m[1]);
  }
  // Also extract function parameter names
  const fnParamRegex = /\bfunction\s+[a-zA-Z_$][\w$]*\s*\(([^)]*)\)/g;
  while ((m = fnParamRegex.exec(source)) !== null) {
    const params = m[1].split(',');
    for (const p of params) {
      const clean = p.trim().split('=')[0].split(':')[0].trim();
      if (/^[a-zA-Z_$][\w$]*$/.test(clean)) varNames.add(clean);
    }
  }
  return Array.from(varNames);
}

function instrumentJsLines(source) {
  const lines = source.split(/\r?\n/);
  const out = [];
  const trackedVars = extractTrackedVars(source);

  const snapshotExpr = () =>
    `{ ${trackedVars
      .map((v) => `${JSON.stringify(v)}: (typeof ${v} !== 'undefined' ? ${v} : undefined)`)
      .join(', ')} }`;

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const raw = lines[i];
    const trimmed = raw.trim();

    if (
      trimmed &&
      !trimmed.startsWith('//') &&
      !trimmed.startsWith('/*') &&
      !trimmed.startsWith('*')
    ) {
      const fnMatch = trimmed.match(/^function\s+([a-zA-Z_$][\w$]*)\s*\(/);
      if (fnMatch && trimmed.endsWith('{')) {
        out.push(raw);
        out.push(
          `__traceEnter(${lineNo}, ${JSON.stringify(fnMatch[1])}, ${JSON.stringify(trimmed)}, () => (${snapshotExpr()}));`
        );
        continue;
      }
      const retMatch = trimmed.match(/^return(?:\s+(.*))?;?$/);
      if (retMatch) {
        const expr = retMatch[1] ? retMatch[1].replace(/;$/, '') : 'undefined';
        out.push(
          `return __traceReturn(${lineNo}, ${JSON.stringify(trimmed)}, (${expr}), () => (${snapshotExpr()}));`
        );
        continue;
      }
    }

    out.push(raw);

    if (
      trimmed &&
      !trimmed.startsWith('//') &&
      !trimmed.startsWith('/*') &&
      !trimmed.startsWith('*') &&
      !trimmed.startsWith('}') &&
      !trimmed.startsWith('else') &&
      !trimmed.startsWith('function ') &&
      (trimmed.endsWith(';') || trimmed.endsWith('{'))
    ) {
      out.push(`__traceStep(${lineNo}, ${JSON.stringify(trimmed)}, () => (${snapshotExpr()}));`);
    }
  }
  return out.join('\n');
}

function detectMathOnLine(codeLine, prevVars, varsObj) {
  const m = codeLine.match(
    /^(?:(?:let|const|var)\s+)?([a-zA-Z_$][\w$]*)\s*=\s*([^;]+?);?$/
  );
  if (!m) return null;
  const targetVar = m[1];
  const rhs = m[2].trim();
  const binMatch = rhs.match(/^([a-zA-Z0-9_$.[\]]+)\s*([+\-*/%])\s*([a-zA-Z0-9_$.[\]]+)$/);
  if (!binMatch) return null;
  const leftExpr = binMatch[1];
  const op = binMatch[2];
  const rightExpr = binMatch[3];
  const leftVal = leftExpr in prevVars ? prevVars[leftExpr] : leftExpr;
  const rightVal = rightExpr in prevVars ? prevVars[rightExpr] : rightExpr;
  const resVal = targetVar in varsObj ? safeRepr(varsObj[targetVar]) : '?';
  return {
    targetVar,
    operator: op,
    leftOperand: {
      label: leftExpr,
      value: String(leftVal),
      sourceVar: leftExpr in prevVars ? leftExpr : undefined,
    },
    rightOperand: {
      label: rightExpr,
      value: String(rightVal),
      sourceVar: rightExpr in prevVars ? rightExpr : undefined,
    },
    resultValue: resVal,
    expression: rhs,
  };
}

function runTrace(source, language = 'javascript') {
  const startMs = performance.now();
  const events = [];
  const stdout = [];
  let prevVars = {};
  let prevArrays = {};
  const detectedConcepts = new Set();
  const callStackNames = ['main'];
  const callGraphNodes = { main: { id: 'main', label: 'main', calls: 1, maxDepth: 1 } };
  const callGraphEdges = new Map();
  const loopCounts = new Map();

  let executableSource = source;
  if (language === 'typescript') {
    const trans = transpileTypeScript(source);
    if (trans.error) {
      return {
        success: false,
        language,
        executionMode: 'native_vm',
        capabilityNote: 'Live TypeScript Transpiler + Node VM',
        limitations: 'Static type-checking across external npm packages is not included.',
        totalSteps: 1,
        events: [
          {
            stepIndex: 0,
            eventType: 'error',
            line: trans.error.line,
            codeLine: source.split(/\r?\n/)[trans.error.line - 1]?.trim() || '',
            timestampMs: 1,
            explanation: {
              beginner: trans.error.friendlyExplanation,
              intermediate: trans.error.message,
              advanced: trans.error.message,
            },
            conceptTag: 'error',
            stack: [],
            heap: [],
            linkedLists: [],
            stdout: [],
            changedVariables: [],
            errorDetail: trans.error,
            animationMetadata: { durationMs: 1400, emphasis: 'crash', soundCue: 'error' },
          },
        ],
        callGraph: { nodes: [], edges: [] },
        complexityEstimate: { time: 'N/A', space: 'N/A', rationale: 'Syntax error.' },
        detectedConcepts: ['error'],
        error: trans.error,
        executionTimeMs: Number((performance.now() - startMs).toFixed(2)),
      };
    }
    executableSource = trans.jsCode;
  }

  const snapshotMemory = (varsObj, currentLine) => {
    const locals = [];
    const heap = [];
    let objIdx = 1;
    for (const [k, v] of Object.entries(varsObj)) {
      if (v === undefined || typeof v === 'function') continue;
      let refId;
      if (Array.isArray(v)) {
        detectedConcepts.add('array');
        refId = `obj_${objIdx++}`;
        heap.push({
          id: refId,
          kind: 'list',
          typeName: 'Array',
          label: k,
          value: v.map((x) => safeRepr(x)),
          elements: v.slice(0, 30).map((item, index) => ({ index, display: safeRepr(item) })),
        });
      } else if (v && typeof v === 'object') {
        refId = `obj_${objIdx++}`;
        heap.push({
          id: refId,
          kind: 'object',
          typeName: 'Object',
          label: k,
          value: safeRepr(v),
        });
      }
      locals.push({
        name: k,
        value: safeRepr(v),
        displayValue: safeRepr(v),
        typeName: Array.isArray(v) ? 'Array' : typeof v,
        scope: callStackNames[callStackNames.length - 1] || 'main',
        heapRefId: refId,
      });
    }
    const stack = callStackNames.map((fnName, depth) => ({
      frameId: `frame_${depth}_${fnName}`,
      functionName: fnName,
      line: currentLine,
      depth,
      args: {},
      locals: depth === callStackNames.length - 1 ? locals : [],
      isActive: depth === callStackNames.length - 1,
    }));
    return { stack, heap };
  };

  const sandbox = {
    console: {
      log: (...args) => {
        stdout.push(args.map((a) => (typeof a === 'object' ? safeRepr(a) : String(a))).join(' '));
      },
    },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    __traceEnter: (line, fnName, codeLine, getVars) => {
      if (events.length >= MAX_STEPS) throw new Error(`Step limit (${MAX_STEPS}) reached.`);
      const caller = callStackNames[callStackNames.length - 1] || 'main';
      callStackNames.push(fnName);
      detectedConcepts.add('function');
      if (callStackNames.filter((n) => n === fnName).length > 1) {
        detectedConcepts.add('recursion');
      }
      const node = callGraphNodes[fnName] || { id: fnName, label: fnName, calls: 0, maxDepth: 0 };
      node.calls += 1;
      node.maxDepth = Math.max(node.maxDepth, callStackNames.length);
      callGraphNodes[fnName] = node;
      const edgeKey = `${caller}->${fnName}`;
      callGraphEdges.set(edgeKey, (callGraphEdges.get(edgeKey) || 0) + 1);

      let varsObj = {};
      try {
        varsObj = getVars();
      } catch {
        varsObj = {};
      }
      const mem = snapshotMemory(varsObj, line);
      events.push({
        stepIndex: events.length,
        eventType: 'function_call',
        line,
        codeLine,
        timestampMs: Number((performance.now() - startMs).toFixed(2)),
        explanation: {
          beginner: `Entered function \`${fnName}()\`. A new temporary workspace opens on the call stack.`,
          intermediate: `Invoked ${fnName}() (stack depth ${callStackNames.length}).`,
          advanced: `Call frame ${fnName} pushed at line ${line}.`,
        },
        conceptTag: 'function',
        stack: mem.stack,
        heap: mem.heap,
        linkedLists: [],
        stdout: [...stdout],
        changedVariables: [],
        animationMetadata: { durationMs: 1450, emphasis: 'highlight', soundCue: 'call' },
      });
    },
    __traceReturn: (line, codeLine, retVal, getVars) => {
      if (events.length >= MAX_STEPS) throw new Error(`Step limit (${MAX_STEPS}) reached.`);
      const fnName = callStackNames[callStackNames.length - 1] || 'function';
      let varsObj = {};
      try {
        varsObj = getVars();
      } catch {
        varsObj = {};
      }
      const mem = snapshotMemory(varsObj, line);
      const retRepr = safeRepr(retVal);
      events.push({
        stepIndex: events.length,
        eventType: 'function_return',
        line,
        codeLine,
        timestampMs: Number((performance.now() - startMs).toFixed(2)),
        explanation: {
          beginner: `Function \`${fnName}\` finished and returned ${retRepr} back to its caller.`,
          intermediate: `${fnName}() returned ${retRepr}.`,
          advanced: `Popped stack frame ${fnName}; return=${retRepr}.`,
        },
        conceptTag: 'function',
        stack: mem.stack,
        heap: mem.heap,
        linkedLists: [],
        stdout: [...stdout],
        changedVariables: [],
        animationMetadata: { durationMs: 1450, emphasis: 'return', soundCue: 'return' },
      });
      if (callStackNames.length > 1) callStackNames.pop();
      return retVal;
    },
    __traceStep: (line, codeLine, getVars) => {
      if (events.length >= MAX_STEPS) {
        throw new Error(`Step limit (${MAX_STEPS}) reached.`);
      }
      let varsObj = {};
      try {
        varsObj = getVars();
      } catch {
        varsObj = {};
      }
      const currRepr = {};
      const currArrays = {};
      const changed = [];
      for (const [k, v] of Object.entries(varsObj)) {
        if (v === undefined || typeof v === 'function') continue;
        const r = safeRepr(v);
        currRepr[k] = r;
        if (prevVars[k] !== r) changed.push(k);
        if (Array.isArray(v)) {
          currArrays[k] = v.slice(0, 30).map((x) => safeRepr(x));
        }
      }

      let eventType = 'variable_update';
      let conceptTag = 'variable';
      let beginnerMsg = `Executed line ${line}: ${codeLine}`;
      let mathDetail;
      let conditionDetail;
      let loopDetail;
      let arrayDetail;
      let soundCue = 'update';

      if (codeLine.startsWith('for') || codeLine.startsWith('while')) {
        const count = (loopCounts.get(line) || 0) + 1;
        loopCounts.set(line, count);
        eventType = count === 1 ? 'loop_init' : 'loop_iteration';
        conceptTag = 'loop';
        detectedConcepts.add('loop');
        const loopType = codeLine.startsWith('for') ? 'for' : 'while';
        const condMatch = codeLine.match(/\(([^)]+)\)/);
        loopDetail = {
          loopId: `loop_${line}`,
          loopType,
          counterVar: changed[0],
          counterValue: changed[0] ? currRepr[changed[0]] : undefined,
          iteration: count,
          condition: condMatch ? condMatch[1] : undefined,
          conditionResult: true,
        };
        beginnerMsg = `Loop round #${count}: checking condition and running the loop body.`;
        soundCue = 'branch_true';
      } else if (codeLine.startsWith('if')) {
        eventType = 'condition_eval';
        conceptTag = 'condition';
        detectedConcepts.add('condition');
        const condMatch = codeLine.match(/if\s*\(([^)]+)\)/);
        const expr = condMatch ? condMatch[1] : 'condition';
        conditionDetail = {
          expression: expr,
          result: true,
          takenBranch: 'if',
          skippedReason: 'The condition evaluated to true, so execution entered this block.',
        };
        beginnerMsg = `Checked \`${expr}\` — it passed, so we step inside this block.`;
        soundCue = 'branch_true';
      } else if (codeLine.includes('console.log')) {
        eventType = 'print_output';
        conceptTag = 'io';
        beginnerMsg = `Printed output to the console: ${stdout[stdout.length - 1] ?? ''}`;
      } else {
        // Check array updates
        for (const [arrName, elems] of Object.entries(currArrays)) {
          const oldElems = prevArrays[arrName];
          if (oldElems && JSON.stringify(oldElems) !== JSON.stringify(elems)) {
            eventType = 'array_update';
            conceptTag = 'array';
            const diffIdx = elems
              .map((v, idx) => (oldElems[idx] !== v ? idx : -1))
              .filter((idx) => idx >= 0);
            arrayDetail = {
              varName: arrName,
              operation: elems.length > oldElems.length ? 'insert' : 'update',
              indices: diffIdx.length ? diffIdx : [elems.length - 1],
              values: diffIdx.map((i) => elems[i]),
              elements: elems,
            };
            beginnerMsg = `Updated array \`${arrName}\` -> ${currRepr[arrName]}.`;
            break;
          }
        }

        if (!arrayDetail && changed.length > 0) {
          const maybeMath = detectMathOnLine(codeLine, prevVars, varsObj);
          if (maybeMath) {
            eventType = 'math_operation';
            conceptTag = 'math';
            detectedConcepts.add('math');
            mathDetail = maybeMath;
            beginnerMsg = `Calculated \`${maybeMath.leftOperand.value} ${maybeMath.operator} ${maybeMath.rightOperand.value}\` = ${maybeMath.resultValue}, and stored it in \`${maybeMath.targetVar}\`.`;
            soundCue = 'math';
          } else {
            const name = changed[0];
            const isNew = !(name in prevVars);
            eventType = isNew ? 'variable_create' : 'variable_update';
            detectedConcepts.add('variable');
            soundCue = isNew ? 'create' : 'update';
            beginnerMsg = isNew
              ? `Created box \`${name}\` and placed ${currRepr[name]} inside it.`
              : `Updated \`${name}\` from ${prevVars[name]} to ${currRepr[name]}.`;
          }
        }
      }

      const mem = snapshotMemory(varsObj, line);
      events.push({
        stepIndex: events.length,
        eventType,
        line,
        codeLine,
        timestampMs: Number((performance.now() - startMs).toFixed(2)),
        explanation: {
          beginner: beginnerMsg,
          intermediate: `${eventType} at line ${line}: ${codeLine}`,
          advanced: `${language.toUpperCase()} VM step ${events.length} (line ${line})`,
        },
        conceptTag,
        stack: mem.stack,
        heap: mem.heap,
        linkedLists: [],
        stdout: [...stdout],
        changedVariables: changed,
        mathDetail,
        conditionDetail,
        loopDetail,
        arrayDetail,
        animationMetadata: {
          durationMs: 1350,
          emphasis: changed.length > 0 ? 'highlight' : 'normal',
          soundCue,
        },
      });
      prevVars = currRepr;
      prevArrays = currArrays;
    },
  };

  let error = null;
  try {
    const instrumented = instrumentJsLines(executableSource);
    const context = vm.createContext(sandbox);
    vm.runInContext(instrumented, context, { timeout: 2500, filename: 'user_code.js' });
  } catch (err) {
    let line = 1;
    if (err && typeof err.stack === 'string') {
      const m = err.stack.match(/user_code\.js:(\d+)/);
      if (m) line = Math.max(1, Number(m[1]));
    }
    const errName = err.name || 'Error';
    const errMsg = err.message || String(err);
    error = {
      errorType: errName,
      message: errMsg,
      line,
      friendlyExplanation: `${language === 'typescript' ? 'TypeScript' : 'JavaScript'} stopped with ${errName}: ${errMsg}`,
      suggestedFix:
        errName === 'ReferenceError'
          ? 'Make sure the variable or function is declared with `let`, `const`, or `function` before using it.'
          : 'Check variable names, loop bounds, and punctuation on the highlighted line.',
    };
    events.push({
      stepIndex: events.length,
      eventType: 'error',
      line,
      codeLine: source.split(/\r?\n/)[line - 1]?.trim() || '',
      timestampMs: Number((performance.now() - startMs).toFixed(2)),
      explanation: {
        beginner: error.friendlyExplanation,
        intermediate: error.message,
        advanced: error.message,
      },
      conceptTag: 'error',
      stack: [],
      heap: [],
      linkedLists: [],
      stdout: [...stdout],
      changedVariables: [],
      errorDetail: error,
      animationMetadata: { durationMs: 1500, emphasis: 'crash', soundCue: 'error' },
    });
  }

  if (!error && events.length > 0) {
    const last = events[events.length - 1];
    events.push({
      stepIndex: events.length,
      eventType: 'program_end',
      line: last.line,
      codeLine: '',
      timestampMs: Number((performance.now() - startMs).toFixed(2)),
      explanation: {
        beginner: `${language === 'typescript' ? 'TypeScript' : 'JavaScript'} program finished cleanly!`,
        intermediate: `Completed in ${events.length} traced steps.`,
        advanced: 'VM execution finished with 0 errors.',
      },
      conceptTag: 'io',
      stack: last.stack,
      heap: last.heap,
      linkedLists: [],
      stdout: [...stdout],
      changedVariables: [],
      animationMetadata: { durationMs: 1300, emphasis: 'return', soundCue: 'complete' },
    });
  }

  return {
    success: !error,
    language,
    executionMode: 'native_vm',
    capabilityNote:
      language === 'typescript'
        ? 'Live TypeScript Transpiler + Node VM'
        : 'Live Isolated Node.js VM',
    limitations:
      language === 'typescript'
        ? 'Transpiles TypeScript syntax and runs live in Node VM; external npm packages are disabled in the sandbox.'
        : 'Runs standard JavaScript in an isolated VM; browser DOM APIs and network modules are disabled.',
    totalSteps: events.length,
    events,
    callGraph: {
      nodes: Object.values(callGraphNodes),
      edges: Array.from(callGraphEdges.entries()).map(([k, count]) => {
        const [from, to] = k.split('->');
        return { from, to, count };
      }),
    },
    complexityEstimate: {
      time: detectedConcepts.has('loop') ? 'O(n)' : 'O(1)',
      space: 'O(1) – O(n)',
      rationale: detectedConcepts.has('loop') ? 'Contains iterative loop structure.' : 'Direct statements.',
    },
    detectedConcepts: Array.from(detectedConcepts),
    error,
    executionTimeMs: Number((performance.now() - startMs).toFixed(2)),
  };
}

const raw = fs.readFileSync(0, 'utf8');
let code = raw;
let language = 'javascript';
try {
  const parsed = JSON.parse(raw);
  if (typeof parsed.code === 'string') code = parsed.code;
  if (typeof parsed.language === 'string') language = parsed.language;
} catch {
  // raw code fallback
}

process.stdout.write(JSON.stringify(runTrace(code, language)));
