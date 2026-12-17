import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { GitBranch, Pause, Play, Plus, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import type { DsaVisualKind } from '@shared/dsaCurriculum';
import { SPRING_SNAPPY } from '@engine/themeTokens';

interface TreeNodeData {
  id: number;
  val: number | string;
  x: number;
  y: number;
  left?: number;
  right?: number;
  bf?: number;
}

const BINARY_TREE_NODES: TreeNodeData[] = [
  { id: 0, val: 10, x: 220, y: 36, left: 1, right: 2, bf: 0 },
  { id: 1, val: 5, x: 120, y: 106, left: 3, right: 4, bf: 0 },
  { id: 2, val: 15, x: 320, y: 106, left: 5, right: 6, bf: 0 },
  { id: 3, val: 2, x: 68, y: 176 },
  { id: 4, val: 7, x: 172, y: 176 },
  { id: 5, val: 12, x: 268, y: 176 },
  { id: 6, val: 20, x: 372, y: 176 },
];

const TRAVERSAL_ORDERS: Record<'inorder' | 'preorder' | 'postorder' | 'bfs', number[]> = {
  inorder: [3, 1, 4, 0, 5, 2, 6],
  preorder: [0, 1, 3, 4, 2, 5, 6],
  postorder: [3, 4, 1, 5, 6, 2, 0],
  bfs: [0, 1, 2, 3, 4, 5, 6],
};

const GRAPH_NODES = [
  { id: 'A', x: 210, y: 34 },
  { id: 'B', x: 105, y: 106 },
  { id: 'C', x: 315, y: 106 },
  { id: 'D', x: 105, y: 184 },
  { id: 'E', x: 315, y: 184 },
];

const GRAPH_EDGES: Array<[string, string]> = [
  ['A', 'B'],
  ['A', 'C'],
  ['B', 'D'],
  ['C', 'E'],
  ['B', 'C'],
];

const BFS_GRAPH_STEPS = [
  { active: 'A', visited: ['A'], frontier: ['A'], note: 'Start at node A; push A into the Queue.' },
  { active: 'B', visited: ['A', 'B', 'C'], frontier: ['B', 'C'], note: 'Pop A, discover neighbors B and C (layer 1).' },
  { active: 'C', visited: ['A', 'B', 'C', 'D'], frontier: ['C', 'D'], note: 'Pop B, discover neighbor D.' },
  { active: 'D', visited: ['A', 'B', 'C', 'D', 'E'], frontier: ['D', 'E'], note: 'Pop C, discover neighbor E.' },
  { active: 'E', visited: ['A', 'B', 'C', 'D', 'E'], frontier: [], note: 'Pop D and E — BFS visited every node layer by layer!' },
];

const DFS_GRAPH_STEPS = [
  { active: 'A', visited: ['A'], frontier: ['A'], note: 'Start at A; mark A visited.' },
  { active: 'B', visited: ['A', 'B'], frontier: ['A', 'B'], note: 'Dive deep from A into first neighbor B.' },
  { active: 'D', visited: ['A', 'B', 'D'], frontier: ['A', 'B', 'D'], note: 'Dive deep from B into D (dead end).' },
  { active: 'C', visited: ['A', 'B', 'D', 'C'], frontier: ['A', 'C'], note: 'Backtrack to B/A, then explore C.' },
  { active: 'E', visited: ['A', 'B', 'D', 'C', 'E'], frontier: ['A', 'C', 'E'], note: 'Dive from C into E — DFS complete!' },
];

interface Props {
  kind: DsaVisualKind;
  topicId?: string;
  reducedMotion?: boolean;
}

export const TreeGraphStage: React.FC<Props> = ({ kind, topicId, reducedMotion }) => {
  const [traversalMode, setTraversalMode] = useState<'inorder' | 'preorder' | 'postorder' | 'bfs'>('inorder');
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  // Interactive BST insert state
  const [bstSearchTarget, setBstSearchTarget] = useState<number>(7);
  // Interactive AVL rotation toggle
  const [avlBalanced, setAvlBalanced] = useState(false);
  // Interactive Heap state
  const [heapArr, setHeapArr] = useState<number[]>([5, 10, 30, 20, 50]);
  const [heapInput, setHeapInput] = useState('3');
  // Interactive Trie search
  const [triePrefix, setTriePrefix] = useState('ca');

  const isGraphMode = kind === 'graph' || kind === 'graph_traversal' || topicId === 'bfs' || topicId === 'dfs';
  const isDfs = topicId === 'dfs';
  const graphSteps = isDfs ? DFS_GRAPH_STEPS : BFS_GRAPH_STEPS;
  const treeOrder = TRAVERSAL_ORDERS[traversalMode];

  const totalSteps = isGraphMode
    ? graphSteps.length
    : kind === 'avl'
    ? 2
    : kind === 'trie'
    ? 3
    : treeOrder.length;

  useEffect(() => {
    setStepIdx(0);
    setPlaying(false);
  }, [kind, topicId, traversalMode]);

  useEffect(() => {
    if (!playing) return;
    if (stepIdx >= totalSteps - 1) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setStepIdx((i) => i + 1), 1100);
    return () => window.clearTimeout(t);
  }, [playing, stepIdx, totalSteps]);

  // Trie View
  if (kind === 'trie') {
    const words = ['cat', 'car', 'dog'];
    const matching = words.filter((w) => w.startsWith(triePrefix.toLowerCase()));
    return (
      <div className="space-y-4 rounded-2xl border border-[#0D9488]/35 bg-[#F0FDFA] p-4 dark:bg-[#042F2E]/40">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0F766E] dark:text-[#5EEAD4]">
            <GitBranch className="h-4 w-4" />
            Interactive Trie (Prefix Tree)
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label className="font-semibold">Type prefix:</label>
            <input
              value={triePrefix}
              onChange={(e) => setTriePrefix(e.target.value)}
              maxLength={4}
              className="w-24 rounded-lg border border-[#0D9488]/40 bg-white px-2.5 py-1 font-mono text-xs text-[#1C1917]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs">
            <div className="mb-2 font-bold text-[var(--ink-primary)]">Character Paths from Root</div>
            <div className="space-y-1.5 font-mono">
              <div>root → c → a → t (#)</div>
              <div>root → c → a → r (#)</div>
              <div>root → d → o → g (#)</div>
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs">
            <div className="mb-2 font-bold text-[#0F766E] dark:text-[#5EEAD4]">
              Autocomplete Matches for "{triePrefix}"
            </div>
            <div className="flex flex-wrap gap-1.5">
              {matching.length > 0 ? (
                matching.map((w) => (
                  <span key={w} className="rounded-lg bg-[#CCFBF1] px-2.5 py-1 font-mono font-bold text-[#0F766E]">
                    {w}
                  </span>
                ))
              ) : (
                <span className="italic text-[var(--ink-secondary)]">No stored words start with "{triePrefix}"</span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Heap View
  if (kind === 'heap') {
    const pushHeap = () => {
      const val = Number(heapInput);
      if (Number.isNaN(val)) return;
      const next = [...heapArr, val].sort((a, b) => a - b);
      setHeapArr(next);
    };
    const popMin = () => {
      if (heapArr.length === 0) return;
      setHeapArr((prev) => prev.slice(1));
    };
    return (
      <div className="space-y-4 rounded-2xl border border-[#0EA5E9]/35 bg-[#F0F9FF] p-4 dark:bg-[#0C4A6E]/35">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0369A1] dark:text-[#7DD3FC]">
            <GitBranch className="h-4 w-4" />
            Interactive Min-Heap (Tree + Array Sync)
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={heapInput}
              onChange={(e) => setHeapInput(e.target.value)}
              className="w-16 rounded-lg border border-[var(--border-hairline)] bg-white px-2 py-1 font-mono text-xs text-[#1C1917]"
            />
            <button
              type="button"
              onClick={pushHeap}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0284C7] px-2.5 py-1 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Push
            </button>
            <button
              type="button"
              onClick={popMin}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold"
            >
              Pop Min ({heapArr[0] ?? 'empty'})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {heapArr.map((v, i) => (
            <motion.div
              key={`${i}-${v}`}
              layout={!reducedMotion}
              className={`flex flex-col items-center rounded-xl border-2 px-3.5 py-2 font-mono ${
                i === 0
                  ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0C4A6E] font-bold'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
              }`}
            >
              <span className="text-sm font-bold">{v}</span>
              <span className="text-[10px] opacity-70">{i === 0 ? 'MIN (idx 0)' : `idx ${i}`}</span>
            </motion.div>
          ))}
        </div>
      </div>
    );
  }

  // AVL Tree Rotation Demo
  if (kind === 'avl') {
    const nodes = avlBalanced
      ? [
          { id: 0, val: 20, x: 220, y: 40, left: 1, right: 2, bf: 0 },
          { id: 1, val: 10, x: 130, y: 120, bf: 0 },
          { id: 2, val: 30, x: 310, y: 120, bf: 0 },
        ]
      : [
          { id: 0, val: 30, x: 270, y: 40, left: 1, bf: '+2' },
          { id: 1, val: 20, x: 190, y: 110, left: 2, bf: '+1' },
          { id: 2, val: 10, x: 110, y: 180, bf: '0' },
        ];
    return (
      <div className="space-y-3 rounded-2xl border border-[#10B981]/35 bg-[#ECFDF5] p-4 dark:bg-[#064E3B]/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-[#065F46] dark:text-[#6EE7B7]">
            AVL Self-Balancing Rotation Demo
          </div>
          <button
            type="button"
            onClick={() => setAvlBalanced((b) => !b)}
            className="rounded-xl bg-[#059669] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#047857]"
          >
            {avlBalanced ? 'Show Unbalanced (BF = +2)' : 'Perform Right Rotation → Balance!'}
          </button>
        </div>
        <svg viewBox="0 0 440 215" className="h-48 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          {nodes.map((n) =>
            n.left !== undefined ? (
              <line
                key={`e-${n.id}`}
                x1={n.x}
                y1={n.y}
                x2={nodes[n.left].x}
                y2={nodes[n.left].y}
                stroke="#10B981"
                strokeWidth="2.5"
              />
            ) : null
          )}
          {nodes.map((n) =>
            'right' in n && n.right !== undefined ? (
              <line
                key={`er-${n.id}`}
                x1={n.x}
                y1={n.y}
                x2={nodes[n.right].x}
                y2={nodes[n.right].y}
                stroke="#10B981"
                strokeWidth="2.5"
              />
            ) : null
          )}
          {nodes.map((n) => (
            <g key={n.id}>
              <circle cx={n.x} cy={n.y} r="20" fill={avlBalanced ? '#ECFDF5' : '#FEF3C7'} stroke="#059669" strokeWidth="2.5" />
              <text x={n.x} y={n.y + 4} textAnchor="middle" className="font-mono text-xs font-bold fill-[#1C1917]">
                {n.val}
              </text>
              <text x={n.x + 26} y={n.y - 8} className="font-mono text-[10px] font-bold fill-[#047857]">
                bf:{n.bf}
              </text>
            </g>
          ))}
        </svg>
      </div>
    );
  }

  // Graph / BFS / DFS Animated SVG Stage
  if (isGraphMode) {
    const cur = graphSteps[Math.min(stepIdx, graphSteps.length - 1)];
    return (
      <div className="space-y-3 rounded-2xl border border-[#0EA5E9]/35 bg-[#F0F9FF] p-4 dark:bg-[#0C4A6E]/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold text-[#0C4A6E] dark:text-[#BAE6FD]">
            {isDfs ? 'DFS (Depth-First Search — Go Deep)' : 'BFS (Breadth-First Search — Layer by Layer)'}
          </span>
          <span className="rounded-full bg-[#0284C7] px-2.5 py-0.5 text-xs font-bold text-white">
            Step {stepIdx + 1} / {graphSteps.length}
          </span>
        </div>

        <svg viewBox="0 0 420 220" className="h-52 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          {GRAPH_EDGES.map(([u, v]) => {
            const nu = GRAPH_NODES.find((n) => n.id === u)!;
            const nv = GRAPH_NODES.find((n) => n.id === v)!;
            const bothVisited = cur.visited.includes(u) && cur.visited.includes(v);
            return (
              <line
                key={`${u}-${v}`}
                x1={nu.x}
                y1={nu.y}
                x2={nv.x}
                y2={nv.y}
                stroke={bothVisited ? '#0284C7' : '#CBD5E1'}
                strokeWidth={bothVisited ? 3 : 2}
              />
            );
          })}
          {GRAPH_NODES.map((n) => {
            const isActive = cur.active === n.id;
            const isVisited = cur.visited.includes(n.id);
            return (
              <g key={n.id}>
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={isActive ? 22 : 19}
                  fill={isActive ? '#0284C7' : isVisited ? '#BAE6FD' : '#FFFFFF'}
                  stroke={isVisited ? '#0369A1' : '#94A3B8'}
                  strokeWidth="2.5"
                />
                <text
                  x={n.x}
                  y={n.y + 4}
                  textAnchor="middle"
                  className={`font-mono text-xs font-bold ${isActive ? 'fill-white' : 'fill-[#1C1917]'}`}
                >
                  {n.id}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs space-y-1">
          <div className="font-semibold text-[var(--ink-primary)]">{cur.note}</div>
          <div className="font-mono text-[11px] text-[#0369A1] dark:text-[#7DD3FC]">
            visited = [{cur.visited.join(', ')}] • {isDfs ? 'stack' : 'queue'} = [{cur.frontier.join(', ')}]
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setStepIdx(0);
            }}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => {
              setPlaying(false);
              setStepIdx((i) => Math.max(0, i - 1));
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold disabled:opacity-40"
          >
            <SkipBack className="h-3.5 w-3.5" /> Prev
          </button>
          <button
            type="button"
            onClick={() => {
              if (stepIdx >= graphSteps.length - 1) setStepIdx(0);
              setPlaying((p) => !p);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[#0284C7] px-3 py-1 text-xs font-semibold text-white"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            disabled={stepIdx >= graphSteps.length - 1}
            onClick={() => {
              setPlaying(false);
              setStepIdx((i) => Math.min(graphSteps.length - 1, i + 1));
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[#1C1917] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40"
          >
            Next <SkipForward className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // Binary Tree / BST / Tree Traversal Animated SVG Stage
  const activeVisitedIds = treeOrder.slice(0, stepIdx + 1);
  const currentNodeId = treeOrder[stepIdx] ?? 0;

  // BST Search Path highlight
  const bstPathIds: number[] = [];
  if (kind === 'bst') {
    let curId: number | undefined = 0;
    while (curId !== undefined) {
      bstPathIds.push(curId);
      const node: TreeNodeData = BINARY_TREE_NODES[curId];
      if (Number(node.val) === bstSearchTarget) break;
      curId = bstSearchTarget < Number(node.val) ? node.left : node.right;
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-[#059669]/35 bg-[#ECFDF5] p-4 dark:bg-[#064E3B]/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[#065F46] dark:text-[#6EE7B7]">
          <GitBranch className="h-4 w-4" />
          {kind === 'bst' ? 'Binary Search Tree (Left < Root < Right)' : 'Interactive Binary Tree & Traversals'}
        </div>

        {kind === 'bst' ? (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-semibold">Search target:</span>
            {[2, 7, 12, 20].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setBstSearchTarget(v)}
                className={`rounded-lg px-2 py-0.5 font-mono font-bold ${
                  bstSearchTarget === v ? 'bg-[#059669] text-white' : 'bg-white text-[#1C1917]'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1 text-xs">
            {(['inorder', 'preorder', 'postorder', 'bfs'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTraversalMode(mode)}
                className={`rounded-lg px-2.5 py-1 font-semibold uppercase ${
                  traversalMode === mode
                    ? 'bg-[#059669] text-white'
                    : 'bg-white text-[#065F46] border border-[#A7F3D0]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        )}
      </div>

      <svg viewBox="0 0 440 215" className="h-52 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        {BINARY_TREE_NODES.map((n) => (
          <React.Fragment key={`edges-${n.id}`}>
            {n.left !== undefined && (
              <line
                x1={n.x}
                y1={n.y}
                x2={BINARY_TREE_NODES[n.left].x}
                y2={BINARY_TREE_NODES[n.left].y}
                stroke={
                  (kind === 'bst' && bstPathIds.includes(n.id) && bstPathIds.includes(n.left)) ||
                  (kind !== 'bst' && activeVisitedIds.includes(n.left))
                    ? '#059669'
                    : '#CBD5E1'
                }
                strokeWidth="2.5"
              />
            )}
            {n.right !== undefined && (
              <line
                x1={n.x}
                y1={n.y}
                x2={BINARY_TREE_NODES[n.right].x}
                y2={BINARY_TREE_NODES[n.right].y}
                stroke={
                  (kind === 'bst' && bstPathIds.includes(n.id) && bstPathIds.includes(n.right)) ||
                  (kind !== 'bst' && activeVisitedIds.includes(n.right))
                    ? '#059669'
                    : '#CBD5E1'
                }
                strokeWidth="2.5"
              />
            )}
          </React.Fragment>
        ))}

        {BINARY_TREE_NODES.map((n) => {
          const isCurrent = kind === 'bst' ? Number(n.val) === bstSearchTarget : currentNodeId === n.id;
          const isSeen = kind === 'bst' ? bstPathIds.includes(n.id) : activeVisitedIds.includes(n.id);
          return (
            <g key={n.id}>
              <motion.circle
                cx={n.x}
                cy={n.y}
                r={isCurrent ? 21 : 18}
                animate={reducedMotion ? undefined : { scale: isCurrent ? 1.08 : 1 }}
                fill={isCurrent ? '#059669' : isSeen ? '#D1FAE5' : '#FFFFFF'}
                stroke={isSeen ? '#059669' : '#94A3B8'}
                strokeWidth="2.5"
              />
              <text
                x={n.x}
                y={n.y + 4}
                textAnchor="middle"
                className={`font-mono text-xs font-bold ${isCurrent ? 'fill-white' : 'fill-[#1C1917]'}`}
              >
                {n.val}
              </text>
              {n.id === 0 && (
                <text x={n.x + 25} y={n.y + 3} className="font-sans text-[10px] font-bold fill-[#059669]">
                  Root
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {kind === 'bst' ? (
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-mono">
          BST Search Path for {bstSearchTarget}:{' '}
          <strong>{bstPathIds.map((id) => BINARY_TREE_NODES[id].val).join(' → ')}</strong> (took {bstPathIds.length} steps!)
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setStepIdx(0);
              }}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => {
                setPlaying(false);
                setStepIdx((i) => Math.max(0, i - 1));
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold disabled:opacity-40"
            >
              <SkipBack className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              type="button"
              onClick={() => {
                if (stepIdx >= treeOrder.length - 1) setStepIdx(0);
                setPlaying((p) => !p);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#059669] px-3 py-1 text-xs font-semibold text-white"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              disabled={stepIdx >= treeOrder.length - 1}
              onClick={() => {
                setPlaying(false);
                setStepIdx((i) => Math.min(treeOrder.length - 1, i + 1));
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1C1917] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40"
            >
              Next <SkipForward className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="font-mono text-xs text-[#065F46] dark:text-[#A7F3D0]">
            Output: [{activeVisitedIds.map((id) => BINARY_TREE_NODES[id].val).join(', ')}]
          </div>
        </div>
      )}
    </div>
  );
};
