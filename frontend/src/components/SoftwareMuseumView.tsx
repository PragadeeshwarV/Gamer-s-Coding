import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  Globe,
  HardDrive,
  Layers,
  Lock,
  Network,
  Pause,
  Play,
  RotateCcw,
  Server,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { DotMatrixWaveCanvas } from './scene3d/EditorialScenePrimitives';

interface Props {
  reducedMotion: boolean;
}

type MuseumCategory = 'hardware' | 'systems' | 'data' | 'ai_cloud';

interface ExhibitStep {
  title: string;
  caption: string;
  layerTag: string;
  activeNodeIndex: number;
  metrics: Array<{ label: string; value: string }>;
}

interface ExhibitSpec {
  id: string;
  index: string;
  category: MuseumCategory;
  topology: 'pipeline' | 'memory' | 'grid' | 'tree' | 'ring' | 'globe' | 'lattice';
  title: string;
  subtitle: string;
  summary: string;
  failureCase: string;
  accentHex: number;
  icon: React.ReactNode;
  steps: ExhibitStep[];
  quiz: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
}

const EXHIBITS: ExhibitSpec[] = [
  {
    id: 'cpu-pipeline',
    index: '01',
    category: 'hardware',
    topology: 'pipeline',
    title: 'CPU & Instruction Pipeline',
    subtitle: 'Fetch, decode, execute, write-back inside clocked silicon stages',
    summary: 'Modern CPUs overlap multiple instructions simultaneously across pipeline stages instead of finishing one instruction completely before starting the next.',
    failureCase: 'Branch misprediction flushes in-flight stages and wastes 12-20 clock cycles.',
    accentHex: 0xdc415f,
    icon: <Cpu className="h-4 w-4" />,
    steps: [
      { title: 'Instruction Fetch (IF)', caption: 'Program Counter (PC) reads raw opcode bytes from L1 instruction cache.', layerTag: 'L1-I Cache -> IR', activeNodeIndex: 0, metrics: [{ label: 'L1 Hit', value: '~4 cycles' }, { label: 'Width', value: '64-bit' }] },
      { title: 'Decode & Register Rename (ID)', caption: 'Control unit splits instruction into micro-ops and maps architectural registers.', layerTag: 'Decoder Unit', activeNodeIndex: 1, metrics: [{ label: 'Micro-ops', value: '4–6/cycle' }, { label: 'Hazards', value: 'Checked' }] },
      { title: 'Execute / ALU (EX)', caption: 'Arithmetic Logic Unit computes sums, shifts, and memory addresses in parallel.', layerTag: 'ALU Cluster', activeNodeIndex: 2, metrics: [{ label: 'Latency', value: '1 cycle' }, { label: 'Temp', value: '62°C' }] },
      { title: 'Commit & Write-Back (WB)', caption: 'Completed results retire in program order back to register file.', layerTag: 'Reorder Buffer', activeNodeIndex: 3, metrics: [{ label: 'IPC', value: '3.4' }, { label: 'Status', value: 'Retired' }] },
    ],
    quiz: {
      question: 'Why does instruction pipelining boost CPU throughput without doubling clock speed?',
      options: ['It removes RAM completely', 'Different pipeline stages process consecutive instructions concurrently', 'It skips decoding opcodes'],
      correctIndex: 1,
      explanation: 'Overlapping Fetch, Decode, Execute, and Write-Back allows multiple instructions to progress each clock tick.',
    },
  },
  {
    id: 'alu-logic-gates',
    index: '02',
    category: 'hardware',
    topology: 'grid',
    title: 'Logic Gates & ALU Silicon',
    subtitle: 'Boolean NAND, XOR & Half-Adders forming binary computation',
    summary: 'Every subtraction, hash, and floating-point shader reduces down to voltage rails switching billions of CMOS NAND/XOR transistors.',
    failureCase: 'Integer overflow wraps two-complement bits silently when carry-out bit is discarded.',
    accentHex: 0xf5b0be,
    icon: <Cpu className="h-4 w-4" />,
    steps: [
      { title: 'CMOS Voltage Rails', caption: '0V (LOW / 0) and 0.9V (HIGH / 1) switch pMOS and nMOS gates.', layerTag: 'Gate Oxide', activeNodeIndex: 0, metrics: [{ label: 'Node', value: '4nm' }, { label: 'Vcore', value: '0.92V' }] },
      { title: 'XOR Sum + AND Carry', caption: 'A full-adder combines two XOR gates and two AND gates to add binary bits + carry-in.', layerTag: 'Adder Tree', activeNodeIndex: 1, metrics: [{ label: 'Bit Width', value: '64-bit' }, { label: 'Delay', value: '0.25ns' }] },
      { title: 'Flag Register Update', caption: 'Zero, Negative, Overflow, and Carry flags update hardware condition codes.', layerTag: 'FLAGS Reg', activeNodeIndex: 2, metrics: [{ label: 'Zero Flag', value: 'ZF=0' }, { label: 'Carry', value: 'CF=1' }] },
    ],
    quiz: {
      question: 'Which two gates form a minimal 1-bit Half-Adder?',
      options: ['XOR for Sum and AND for Carry', 'OR for Sum and NOT for Carry', 'NOR only'],
      correctIndex: 0,
      explanation: '1+1 outputs Sum=0 (XOR) and Carry=1 (AND).',
    },
  },
  {
    id: 'memory-stack-heap',
    index: '03',
    category: 'hardware',
    topology: 'memory',
    title: 'Memory: Stack, Heap & Virtual Pages',
    subtitle: 'LIFO call frames, dynamic allocations & MMU address translation',
    summary: 'The stack moves a single pointer deterministically for function locals; the heap tracks free blocks across arbitrary lifetimes; virtual memory isolates every process.',
    failureCase: 'Unbounded recursion exhausts stack guard pages cleanly via StackOverflow; leaked heap blocks trigger OOM killer.',
    accentHex: 0xdc415f,
    icon: <Layers className="h-4 w-4" />,
    steps: [
      { title: 'Stack Frame Push', caption: 'Calling a function pushes return address and local variables onto contiguous high memory.', layerTag: 'RSP Frame', activeNodeIndex: 0, metrics: [{ label: 'Alloc Time', value: 'O(1)' }, { label: 'Guard', value: '8 MB' }] },
      { title: 'Heap Block Allocation', caption: 'Dynamic objects request arena slabs from the allocator (malloc / GC heap).', layerTag: 'Heap Arena', activeNodeIndex: 1, metrics: [{ label: 'Alloc Time', value: 'Amortized' }, { label: 'Fragment', value: '4.1%' }] },
      { title: 'TLB & Page Table Walk', caption: 'MMU translates virtual 4KB pages to physical DRAM frames via TLB cache.', layerTag: 'CR3 Page Table', activeNodeIndex: 2, metrics: [{ label: 'Page Size', value: '4 KB' }, { label: 'TLB Hit', value: '99.2%' }] },
    ],
    quiz: {
      question: 'Why is stack allocation usually faster than general heap allocation?',
      options: ['Stack memory lives inside SSD sectors', 'Stack only adjusts a contiguous stack pointer register', 'Heap variables cannot hold numbers'],
      correctIndex: 1,
      explanation: 'Pushing a stack frame moves SP monotonically, whereas heap allocation searches size bins and updates metadata.',
    },
  },
  {
    id: 'storage-ssd',
    index: '04',
    category: 'hardware',
    topology: 'grid',
    title: 'Storage, NVMe SSDs & File Systems',
    subtitle: 'NAND flash blocks, wear leveling, inodes & write-ahead journals',
    summary: 'SSDs erase entire multi-megabyte blocks before rewriting 4KB pages, coordinated by the Flash Translation Layer and OS filesystem journal.',
    failureCase: 'Power loss mid-inode rewrite corrupts directory trees unless journalled (ext4/NTFS/WAL).',
    accentHex: 0x60a5fa,
    icon: <HardDrive className="h-4 w-4" />,
    steps: [
      { title: 'Page Cache Writeback', caption: 'OS buffers dirty 4KB pages in RAM before flushing async I/O queues.', layerTag: 'VFS Page Cache', activeNodeIndex: 0, metrics: [{ label: 'RAM Hit', value: '0.1 us' }, { label: 'Queue', value: 'NVMe 64' }] },
      { title: 'NVMe Controller & FTL', caption: 'Controller maps logical LBA sectors to physical NAND dies with wear leveling.', layerTag: 'FTL Remap', activeNodeIndex: 1, metrics: [{ label: 'IOPS', value: '650k' }, { label: 'Wear', value: 'Balanced' }] },
      { title: 'Journal Commit & Fsync', caption: 'Metadata journal entries fsync safely before updating pointer tables.', layerTag: 'EXT4 Journal', activeNodeIndex: 2, metrics: [{ label: 'Durability', value: 'fsync' }, { label: 'CRC32', value: 'Valid' }] },
    ],
    quiz: {
      question: 'What guarantees durability if power fails halfway through saving a file?',
      options: ['CPU L1 Cache', 'Write-ahead metadata journaling + fsync', 'Monitor refresh rate'],
      correctIndex: 1,
      explanation: 'Journaling writes intended metadata changes sequentially first so incomplete updates replay cleanly on reboot.',
    },
  },
  {
    id: 'os-kernel',
    index: '05',
    category: 'systems',
    topology: 'ring',
    title: 'Operating Systems & Kernel Rings',
    subtitle: 'Privilege boundaries (Ring 3 vs Ring 0), syscalls & interrupts',
    summary: 'User programs never touch disks or NICs directly; every I/O crosses an explicit syscall trap into Kernel Space where isolation and scheduling live.',
    failureCase: 'Excessive tiny syscalls starve throughput via user/kernel context-switch TLB churn.',
    accentHex: 0xdc415f,
    icon: <Server className="h-4 w-4" />,
    steps: [
      { title: 'Ring 3 User Space', caption: 'Applications run isolated with restricted virtual address spaces and unprivileged instructions.', layerTag: 'Ring 3 Sandbox', activeNodeIndex: 0, metrics: [{ label: 'Privilege', value: 'CPL=3' }, { label: 'Safety', value: 'Isolated' }] },
      { title: 'SYSCALL Trap', caption: 'CPU saves user registers and enters kernel syscall table handler.', layerTag: 'Kernel Entry', activeNodeIndex: 1, metrics: [{ label: 'Overhead', value: '~120ns' }, { label: 'Table', value: 'sys_call' }] },
      { title: 'Driver & Interrupt Handler', caption: 'Kernel dispatches DMA requests and schedules waiting threads upon IRQ.', layerTag: 'DMA / IRQ', activeNodeIndex: 2, metrics: [{ label: 'IRQ Wait', value: 'Async' }, { label: 'CPL', value: '0' }] },
    ],
    quiz: {
      question: 'Why must user applications issue a syscall instead of reading raw disk sectors directly?',
      options: ['Hardware prevents Ring 3 user code from corrupting other processes or storage', 'User code cannot call functions', 'Disks only speak JSON'],
      correctIndex: 0,
      explanation: 'Ring 0 kernel checks permissions, enforces filesystem ACLs, and serializes hardware access safely.',
    },
  },
  {
    id: 'threads-concurrency',
    index: '06',
    category: 'systems',
    topology: 'pipeline',
    title: 'Processes, Threads & Concurrency',
    subtitle: 'Preemptive scheduling, mutex locks, atomics & event loops',
    summary: 'Threads share process heap memory while keeping independent stacks, requiring atomic primitives, mutexes, or single-threaded async event loops to prevent races.',
    failureCase: 'Lock acquisition order cycles (Thread A waits B, B waits A) freeze services in deadlock.',
    accentHex: 0xa78bfa,
    icon: <Layers className="h-4 w-4" />,
    steps: [
      { title: 'Scheduler Time Slice', caption: 'OS CFS/scheduler assigns runnable threads across CPU cores.', layerTag: 'Core Runqueue', activeNodeIndex: 0, metrics: [{ label: 'Quantum', value: '4 ms' }, { label: 'Switch', value: '~1.5 us' }] },
      { title: 'Atomic CAS / Mutex', caption: 'Hardware Compare-And-Swap arbitrates shared state updates safely.', layerTag: 'LOCK CMPXCHG', activeNodeIndex: 1, metrics: [{ label: 'Race Check', value: 'Safe' }, { label: 'Contention', value: 'Low' }] },
      { title: 'Async Event Loop (epoll/kqueue)', caption: 'Non-blocking I/O multiplexes thousands of sockets without extra thread stacks.', layerTag: 'Reactor Poll', activeNodeIndex: 2, metrics: [{ label: 'Sockets', value: '50k+' }, { label: 'Stacks', value: '1' }] },
    ],
    quiz: {
      question: 'What differentiates two threads inside the same process from two separate processes?',
      options: ['Threads share virtual address space and open descriptors; processes have isolated address spaces', 'Threads cannot run on multi-core CPUs', 'Processes share local variables'],
      correctIndex: 0,
      explanation: 'Threads share code, global variables, and heap memory while keeping separate stacks and register contexts.',
    },
  },
  {
    id: 'compilers-runtimes',
    index: '07',
    category: 'systems',
    topology: 'pipeline',
    title: 'Compilers, Bytecode & Runtimes',
    subtitle: 'Lexing, ASTs, SSA IR optimization, JIT tiers & garbage collection',
    summary: 'Source characters transform into tokens, Abstract Syntax Trees, SSA intermediate form, and either native machine code or JIT-compiled bytecode.',
    failureCase: 'Unbounded object graphs trigger Stop-The-World GC pauses violating P99 tail latency SLAs.',
    accentHex: 0xf5b0be,
    icon: <Terminal className="h-4 w-4" />,
    steps: [
      { title: 'Lexer & Parser -> AST', caption: 'Source text becomes structured syntax nodes with scope and type metadata.', layerTag: 'AST Graph', activeNodeIndex: 0, metrics: [{ label: 'Pass', value: 'Front-end' }, { label: 'Checks', value: 'Typecheck' }] },
      { title: 'SSA IR Optimization', caption: 'Constant folding, dead code elimination, and loop unrolling optimize IR.', layerTag: 'LLVM / IR', activeNodeIndex: 1, metrics: [{ label: 'Folded', value: 'Dead code' }, { label: 'Inlined', value: 'Hot fns' }] },
      { title: 'Machine Code & Runtime GC', caption: 'Emitter outputs ELF/PE binary or bytecode VM with generational GC.', layerTag: 'x86 / ARM64', activeNodeIndex: 2, metrics: [{ label: 'Target', value: 'Native' }, { label: 'GC', value: 'Generational' }] },
    ],
    quiz: {
      question: 'What is the role of Intermediate Representation (IR) in modern compilers like LLVM?',
      options: ['Displays UI themes', 'Decouples language front-ends from target CPU machine code optimization', 'Replaces RAM'],
      correctIndex: 1,
      explanation: 'Optimizers operate on a clean language/CPU-neutral SSA IR before lowering to x86, ARM, or WASM.',
    },
  },
  {
    id: 'networks-packets',
    index: '08',
    category: 'systems',
    topology: 'globe',
    title: 'Computer Networks & Packet Routing',
    subtitle: 'DNS resolution, TCP 3-way handshake, congestion windows & BGP hops',
    summary: 'Every packet hops dynamically across autonomous routers via IP headers while TCP guarantees ordered, lossless byte streams using ACKs and congestion control.',
    failureCase: 'High packet loss collapses TCP congestion windows, causing head-of-line stalling.',
    accentHex: 0xdc415f,
    icon: <Globe className="h-4 w-4" />,
    steps: [
      { title: 'DNS Lookup & Anycast', caption: 'Recursive resolver walks Root -> TLD -> Authoritative nameserver to return server IP.', layerTag: 'UDP :53 / DoH', activeNodeIndex: 0, metrics: [{ label: 'Cached TTL', value: '300s' }, { label: 'Lookup', value: '14ms' }] },
      { title: 'TCP SYN / SYN-ACK / ACK', caption: 'Sequence numbers align and MTU / window scaling negotiate session capacity.', layerTag: 'L4 Transport', activeNodeIndex: 1, metrics: [{ label: 'RTT', value: '28ms' }, { label: 'Window', value: '64KB+' }] },
      { title: 'TLS 1.3 & BGP Routing', caption: 'Submarine fiber and BGP tables route encrypted application frames globally.', layerTag: 'BGP + TLS', activeNodeIndex: 2, metrics: [{ label: 'Cipher', value: 'AES-GCM' }, { label: 'Hops', value: '9 AS' }] },
    ],
    quiz: {
      question: 'Why does TCP use sequence numbers and acknowledgements (ACKs)?',
      options: ['To compress PNG images', 'To reassemble out-of-order packets and retransmit lost segments', 'To bypass DNS'],
      correctIndex: 1,
      explanation: 'IP networks may reorder or drop packets; TCP sequence numbers allow exact reassembly and selective retransmission.',
    },
  },
  {
    id: 'browsers-dom',
    index: '09',
    category: 'systems',
    topology: 'tree',
    title: 'Web Browsers & DOM Rendering',
    subtitle: 'HTML/CSSOM trees, Layout, Paint layers & GPU compositing',
    summary: 'Browsers parse bytes into DOM + CSSOM trees, compute geometry during Layout, rasterize Paint records, and Composite GPU textures at 60/120 FPS.',
    failureCase: 'Reading layout offsets inside tight animation loops triggers costly forced synchronous reflow.',
    accentHex: 0x60a5fa,
    icon: <Layers className="h-4 w-4" />,
    steps: [
      { title: 'DOM + CSSOM Trees', caption: 'HTML parser builds elements while CSS stylesheets resolve cascading rules.', layerTag: 'Render Tree', activeNodeIndex: 0, metrics: [{ label: 'Nodes', value: '1,240' }, { label: 'Cascade', value: 'Resolved' }] },
      { title: 'Layout Geometry & Paint', caption: 'Box coordinates resolve x/y/width/height; paint commands group into layers.', layerTag: 'Layout Engine', activeNodeIndex: 1, metrics: [{ label: 'Budget', value: '16.6ms' }, { label: 'Reflow', value: 'Skipped' }] },
      { title: 'GPU Compositor Thread', caption: 'Transforms and opacity animate on compositor textures without touching CPU main thread.', layerTag: 'GPU Compositor', activeNodeIndex: 2, metrics: [{ label: 'FPS', value: '120Hz' }, { label: 'GPU', value: 'Active' }] },
    ],
    quiz: {
      question: 'Which CSS properties animate fastest because they skip Layout and Paint on the GPU compositor?',
      options: ['width and margin-top', 'transform and opacity', 'border-width and font-size'],
      correctIndex: 1,
      explanation: 'Composite-only properties (`transform`, `opacity`) move already-rasterized layers on the GPU.',
    },
  },
  {
    id: 'apis-http',
    index: '10',
    category: 'systems',
    topology: 'pipeline',
    title: 'APIs, HTTP & Request Lifecycle',
    subtitle: 'Reverse proxies, auth middleware, rate limits, FastAPI & WebSockets',
    summary: 'Inbound API traffic passes edge TLS termination, rate-limiting buckets, Pydantic schema validation, database pools, and structured JSON/stream responses.',
    failureCase: 'Unindexed N+1 endpoint queries exhaust DB connection pools under concurrency spikes.',
    accentHex: 0xdc415f,
    icon: <Network className="h-4 w-4" />,
    steps: [
      { title: 'Edge Ingress & TLS Termination', caption: 'Load balancer validates TLS, sets X-Forwarded headers, and enforces request quotas.', layerTag: 'Reverse Proxy', activeNodeIndex: 0, metrics: [{ label: 'Proto', value: 'HTTP/2' }, { label: 'Rate', value: 'Safe' }] },
      { title: 'Auth & Schema Validation', caption: 'Bearer hash lookup verifies user identity; strict schemas reject malformed inputs.', layerTag: 'Auth Guard', activeNodeIndex: 1, metrics: [{ label: 'Token', value: 'Verified' }, { label: 'IDOR', value: 'Blocked' }] },
      { title: 'Service Pool & JSON Response', caption: 'Handler reads indexed data via pooled connection and serializes typed response.', layerTag: 'ASGI Worker', activeNodeIndex: 2, metrics: [{ label: 'P95', value: '18ms' }, { label: 'Status', value: '200 OK' }] },
    ],
    quiz: {
      question: 'Why are user ownership checks enforced on backend API endpoints rather than only in frontend UI?',
      options: ['Frontend runs faster', 'Anyone can invoke HTTP endpoints directly with curl/scripts bypassing the UI', 'Databases ignore SQL filters'],
      correctIndex: 1,
      explanation: 'Clients are untrusted; backend endpoints must always scope queries strictly to the authenticated user ID.',
    },
  },
  {
    id: 'databases-btrees',
    index: '11',
    category: 'data',
    topology: 'tree',
    title: 'Relational Databases & B-Trees',
    subtitle: 'Slotted heap pages, balanced B+Trees, WAL & query planners',
    summary: 'Relational engines store rows in disk pages and index keys inside shallow B+Trees so million-row lookups complete in 3-4 page reads.',
    failureCase: 'Missing WHERE indexes force full sequential table scans across gigabytes of disk.',
    accentHex: 0xf5b0be,
    icon: <Database className="h-4 w-4" />,
    steps: [
      { title: 'SQL Parser & Cost Planner', caption: 'Planner estimates row selectivity from column histograms and picks Index vs Seq Scan.', layerTag: 'Query Optimizer', activeNodeIndex: 0, metrics: [{ label: 'Plan', value: 'Index Scan' }, { label: 'Cost', value: '12.4' }] },
      { title: 'B+Tree Traversal', caption: 'Root -> internal node -> leaf pointer locates matching Tuple ID in O(log N) page hops.', layerTag: 'B+Tree Index', activeNodeIndex: 1, metrics: [{ label: 'Depth', value: '3 levels' }, { label: 'Fanout', value: '~500' }] },
      { title: 'Buffer Pool & Tuple Fetch', caption: 'Matching heap page is read from shared RAM buffers or fetched cleanly from disk.', layerTag: 'Buffer Pool', activeNodeIndex: 2, metrics: [{ label: 'Hit Ratio', value: '98.5%' }, { label: 'Rows', value: '14' }] },
    ],
    quiz: {
      question: 'How many B+Tree levels typically index 100 million keys with a branching factor of ~500?',
      options: ['Over 100 levels', 'Only 3–4 levels', '100 million levels'],
      correctIndex: 1,
      explanation: '500^3 = 125,000,000, meaning a 3-to-4 level balanced B+Tree finds any record in a handful of reads.',
    },
  },
  {
    id: 'caching-transactions',
    index: '12',
    category: 'data',
    topology: 'memory',
    title: 'Caching, Indexes & ACID Transactions',
    subtitle: 'MVCC snapshots, Write-Ahead Logs (WAL), LRU caches & isolation',
    summary: 'Transactions pair Write-Ahead Logging with Multi-Version Concurrency Control (MVCC) so readers never block writers while preserving ACID guarantees.',
    failureCase: 'Cache stampede on hot expired key thunders straight into primary DB if unguarded.',
    accentHex: 0xdc415f,
    icon: <Database className="h-4 w-4" />,
    steps: [
      { title: 'Write-Ahead Log (WAL)', caption: 'Changes append sequentially to WAL storage before random heap pages are dirtied.', layerTag: 'WAL Append', activeNodeIndex: 0, metrics: [{ label: 'Atomicity', value: 'ACID' }, { label: 'Durability', value: 'Synced' }] },
      { title: 'MVCC Snapshot Visibility', caption: 'Each transaction sees consistent row versions stamped with txn IDs without read locks.', layerTag: 'MVCC Tuple', activeNodeIndex: 1, metrics: [{ label: 'Isolation', value: 'Snapshot' }, { label: 'Read Lock', value: 'Zero' }] },
      { title: 'Cache-Aside & TTL Jitter', caption: 'Hot read keys serve from in-memory LRU cache with randomized jitter preventing stampedes.', layerTag: 'LRU Cache', activeNodeIndex: 2, metrics: [{ label: 'Speedup', value: '40x' }, { label: 'Eviction', value: 'LRU' }] },
    ],
    quiz: {
      question: 'Why does MVCC allow readers to query rows concurrently without blocking active writers?',
      options: ['It turns off transactions', 'Each row keeps immutable version visibility timestamps per snapshot', 'It stores data only in CSS'],
      correctIndex: 1,
      explanation: 'Transactions inspect row version xmin/xmax metadata consistent with their snapshot start timestamp.',
    },
  },
  {
    id: 'distributed-consensus',
    index: '13',
    category: 'data',
    topology: 'ring',
    title: 'Distributed Systems & Consensus',
    subtitle: 'Raft leader election, quorums, partitions & idempotent retries',
    summary: 'Multi-node clusters tolerate machine crashes using majority quorums (N/2 + 1) and Raft term leases so split-brain writes never diverge.',
    failureCase: 'Non-idempotent payment retries during network partitions double-charge users.',
    accentHex: 0x60a5fa,
    icon: <Network className="h-4 w-4" />,
    steps: [
      { title: 'Leader Heartbeat & Terms', caption: 'One elected leader replicates AppendEntries logs across follower nodes.', layerTag: 'Raft Term #14', activeNodeIndex: 0, metrics: [{ label: 'Quorum', value: '3 / 5' }, { label: 'Heartbeat', value: '50ms' }] },
      { title: 'Network Partition & Split Guard', caption: 'Minority side cannot reach quorum and rejects writes cleanly until healed.', layerTag: 'Partition Guard', activeNodeIndex: 1, metrics: [{ label: 'CAP Mode', value: 'CP Safe' }, { label: 'Split Brain', value: '0' }] },
      { title: 'Idempotency Keys', caption: 'Retries replay cached outcome rather than duplicating side effects.', layerTag: 'Idempotent Log', activeNodeIndex: 2, metrics: [{ label: 'Duplicate', value: 'Ignored' }, { label: 'Exactly-1', value: 'Logical' }] },
    ],
    quiz: {
      question: 'In a 5-node Raft cluster, what minimum quorum of nodes must acknowledge a write before commit?',
      options: ['2 nodes', '3 nodes (majority)', 'All 5 always'],
      correctIndex: 1,
      explanation: 'A majority quorum of floor(5/2)+1 = 3 guarantees any two quorums overlap on at least one up-to-date node.',
    },
  },
  {
    id: 'cryptography-auth',
    index: '14',
    category: 'data',
    topology: 'ring',
    title: 'Cryptography, Auth & Zero-Trust',
    subtitle: 'Argon2/bcrypt salted hashes, TLS 1.3 ECDHE & signed short-lived tokens',
    summary: 'Passwords use slow memory/work-hardened hashes with unique salts; sessions rotate short-lived tokens and check permissions on every boundary.',
    failureCase: 'Predictable secrets, missing IDOR checks, or plain SHA-256 without work factor expose accounts.',
    accentHex: 0xfbbf24,
    icon: <Lock className="h-4 w-4" />,
    steps: [
      { title: 'Salted Slow Key Derivation', caption: 'bcrypt/Argon2 adds per-user random salt and intentional CPU/memory work factor.', layerTag: 'Hash Boundary', activeNodeIndex: 0, metrics: [{ label: 'Algo', value: 'bcrypt' }, { label: 'Plaintext', value: 'Never' }] },
      { title: 'Ephemeral ECDHE + AES-GCM', caption: 'Forward-secret session keys protect traffic even if long-term certs rotate later.', layerTag: 'TLS 1.3', activeNodeIndex: 1, metrics: [{ label: 'Forward Sec', value: 'Yes' }, { label: 'Integrity', value: 'AEAD' }] },
      { title: 'Token Rotation & Scoped Ownership', caption: 'Refresh rotation revokes stolen sessions; resource queries verify owner userId.', layerTag: 'Zero Trust', activeNodeIndex: 2, metrics: [{ label: 'IDOR', value: 'Blocked' }, { label: 'TTL', value: '180s' }] },
    ],
    quiz: {
      question: 'Why must user passwords use bcrypt or Argon2 rather than plain SHA-256?',
      options: ['SHA-256 only works on integers', 'Plain SHA-256 executes billions of guesses/sec on GPUs; bcrypt/Argon2 add intentional cost + salt', 'bcrypt encrypts CSS'],
      correctIndex: 1,
      explanation: 'Slow salted KDFs raise the cost of brute-force cracking by orders of magnitude.',
    },
  },
  {
    id: 'git-internals',
    index: '15',
    category: 'ai_cloud',
    topology: 'tree',
    title: 'Git Internals & Content-Addressed DAG',
    subtitle: 'Blobs, trees, commits & branch pointers inside a hash graph',
    summary: 'Git is an immutable content-addressed database: every file is a hashed blob, directories are trees, and branches are lightweight 40-char commit pointers.',
    failureCase: 'Force-pushing shared main rewrites DAG ancestry and strands teammate local branches.',
    accentHex: 0xdc415f,
    icon: <Terminal className="h-4 w-4" />,
    steps: [
      { title: 'Blob Object Hashing', caption: 'File contents compress with zlib and address under SHA-1/SHA-256 digest.', layerTag: 'Object Store', activeNodeIndex: 0, metrics: [{ label: 'Type', value: 'Blob' }, { label: 'Dedup', value: 'Auto' }] },
      { title: 'Tree & Commit DAG', caption: 'Commits snapshot entire directory trees with parent pointers forming an immutable DAG.', layerTag: 'Commit Node', activeNodeIndex: 1, metrics: [{ label: 'Parent', value: '1 or 2' }, { label: 'Immutable', value: 'Yes' }] },
      { title: 'Branch Pointer & 3-Way Merge', caption: 'Merging traces common ancestor LCA cleanly across parallel DAG histories.', layerTag: 'HEAD -> ref', activeNodeIndex: 2, metrics: [{ label: 'Branch Move', value: '41 Bytes' }, { label: 'Safety', value: 'Reflog' }] },
    ],
    quiz: {
      question: 'What actually happens internally when you create a new Git branch?',
      options: ['Git copies every source file on disk twice', 'Git writes one small file containing the target commit hash', 'Git pushes to GitHub automatically'],
      correctIndex: 1,
      explanation: 'A Git branch is simply a movable pointer referencing an existing commit SHA in `.git/refs/heads/`.',
    },
  },
  {
    id: 'containers-cicd',
    index: '16',
    category: 'ai_cloud',
    topology: 'grid',
    title: 'Containers, Cloud & CI/CD Pipelines',
    subtitle: 'Linux namespaces, cgroups, multi-stage builds & zero-downtime rollouts',
    summary: 'Containers share the host kernel while isolating PIDs, network, and mounts via namespaces + cgroups; CI/CD builds immutable artifacts pushed behind healthchecks.',
    failureCase: 'Running unpinned packages or ignoring healthchecks deploys broken builds directly to traffic.',
    accentHex: 0x60a5fa,
    icon: <Server className="h-4 w-4" />,
    steps: [
      { title: 'Multi-Stage Image Layers', caption: 'Build tools compile frontend assets first; tiny runtime copies only dist + API.', layerTag: 'OverlayFS', activeNodeIndex: 0, metrics: [{ label: 'Size', value: '-65%' }, { label: 'Immutable', value: 'SHA' }] },
      { title: 'Namespaces & cgroup Quotas', caption: 'Kernel limits container CPU/RAM and isolates filesystem + process trees.', layerTag: 'Kernel Isolate', activeNodeIndex: 1, metrics: [{ label: 'Overhead', value: '<2%' }, { label: 'Mem Cap', value: 'Enforced' }] },
      { title: 'Healthcheck Readiness & Cutover', caption: 'Traffic routes only after `/api/health` returns 200 DB-ready.', layerTag: 'Edge Router', activeNodeIndex: 2, metrics: [{ label: 'Downtime', value: '0s' }, { label: 'Rollback', value: 'Instant' }] },
    ],
    quiz: {
      question: 'Unlike full Virtual Machines, how do Linux containers isolate processes lightly?',
      options: ['By running inside browser localStorage', 'By sharing the host OS kernel while isolating via namespaces and cgroups', 'By emulating x86 BIOS per app'],
      correctIndex: 1,
      explanation: 'Containers avoid booting a separate guest OS kernel, keeping startup in milliseconds.',
    },
  },
  {
    id: 'neural-rag',
    index: '17',
    category: 'ai_cloud',
    topology: 'lattice',
    title: 'Neural Networks, Embeddings & RAG',
    subtitle: 'Attention layers, dense vector spaces & citation-grounded retrieval',
    summary: 'Transformers project tokens into semantic vectors; RAG indexes external knowledge chunks into vector space so generated answers stay grounded and citable.',
    failureCase: 'Skipping chunk retrieval lets models fabricate confident unsupported facts (hallucination).',
    accentHex: 0xf5b0be,
    icon: <Sparkles className="h-4 w-4" />,
    steps: [
      { title: 'Chunking & Vector Projection', caption: 'Documents split along semantic boundaries and embed into normalized floating-point coordinates.', layerTag: '192D / 768D', activeNodeIndex: 0, metrics: [{ label: 'Overlap', value: '120 ch' }, { label: 'Norm', value: 'L2=1.0' }] },
      { title: 'Hybrid Cosine Retrieval', caption: 'Query vector ranks nearest chunks combining dense semantic + lexical token overlap.', layerTag: 'Top-K Search', activeNodeIndex: 1, metrics: [{ label: 'Similarity', value: 'Cosine' }, { label: 'Latency', value: '<8ms' }] },
      { title: 'Grounded Synthesis + Citations', caption: 'Prompt binds strictly to retrieved chunks so every claim links back to `[1]`..`[K]`.', layerTag: 'RAG Prompt', activeNodeIndex: 2, metrics: [{ label: 'Citations', value: 'Verified' }, { label: 'Halluc.', value: 'Guarded' }] },
    ],
    quiz: {
      question: 'Why does Retrieval-Augmented Generation (RAG) significantly reduce factual hallucinations?',
      options: ['It increases model temperature to 2.0', 'It retrieves verifiable source chunks at query time and restricts answers to cited evidence', 'It deletes training weights'],
      correctIndex: 1,
      explanation: 'RAG grounds generation in real retrieved passages rather than relying solely on parametric memory.',
    },
  },
];

