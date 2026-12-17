/**
 * Deterministic Sandboxed JavaScript Execution & Visual Trace Engine.
 * Runs user JS inside an isolated Node `vm` context with zero filesystem/network
 * access and a strict timeout, producing structured ExecutionEvent records.
 */

import vm from 'node:vm';
import fs from 'node:fs';

const MAX_STEPS = 300;

function safeRepr(val) {
  if (val === undefined) return 'undefined';
  if (val === null) return 'null';
  if (typeof val === 'string') return JSON.stringify(val.slice(0, 120));
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    return '[' + val.slice(0, 15).map(safeRepr).join(', ') + (val.length > 15 ? ', ...' : '') + ']';
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val).slice(0, 8).map(([k, v]) => `${k}: ${safeRepr(v)}`);
    return `{ ${entries.join(', ')} }`;
  }
  return String(val);
}

function instrumentJsLines(source) {
  const lines = source.split(/\r?\n/);
  const out = [];
  const varNames = new Set();

  // Extract declared variable names so we can snapshot them per step
  const declRegex = /\b(?:let|const|var)\s+([a-zA-Z_$][\w$]*)/g;
  let m;
  while ((m = declRegex.exec(source)) !== null) {
    varNames.add(m[1]);
  }
  const trackedVars = Array.from(varNames);

  const snapshotExpr = () =>
    `{ ${trackedVars
      .map((v) => `${JSON.stringify(v)}: (typeof ${v} !== 'undefined' ? ${v} : undefined)`)
      .join(', ')} }`;

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const raw = lines[i];
    const trimmed = raw.trim();
    out.push(raw);
    if (
      trimmed &&
      !trimmed.startsWith('//') &&
      !trimmed.startsWith('/*') &&
      !trimmed.startsWith('*') &&
      !trimmed.startsWith('}') &&
      !trimmed.startsWith('else') &&
      (trimmed.endsWith(';') || trimmed.endsWith('{'))
    ) {
      out.push(`__traceStep(${lineNo}, ${JSON.stringify(trimmed)}, () => (${snapshotExpr()}));`);
    }
  }
  return out.join('\n');
}

function runTrace(source) {
  const startMs = performance.now();
  const events = [];
  const stdout = [];
  let prevVars = {};
  const detectedConcepts = new Set();

  const snapshotMemory = (varsObj) => {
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
          value: v.map(safeRepr),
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
        scope: 'main',
        heapRefId: refId,
      });
    }
    return {
      stack: [
        {
          frameId: 'frame_0_main',
          functionName: 'main',
          line: 1,
          depth: 0,
          args: {},
          locals,
          isActive: true,
        },
      ],
      heap,
    };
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
      const changed = [];
      for (const [k, v] of Object.entries(varsObj)) {
        if (v === undefined) continue;
        const r = safeRepr(v);
        currRepr[k] = r;
        if (prevVars[k] !== r) changed.push(k);
      }

      let eventType = 'variable_update';
      let conceptTag = 'variable';
      let beginnerMsg = `Executed line ${line}: ${codeLine}`;

      if (codeLine.startsWith('for') || codeLine.startsWith('while')) {
        eventType = 'loop_iteration';
        conceptTag = 'loop';
        detectedConcepts.add('loop');
        beginnerMsg = `Loop step at line ${line}: checking condition and running iteration.`;
      } else if (codeLine.startsWith('if')) {
        eventType = 'condition_eval';
        conceptTag = 'condition';
        detectedConcepts.add('condition');
        beginnerMsg = `Checked condition at line ${line}: entering the matching branch.`;
      } else if (codeLine.includes('console.log')) {
        eventType = 'print_output';
        conceptTag = 'io';
        beginnerMsg = `Printed output to the console: ${stdout[stdout.length - 1] ?? ''}`;
      } else if (changed.length > 0) {
        const name = changed[0];
        const isNew = !(name in prevVars);
        eventType = isNew ? 'variable_create' : 'variable_update';
        detectedConcepts.add('variable');
        beginnerMsg = isNew
          ? `Created variable \`${name}\` with value ${currRepr[name]}.`
          : `Updated \`${name}\` from ${prevVars[name]} to ${currRepr[name]}.`;
      }

      const mem = snapshotMemory(varsObj);
      events.push({
        stepIndex: events.length,
        eventType,
        line,
        codeLine,
        timestampMs: Number((performance.now() - startMs).toFixed(2)),
        explanation: {
          beginner: beginnerMsg,
          intermediate: `${eventType} at line ${line}: ${codeLine}`,
          advanced: `JS VM step ${events.length} (line ${line})`,
        },
        conceptTag,
        stack: mem.stack,
        heap: mem.heap,
        linkedLists: [],
        stdout: [...stdout],
        changedVariables: changed,
        animationMetadata: {
          durationMs: 550,
          emphasis: changed.length > 0 ? 'highlight' : 'normal',
          soundCue: eventType === 'variable_create' ? 'create' : 'update',
        },
      });
      prevVars = currRepr;
    },
  };

  let error = null;
  try {
    const instrumented = instrumentJsLines(source);
    const context = vm.createContext(sandbox);
    vm.runInContext(instrumented, context, { timeout: 2000, filename: 'user_code.js' });
  } catch (err) {
    error = {
      errorType: err.name || 'Error',
      message: err.message || String(err),
      line: 1,
      friendlyExplanation: `JavaScript stopped with ${err.name || 'Error'}: ${err.message}`,
      suggestedFix: 'Check variable declarations, loop bounds, and syntax on the highlighted line.',
    };
    events.push({
      stepIndex: events.length,
      eventType: 'error',
      line: 1,
      codeLine: '',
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
      animationMetadata: { durationMs: 650, emphasis: 'crash', soundCue: 'error' },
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
        beginner: 'JavaScript program finished cleanly!',
        intermediate: `Completed in ${events.length} traced steps.`,
        advanced: 'VM execution finished with 0 errors.',
      },
      conceptTag: 'io',
      stack: last.stack,
      heap: last.heap,
      linkedLists: [],
      stdout: [...stdout],
      changedVariables: [],
      animationMetadata: { durationMs: 600, emphasis: 'return', soundCue: 'complete' },
    });
  }

  return {
    success: !error,
    language: 'javascript',
    totalSteps: events.length,
    events,
    callGraph: {
      nodes: [{ id: 'main', label: 'main', calls: 1, maxDepth: 1 }],
      edges: [],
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
try {
  const parsed = JSON.parse(raw);
  if (typeof parsed.code === 'string') code = parsed.code;
} catch {
  // raw code fallback
}

process.stdout.write(JSON.stringify(runTrace(code)));