const Museum3DStage: React.FC<{
  exhibit: ExhibitSpec;
  activeStepIdx: number;
  reducedMotion: boolean;
}> = ({ exhibit, activeStepIdx, reducedMotion }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglOk, setWebglOk] = useState(true);
  const activeStepRef = useRef(activeStepIdx);
  activeStepRef.current = activeStepIdx;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglOk(false);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1b1a1f);
    const w = host.clientWidth || 560;
    const h = host.clientHeight || 300;
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
    camera.position.set(0, 1.85, 5.8);
    camera.lookAt(0, 0.1, 0);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    // Warm gallery plaster walls + architectural ceiling illumination (zero PMREM/neon void)
    scene.add(new THREE.HemisphereLight(0xf6efe7, 0x26252b, 1.2));
    const key = new THREE.DirectionalLight(0xfff2e0, 1.9);
    key.position.set(4, 6, 4);
    scene.add(key);

    const rim = new THREE.PointLight(0xdc415f, 2.0, 14);
    rim.position.set(-3, 2.2, -1.5);
    scene.add(rim);

    const galleryWall = new THREE.Mesh(
      new THREE.BoxGeometry(20, 9, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xe6dfd6, roughness: 0.92 })
    );
    galleryWall.position.set(0, 1.8, -3.4);
    scene.add(galleryWall);

    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 14),
      new THREE.MeshStandardMaterial({ color: 0xcab9a4, roughness: 0.74 })
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -1.35;
    scene.add(floorMesh);

    const grid = new THREE.GridHelper(14, 24, 0x9f9284, 0xd8cfc4);
    grid.position.y = -1.34;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.25;
    scene.add(grid);

    const root = new THREE.Group();
    scene.add(root);

    // Architectural exhibition display plinth & brushed aluminum interconnect bus
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 0.28, 2.8),
      new THREE.MeshStandardMaterial({ color: 0x24242a, metalness: 0.45, roughness: 0.42 })
    );
    chassis.position.y = -0.95;
    root.add(chassis);

    const busRail = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.045, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xdc415f, metalness: 0.2, roughness: 0.35 })
    );
    busRail.position.y = -0.78;
    root.add(busRail);

    const nodes: THREE.Mesh[] = [];
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x32323a, metalness: 0.55, roughness: 0.35 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, metalness: 0.78, roughness: 0.22 });
    const activeMat = new THREE.MeshStandardMaterial({
      color: 0xdc415f,
      metalness: 0.22,
      roughness: 0.32,
    });

    const nodeCount = Math.max(3, exhibit.steps.length);
    for (let i = 0; i < nodeCount; i++) {
      let mesh: THREE.Mesh;
      if (exhibit.topology === 'pipeline') {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.68, 0.96), i === 0 ? activeMat : baseMat);
        mesh.position.set((i - (nodeCount - 1) / 2) * 1.38, -0.15, 0);
      } else if (exhibit.topology === 'memory') {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.34, 1.4), i === 0 ? activeMat : chromeMat);
        mesh.position.set(0, (i - (nodeCount - 1) / 2) * 0.52, 0);
      } else if (exhibit.topology === 'tree') {
        mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.46), i === 0 ? activeMat : chromeMat);
        const angle = (i / nodeCount) * Math.PI * 1.4 - 0.7;
        mesh.position.set(i === 0 ? 0 : Math.sin(angle) * 1.85, i === 0 ? 0.85 : -0.32, i === 0 ? 0 : Math.cos(angle) * 0.7);
      } else if (exhibit.topology === 'globe') {
        const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.92, 1), baseMat);
        if (i === 0) root.add(core);
        mesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 18), i === 0 ? activeMat : chromeMat);
        const a = (i / nodeCount) * Math.PI * 2;
        mesh.position.set(Math.cos(a) * 1.75, Math.sin(a * 2) * 0.45, Math.sin(a) * 1.75);
      } else if (exhibit.topology === 'lattice') {
        mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.44, 0), i === 0 ? activeMat : chromeMat);
        const a = (i / nodeCount) * Math.PI * 2;
        mesh.position.set(Math.cos(a) * 1.5, (i - 1) * 0.38, Math.sin(a) * 1.5);
      } else {
        mesh = new THREE.Mesh(new THREE.TorusKnotGeometry(0.32, 0.1, 48, 8), i === 0 ? activeMat : chromeMat);
        const a = (i / nodeCount) * Math.PI * 2;
        mesh.position.set(Math.cos(a) * 1.48, 0, Math.sin(a) * 1.48);
      }
      root.add(mesh);
      nodes.push(mesh);
    }

    let dragRotY = 0;
    let dragRotX = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      dragRotY += (e.clientX - lastX) * 0.008;
      dragRotX = Math.max(-0.6, Math.min(0.6, dragRotX + (e.clientY - lastY) * 0.005));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
    };

    const canvas = renderer.domElement;
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);

    const onResize = () => {
      const nw = host.clientWidth || 560;
      const nh = host.clientHeight || 300;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer?.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    let t = 0;
    const renderFrame = () => {
      if (!renderer) return;
      const targetIdx = activeStepRef.current % nodes.length;
      nodes.forEach((m, idx) => {
        const isTarget = idx === targetIdx;
        m.material = isTarget ? activeMat : idx % 2 === 0 ? chromeMat : baseMat;
        const s = isTarget ? 1.18 : 0.94;
        m.scale.set(s, s, s);
      });
      if (!dragging && !reducedMotion) {
        dragRotY += 0.005;
      }
      root.rotation.y = dragRotY;
      root.rotation.x = dragRotX;
      renderer.render(scene, camera);
    };

    renderFrame();
    if (!reducedMotion) {
      const loop = () => {
        if (!document.hidden) {
          t += 0.016;
          if (nodes[activeStepRef.current % nodes.length]) {
            nodes[activeStepRef.current % nodes.length].rotation.y = t * 0.7;
          }
          renderFrame();
        }
        raf = window.requestAnimationFrame(loop);
      };
      raf = window.requestAnimationFrame(loop);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', onResize);
      renderer?.dispose();
    };
  }, [exhibit.id, exhibit.accentHex, exhibit.topology, exhibit.steps.length, reducedMotion]);

  if (!webglOk) {
    return (
      <div className="flex h-[260px] flex-col items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[#1B1A1F] p-6 text-center text-zinc-300">
        {exhibit.icon}
        <div className="mt-2 text-sm font-bold text-white">{exhibit.title} (2D Fallback)</div>
        <p className="mt-1 max-w-sm text-xs text-zinc-400">
          Stage {activeStepIdx + 1}: {exhibit.steps[activeStepIdx]?.layerTag}
        </p>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[#1B1A1F]">
      <div ref={hostRef} className="h-[260px] w-full cursor-grab active:cursor-grabbing sm:h-[310px]" />
      <div className="pointer-events-none absolute top-3 left-3 rounded-lg border border-white/15 bg-[#141418]/80 px-2.5 py-1 font-mono text-[10px] font-bold text-[#F5B0BE] backdrop-blur-xs">
        DRAG TO ORBIT · LAYER: {exhibit.steps[activeStepIdx]?.layerTag}
      </div>
    </div>
  );
};

export const SoftwareMuseumView: React.FC<Props> = ({ reducedMotion }) => {
  const [category, setCategory] = useState<'all' | MuseumCategory>('all');
  const [selectedId, setSelectedId] = useState<string>(EXHIBITS[0].id);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);

  const visibleExhibits = useMemo(
    () => (category === 'all' ? EXHIBITS : EXHIBITS.filter((e) => e.category === category)),
    [category]
  );

  const exhibit = useMemo(
    () => EXHIBITS.find((e) => e.id === selectedId) || visibleExhibits[0] || EXHIBITS[0],
    [selectedId, visibleExhibits]
  );

  const activeStep = exhibit.steps[stepIdx] || exhibit.steps[0];

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const id = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % exhibit.steps.length);
    }, 2000);
    return () => window.clearInterval(id);
  }, [playing, reducedMotion, exhibit.steps.length]);

  const selectExhibit = (id: string) => {
    setSelectedId(id);
    setStepIdx(0);
    setPlaying(false);
    setQuizChoice(null);
  };

  const currentIdxInVisible = Math.max(0, visibleExhibits.findIndex((e) => e.id === exhibit.id));

  const stepRelativeExhibit = (delta: number) => {
    if (!visibleExhibits.length) return;
    const nextIdx = (currentIdxInVisible + delta + visibleExhibits.length) % visibleExhibits.length;
    selectExhibit(visibleExhibits[nextIdx].id);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Museum Architectural Header Band */}
      <section className="overflow-hidden rounded-3xl border border-white/15 bg-obsidian-studio p-6 text-white shadow-xl sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl space-y-2">
            <div className="editorial-kicker text-[#DC415F]">
              SOFTWARE MUSEUM · 17 INTERACTIVE ARCHITECTURE EXHIBITS
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-4xl">
              How software actually executes, from silicon gates to distributed systems.
            </h1>
            <p className="text-xs leading-relaxed text-zinc-300 sm:text-sm">
              Orbit real-time 3D hardware and system topologies, inspect failure modes, and step through execution layers across all 17 core computer science galleries.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-white/15 bg-black/50 px-3.5 py-2 font-mono text-xs">
            <span className="text-[#DC415F]">{exhibit.index}</span>
            <span className="text-zinc-500">/</span>
            <span>{String(EXHIBITS.length).padStart(2, '0')}</span>
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All 17 Exhibits' },
                { id: 'hardware', label: '01 Hardware & Memory' },
                { id: 'systems', label: '02 OS, Compilers & Web' },
                { id: 'data', label: '03 Databases & Security' },
                { id: 'ai_cloud', label: '04 Git, Cloud & AI/RAG' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`rounded-xl px-3 py-1.5 font-mono text-[11px] font-bold transition-colors ${
                  category === cat.id
                    ? 'bg-[#DC415F] text-white'
                    : 'border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepRelativeExhibit(-1)}
              aria-label="Previous exhibit"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white hover:bg-white/15"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => stepRelativeExhibit(1)}
              aria-label="Next exhibit"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white hover:bg-white/15"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* HOLM-inspired Horizontal Filmstrip Exhibit Selector */}
        <div className="mt-4 flex gap-2.5 overflow-x-auto pb-2">
          {visibleExhibits.map((item) => {
            const active = item.id === exhibit.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectExhibit(item.id)}
                className={`flex min-w-[205px] shrink-0 flex-col justify-between rounded-2xl border p-3.5 text-left transition-all ${
                  active
                    ? 'border-[#DC415F] bg-[#DC415F]/20 shadow-lg'
                    : 'border-white/10 bg-black/35 hover:border-white/30'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                  <span className={active ? 'text-[#F5B0BE]' : 'text-[#DC415F]'}>{item.index}</span>
                  {item.icon}
                </div>
                <div className="mt-2 font-display text-xs font-bold text-white">{item.title}</div>
                <div className="mt-1 line-clamp-1 text-[10px] text-zinc-400">{item.subtitle}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Two-Column Exhibit Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Museum3DStage exhibit={exhibit} activeStepIdx={stepIdx} reducedMotion={reducedMotion} />

          {/* Step Transport Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#B82E49]"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? 'Pause Cycle' : 'Animate Pipeline'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStepIdx((prev) => (prev + 1) % exhibit.steps.length);
                }}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)]"
              >
                Next Stage
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStepIdx(0);
                }}
                aria-label="Reset stages"
                className="rounded-xl border border-[var(--border-hairline)] p-2 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
            <span className="font-mono text-xs text-[var(--ink-secondary)]">
              Stage {stepIdx + 1} / {exhibit.steps.length}
            </span>
          </div>

          {/* Interactive Stage Timeline */}
          <div className="space-y-2">
            {exhibit.steps.map((st, idx) => {
              const active = idx === stepIdx;
              return (
                <button
                  key={st.title}
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setStepIdx(idx);
                  }}
                  className={`flex w-full items-start justify-between gap-4 rounded-2xl border p-4 text-left transition-all ${
                    active
                      ? 'border-[#DC415F] bg-[#DC415F]/8 dark:bg-[#DC415F]/12'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-zinc-400/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 font-mono text-[10px] font-bold text-[#DC415F]">
                      <span>STAGE 0{idx + 1}</span>
                      <span>·</span>
                      <span>{st.layerTag}</span>
                    </div>
                    <div className="mt-1 font-display text-sm font-bold text-[var(--ink-primary)]">
                      {st.title}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">{st.caption}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {st.metrics.map((m) => (
                      <span
                        key={m.label}
                        className="rounded-md bg-[var(--bg-muted)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-primary)]"
                      >
                        {m.label}: <strong>{m.value}</strong>
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Engineering Specification, Failure Mode & Concept Check */}
        <div className="space-y-4 lg:col-span-5">
          <div className="bg-arch-grid rounded-3xl border border-[var(--border-hairline)] p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <span className="editorial-kicker text-[#DC415F]">
                EXHIBIT {exhibit.index} · ARCHITECTURE BRIEF
              </span>
              <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--ink-secondary)]">
                {exhibit.category.replace('_', ' ')}
              </span>
            </div>

            <h2 className="font-display text-2xl font-bold text-[var(--ink-primary)]">{exhibit.title}</h2>
            <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">{exhibit.summary}</p>

            <div className="rounded-2xl border border-[#F59E0B]/35 bg-[#FFFBEB]/70 p-3.5 text-xs text-[#78350F] dark:bg-[#451A03]/40 dark:text-[#FDE68A]">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider">
                Common Production Failure Mode
              </div>
              <p className="mt-1 leading-relaxed">{exhibit.failureCase}</p>
            </div>

            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                Active Inspection Readout
              </div>
              <div className="mt-2 font-display text-sm font-bold text-[var(--ink-primary)]">
                {activeStep.title}
              </div>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">{activeStep.caption}</p>
            </div>
          </div>

          {/* Interactive Concept Verification */}
          <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3">
            <div className="editorial-kicker text-[#DC415F]">
              ARCHITECTURE CONCEPT CHECK
            </div>
            <p className="text-sm font-semibold text-[var(--ink-primary)]">{exhibit.quiz.question}</p>
            <div className="space-y-2">
              {exhibit.quiz.options.map((opt, idx) => {
                const picked = quizChoice === idx;
                const correct = idx === exhibit.quiz.correctIndex;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setQuizChoice(idx)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                      picked
                        ? correct
                          ? 'border-[#10B981] bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B]/40 dark:text-[#A7F3D0]'
                          : 'border-[#EF4444] bg-[#FEF2F2] text-[#991B1B] dark:bg-[#7F1D1D]/40 dark:text-[#FECACA]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-slate-400'
                    }`}
                  >
                    <span>{opt}</span>
                    {picked && correct && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />}
                  </button>
                );
              })}
            </div>
            {quizChoice !== null && (
              <p className="rounded-xl bg-[var(--bg-muted)] p-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {exhibit.quiz.explanation}
              </p>
            )}
          </div>

          <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#16161B] p-4 text-white">
            <div className="flex items-center justify-between font-mono text-[10px] text-[#F5B0BE]">
              <span>LIVE HARDWARE TOPOLOGY WAVE</span>
              <span>17 / 17 ARCHIVED</span>
            </div>
            <DotMatrixWaveCanvas reducedMotion={reducedMotion} height={74} className="mt-2" />
          </div>
        </div>
      </div>
    </div>
  );
};
