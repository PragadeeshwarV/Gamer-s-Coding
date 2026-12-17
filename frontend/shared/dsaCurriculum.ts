export type DsaCategory = 'fundamentals' | 'data-structures' | 'algorithms';

export type DsaVisualKind =
  | 'variables'
  | 'math'
  | 'condition'
  | 'loop'
  | 'function'
  | 'recursion'
  | 'array'
  | 'string'
  | 'linked_list'
  | 'stack'
  | 'queue'
  | 'hash_table'
  | 'binary_tree'
  | 'bst'
  | 'avl'
  | 'heap'
  | 'graph'
  | 'trie'
  | 'searching'
  | 'sorting'
  | 'tree_traversal'
  | 'graph_traversal'
  | 'greedy'
  | 'dp'
  | 'backtracking';

export interface DsaTopicLesson {
  id: string;
  title: string;
  category: DsaCategory;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  visualKind: DsaVisualKind;
  beginnerExplanation: string;
  realWorldExample: string;
  advancedExplanation: string;
  code: string;
  commonMistakes: string[];
  complexity: {
    time: string;
    space: string;
    rationale: string;
  };
  exercise: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  };
}

export const DSA_CURRICULUM: DsaTopicLesson[] = [
  // ==================== FUNDAMENTALS (7) ====================
  {
    id: 'variables',
    title: 'Variables',
    category: 'fundamentals',
    difficulty: 'Beginner',
    visualKind: 'variables',
    beginnerExplanation:
      'A variable is a labeled storage box in memory. You give it a clear name (like `score`) and store a value inside. When you update it, the new value replaces the old one.',
    realWorldExample: 'Think of a scoreboard box labeled "Player 1": it holds 10, and later updates to 25.',
    advancedExplanation:
      'In Python, variables are object references bound in the active frame namespace (`locals()`/`globals()`). Reassignment rebinds the name to a new object rather than mutating immutable primitives.',
    code: `a = 10\nb = 20\nc = a + b\nprint(c)`,
    commonMistakes: [
      'Trying to use a variable before creating it (`NameError`).',
      'Expecting `c = a + b` to auto-update later when `a` changes (`c` keeps the value computed at that moment).',
    ],
    complexity: { time: 'O(1)', space: 'O(1)', rationale: 'Reading or assigning one variable takes constant time and space.' },
    exercise: {
      question: 'If `x = 5`, then `y = x + 3`, then `x = 12`, what does `y` hold?',
      options: ['8', '15', '12'],
      correctIndex: 0,
      explanation: '`y` captured `5 + 3 = 8` before `x` changed to `12`.',
    },
  },
  {
    id: 'data-types',
    title: 'Data Types',
    category: 'fundamentals',
    difficulty: 'Beginner',
    visualKind: 'variables',
    beginnerExplanation:
      'Programs work with different kinds of values: whole numbers (`int`), decimals (`float`), text (`str`), and True/False flags (`bool`). Knowing the type helps you avoid mixing text and numbers accidentally.',
    realWorldExample: 'Your age is a whole number (14), your price is a decimal (4.99), your name is text ("Aarav"), and "Is logged in?" is True/False.',
    advancedExplanation:
      'Python is dynamically typed at runtime (values carry type tags on the heap), whereas C/Java/Rust are statically typed at compile time.',
    code: `age = 14\nprice = 4.99\nname = "Mayura"\nready = True\nprint(name, age, ready)`,
    commonMistakes: [
      'Adding `"10" + 5` directly without converting `"10"` to `int("10")`.',
      'Using quotes around `True` (`"True"` is text, not a boolean).',
    ],
    complexity: { time: 'O(1)', space: 'O(1)', rationale: 'Primitive values use fixed-size or small constant storage.' },
    exercise: {
      question: 'Which value is a boolean (`bool`)?',
      options: ['True', '"True"', '1'],
      correctIndex: 0,
      explanation: 'Unquoted `True` (or `False`) is a boolean flag.',
    },
  },
  {
    id: 'operators',
    title: 'Operators',
    category: 'fundamentals',
    difficulty: 'Beginner',
    visualKind: 'math',
    beginnerExplanation:
      'Operators are action symbols like `+`, `-`, `*`, `/` for math, and `==`, `>`, `<` for comparing two values.',
    realWorldExample: 'Adding bonus coins (`coins + 50`) or checking if your health dropped to zero (`hp <= 0`).',
    advancedExplanation:
      'Arithmetic operators follow precedence rules (`**`, `* / // %`, `+ -`). Note `//` performs floor division and `%` returns the remainder.',
    code: `a = 10\nb = 20\nc = a + b\ndiff = b - a\nis_big = c > 25\nprint(c, is_big)`,
    commonMistakes: [
      'Using `=` (assignment) instead of `==` (comparison) when checking if two values match.',
      'Forgetting `/` gives a decimal (`5 / 2 = 2.5`) while `//` gives a whole number (`5 // 2 = 2`).',
    ],
    complexity: { time: 'O(1)', space: 'O(1)', rationale: 'Basic arithmetic and comparison operations execute in a single step.' },
    exercise: {
      question: 'What does `17 % 5` (modulo remainder) equal?',
      options: ['2', '3', '12'],
      correctIndex: 0,
      explanation: '17 divided by 5 is 3 with a remainder of 2.',
    },
  },
  {
    id: 'conditions',
    title: 'Conditions',
    category: 'fundamentals',
    difficulty: 'Beginner',
    visualKind: 'condition',
    beginnerExplanation:
      'An `if / else` condition is a decision gate: the program checks a True-or-False question and takes only the matching path.',
    realWorldExample: 'At a theme park ride: IF height >= 120 cm, let the rider board; ELSE guide them to the mini coaster.',
    advancedExplanation:
      'Conditional branches control the instruction pointer via short-circuit boolean evaluation (`and`, `or`, `not`), avoiding unnecessary work.',
    code: `score = 82\nif score >= 80:\n    grade = "Gold"\nelse:\n    grade = "Silver"\nprint(grade)`,
    commonMistakes: [
      'Forgetting the colon `:` or proper indentation under `if` and `else`.',
      'Writing `if x > 5 and < 10:` instead of `if x > 5 and x < 10:`.',
    ],
    complexity: { time: 'O(1)', space: 'O(1)', rationale: 'Evaluating one condition takes constant time.' },
    exercise: {
      question: 'When `score = 70`, which block runs in `if score >= 80: ... else: ...`?',
      options: ['The else block', 'The if block', 'Both blocks'],
      correctIndex: 0,
      explanation: 'Because `70 >= 80` is False, Python skips `if` and runs `else`.',
    },
  },
  {
    id: 'loops',
    title: 'Loops',
    category: 'fundamentals',
    difficulty: 'Beginner',
    visualKind: 'loop',
    beginnerExplanation:
      'A loop repeats a group of lines automatically so you do not have to copy-paste the same code 100 times.',
    realWorldExample: 'Scanning every item in your shopping cart one by one to add up the total price.',
    advancedExplanation:
      '`for` loops iterate over an iterator protocol (`__iter__`), while `while` loops re-evaluate a predicate before each iteration.',
    code: `total = 0\nfor round_num in [1, 2, 3, 4]:\n    total = total + round_num\nprint("Sum:", total)`,
    commonMistakes: [
      'Creating an infinite `while` loop by forgetting to update the loop counter.',
      'Off-by-one errors with `range(n)` (remember `range(4)` produces `0, 1, 2, 3`).',
    ],
    complexity: { time: 'O(n)', space: 'O(1)', rationale: 'Repeating n steps takes linear time proportional to n.' },
    exercise: {
      question: 'How many times does `for i in range(3):` run?',
      options: ['3 times (0, 1, 2)', '4 times (0, 1, 2, 3)', '2 times (1, 2)'],
      correctIndex: 0,
      explanation: '`range(3)` starts at 0 and stops before 3, running 3 times.',
    },
  },
  {
    id: 'functions',
    title: 'Functions',
    category: 'fundamentals',
    difficulty: 'Beginner',
    visualKind: 'function',
    beginnerExplanation:
      'A function is a reusable mini-machine: you give it inputs (arguments), it runs its steps inside its own temporary workspace, and it sends back an answer with `return`.',
    realWorldExample: 'A blender: put fruit in (arguments), blend inside, and pour smoothie out (`return`).',
    advancedExplanation:
      'Each function call pushes a new stack frame storing local bindings and the return address; returning pops the frame and passes the reference back.',
    code: `def add_bonus(points, bonus):\n    result = points + bonus\n    return result\n\nfinal_score = add_bonus(40, 15)\nprint(final_score)`,
    commonMistakes: [
      'Using `print()` inside a function when you meant `return` (printing shows text, returning hands back a usable value).',
      'Passing arguments in the wrong order.',
    ],
    complexity: { time: 'O(1) overhead', space: 'O(1) per frame', rationale: 'Each call creates one stack frame until it returns.' },
    exercise: {
      question: 'What happens to a function’s local variables after `return` runs?',
      options: ['Its stack frame is removed and the return value is sent back', 'They become global variables', 'The program restarts'],
      correctIndex: 0,
      explanation: 'Local variables live only inside that call’s stack frame until `return` finishes.',
    },
  },
  {
    id: 'recursion',
    title: 'Recursion',
    category: 'fundamentals',
    difficulty: 'Intermediate',
    visualKind: 'recursion',
    beginnerExplanation:
      'Recursion is when a function solves a big task by calling itself on a slightly smaller version until it hits a simple stopping point called the **base case**.',
    realWorldExample: 'Opening Russian nesting dolls until you reach the tiniest solid doll (base case), then closing them back up.',
    advancedExplanation:
      'Recursive calls grow the call stack to depth `d`. Without a reachable base case, the stack overflows (`RecursionError`).',
    code: `def factorial(n):\n    if n <= 1:\n        return 1\n    return n * factorial(n - 1)\n\nans = factorial(4)\nprint("4! =", ans)`,
    commonMistakes: [
      'Forgetting the base case (`if n <= 1: return 1`), causing infinite recursion.',
      'Not making the input smaller on the recursive call (`factorial(n)` instead of `factorial(n - 1)`).',
    ],
    complexity: { time: 'O(n)', space: 'O(n)', rationale: 'n recursive frames sit on the call stack simultaneously.' },
    exercise: {
      question: 'Why must every recursive function have a base case?',
      options: ['To stop the function from calling itself forever', 'To make the output uppercase', 'To sort arrays automatically'],
      correctIndex: 0,
      explanation: 'The base case ends recursion so the call stack can unwind cleanly.',
    },
  },

  // ==================== DATA STRUCTURES (12) ====================
  {
    id: 'arrays',
    title: 'Arrays',
    category: 'data-structures',
    difficulty: 'Beginner',
    visualKind: 'array',
    beginnerExplanation:
      'An array (or Python list) stores items side by side in numbered slots called **indexes**, starting from `0` for the very first item.',
    realWorldExample: 'Numbered lockers in a hallway: locker 0, locker 1, locker 2. Knowing the locker number lets you jump straight to it!',
    advancedExplanation:
      'Contiguous memory allows O(1) random access by computing `base_address + index * element_size`. Dynamic arrays double capacity on resize for amortized O(1) append.',
    code: `gems = [10, 25, 40, 15]\nfirst = gems[0]\ngems[1] = 99\ngems.append(50)\nprint(gems)`,
    commonMistakes: [
      'Forgetting indexes start at 0, causing `IndexError` when accessing `arr[len(arr)]`.',
      'Assuming inserting at index 0 is free—it shifts all following elements right (`O(n)`).',
    ],
    complexity: { time: 'O(1) access, O(n) insert/delete at front', space: 'O(n)', rationale: 'Direct index math gives instant lookup.' },
    exercise: {
      question: 'In `nums = [8, 12, 24]`, what is `nums[2]`?',
      options: ['24', '12', 'IndexError'],
      correctIndex: 0,
      explanation: 'Index 0 is 8, index 1 is 12, and index 2 is 24.',
    },
  },
  {
    id: 'strings',
    title: 'Strings',
    category: 'data-structures',
    difficulty: 'Beginner',
    visualKind: 'string',
    beginnerExplanation:
      'A string is a sequence of characters (letters, digits, spaces) lined up by index just like an array of characters.',
    realWorldExample: 'Letter tiles on a Scrabble rack: `"CODE"` has `' + "'C'" + '` at 0, `' + "'O'" + '` at 1, `' + "'D'" + '` at 2, `' + "'E'" + '` at 3.',
    advancedExplanation:
      'In Python, Java, and JS, strings are immutable: slicing or concatenation allocates a new string object (`O(n)`).',
    code: `word = "CODE"\nfirst_ch = word[0]\nrev = word[::-1]\nprint(first_ch, rev)`,
    commonMistakes: [
      'Trying `word[0] = "M"` in Python/JS—strings are immutable, so you build a new string instead.',
      'Repeatedly doing `s += ch` inside huge loops instead of `"".join(parts)`.',
    ],
    complexity: { time: 'O(1) char read, O(n) slice/concat', space: 'O(n)', rationale: 'Building a modified string copies characters.' },
    exercise: {
      question: 'What is `"GAMER"[1]`?',
      options: ['"A"', '"G"', '"M"'],
      correctIndex: 0,
      explanation: 'Index 0 is "G", so index 1 is "A".',
    },
  },
  {
    id: 'linked-lists',
    title: 'Linked Lists',
    category: 'data-structures',
    difficulty: 'Intermediate',
    visualKind: 'linked_list',
    beginnerExplanation:
      'A Linked List is a chain of separate **Node** boxes. Each Node stores a value and a `next` pointer arrow telling you where the next Node lives.',
    realWorldExample: 'A scavenger hunt where every clue card holds a number and points to the location of the next card.',
    advancedExplanation:
      'Nodes are heap-allocated non-contiguously, enabling O(1) insertion/deletion when given a predecessor pointer, at the cost of O(n) sequential traversal.',
    code: `class Node:\n    def __init__(self, val):\n        self.val = val\n        self.next = None\n\nhead = Node(10)\nsecond = Node(20)\nthird = Node(30)\nhead.next = second\nsecond.next = third\ncurr = head\nwhile curr is not None:\n    print(curr.val)\n    curr = curr.next`,
    commonMistakes: [
      'Overwriting `curr.next = prev` before saving `nxt = curr.next`, losing the rest of the chain.',
      'Moving `head` directly instead of using a helper pointer like `curr = head`.',
    ],
    complexity: { time: 'O(n) search, O(1) front insert', space: 'O(n)', rationale: 'Must follow `next` pointers sequentially to reach index k.' },
    exercise: {
      question: 'What does the last node’s `next` pointer equal in a singly linked list?',
      options: ['None / null', 'The head node', '0'],
      correctIndex: 0,
      explanation: 'The tail node points to `None` (`null`) to mark the end of the chain.',
    },
  },
  {
    id: 'stacks',
    title: 'Stacks',
    category: 'data-structures',
    difficulty: 'Beginner',
    visualKind: 'stack',
    beginnerExplanation:
      'A Stack follows **LIFO (Last In, First Out)**: you always push new items onto the top and pop items off the top.',
    realWorldExample: 'A stack of plates in a cafeteria or the Undo button (`Ctrl+Z`) in an editor.',
    advancedExplanation:
      'Supports O(1) `push`, `pop`, and `peek`. Essential for DFS, bracket matching, expression parsing, and the CPU call stack.',
    code: `stack = []\nstack.append(10)\nstack.append(20)\nstack.append(30)\ntop = stack.pop()\nprint("Popped:", top, "Remaining:", stack)`,
    commonMistakes: [
      'Calling `pop()` on an empty stack without checking `if stack:`.',
      'Removing from index 0 (`pop(0)`)—that turns it into an O(n) queue instead of a stack.',
    ],
    complexity: { time: 'O(1) push & pop', space: 'O(n)', rationale: 'Only the top end of the stack is ever modified.' },
    exercise: {
      question: 'If you push 5, then 10, then 15 onto a stack and pop once, what comes out?',
      options: ['15', '5', '10'],
      correctIndex: 0,
      explanation: 'Last In, First Out means 15 (the last item pushed) pops first.',
    },
  },
  {
    id: 'queues',
    title: 'Queues',
    category: 'data-structures',
    difficulty: 'Beginner',
    visualKind: 'queue',
    beginnerExplanation:
      'A Queue follows **FIFO (First In, First Out)**: new items join the back of the line, and items leave from the front.',
    realWorldExample: 'People waiting at a movie ticket counter—whoever arrived first gets served first.',
    advancedExplanation:
      'Use `collections.deque` (`append` + `popleft`) for true O(1) enqueue/dequeue instead of `list.pop(0)` which is O(n).',
    code: `from collections import deque\nq = deque(["Maya", "Aarav"])\nq.append("Sara")\nserved = q.popleft()\nprint("Served:", served, "Waiting:", list(q))`,
    commonMistakes: [
      'Using `list.pop(0)` in tight loops (O(n) shift per dequeue) instead of `deque.popleft()`.',
      'Confusing FIFO (Queue) with LIFO (Stack).',
    ],
    complexity: { time: 'O(1) enqueue & dequeue (with deque)', space: 'O(n)', rationale: 'Both ends of a doubly-linked deque update in O(1).' },
    exercise: {
      question: 'You enqueue "A", then "B", then "C". Who is served first on dequeue?',
      options: ['"A"', '"C"', '"B"'],
      correctIndex: 0,
      explanation: 'First In, First Out means "A" leaves the front first.',
    },
  },
  {
    id: 'hash-tables',
    title: 'Hash Tables',
    category: 'data-structures',
    difficulty: 'Intermediate',
    visualKind: 'hash_table',
    beginnerExplanation:
      'A Hash Table (dictionary in Python, Map in JS/Java) stores `key -> value` pairs so you can look up any key almost instantly without scanning the whole list.',
    realWorldExample: 'A coat-check counter: hand over ticket #42 and get your coat immediately without checking every hanger.',
    advancedExplanation:
      'A hash function maps keys to array bucket indices (`hash(key) % capacity`). Collisions are resolved via chaining or open addressing.',
    code: `seen = {}\nnums = [2, 7, 11]\ntarget = 9\nfor i, x in enumerate(nums):\n    need = target - x\n    if need in seen:\n        print("Pair:", [seen[need], i])\n    seen[x] = i`,
    commonMistakes: [
      'Reading `d[key]` when `key` might not exist (`KeyError`); use `if key in d:` or `d.get(key)`.',
      'Using mutable lists as dictionary keys (unhashable).',
    ],
    complexity: { time: 'O(1) average lookup/insert, O(n) worst', space: 'O(n)', rationale: 'Hash indexing jumps straight to the bucket.' },
    exercise: {
      question: 'Why are Hash Tables so popular in interview problems like Two Sum?',
      options: ['Instant O(1) average lookup by key', 'They keep items automatically sorted', 'They use zero memory'],
      correctIndex: 0,
      explanation: 'Checking `if needed in seen:` takes O(1) average time instead of an O(n) scan.',
    },
  },
  {
    id: 'binary-trees',
    title: 'Binary Trees',
    category: 'data-structures',
    difficulty: 'Intermediate',
    visualKind: 'binary_tree',
    beginnerExplanation:
      'A **Binary Tree** starts at a top **Root** node, and each node can branch to at most **two children**: `left` and `right`. Nodes at the bottom with no children are **Leaf** nodes.',
    realWorldExample: 'A tournament bracket or an upside-down family tree where every parent connects downward to left and right branches.',
    advancedExplanation:
      'A binary tree of height `h` has at most `2^(h+1) - 1` nodes. Recursive tree algorithms naturally split into `solve(node.left)` and `solve(node.right)`.',
    code: `class TreeNode:\n    def __init__(self, val, left=None, right=None):\n        self.val = val\n        self.left = left\n        self.right = right\n\ndef max_depth(node):\n    if node is None:\n        return 0\n    return 1 + max(max_depth(node.left), max_depth(node.right))\n\nroot = TreeNode(10, TreeNode(5, TreeNode(2), TreeNode(7)), TreeNode(15))\nprint("Depth:", max_depth(root))`,
    commonMistakes: [
      'Forgetting the base case `if node is None: return` before accessing `node.left` or `node.val`.',
      'Confusing tree depth (distance from root) with node count.',
    ],
    complexity: { time: 'O(n) to visit all nodes', space: 'O(h) recursion stack', rationale: 'Every node is visited once; stack depth equals tree height h.' },
    exercise: {
      question: 'In a Binary Tree, what is the maximum number of direct children a single node can have?',
      options: ['2 (left and right)', '1', 'Unlimited'],
      correctIndex: 0,
      explanation: '"Binary" means at most two children: `left` and `right`.',
    },
  },
  {
    id: 'bst',
    title: 'Binary Search Trees',
    category: 'data-structures',
    difficulty: 'Intermediate',
    visualKind: 'bst',
    beginnerExplanation:
      'A **Binary Search Tree (BST)** is an ordered Binary Tree: everything in the `left` branch is **smaller** than the node, and everything in the `right` branch is **larger**.',
    realWorldExample: 'Playing "Higher or Lower": compare against the middle number—go left if smaller, right if larger!',
    advancedExplanation:
      'Maintaining the BST invariant yields O(log n) search/insert/delete on balanced trees, and an Inorder traversal yields values in sorted ascending order.',
    code: `class BSTNode:\n    def __init__(self, val):\n        self.val = val\n        self.left = None\n        self.right = None\n\ndef search_bst(node, target):\n    if node is None or node.val == target:\n        return node\n    if target < node.val:\n        return search_bst(node.left, target)\n    return search_bst(node.right, target)\n\nroot = BSTNode(10)\nroot.left = BSTNode(5)\nroot.right = BSTNode(15)\nprint("Found:", search_bst(root, 15).val)`,
    commonMistakes: [
      'Checking only immediate children instead of ensuring the entire left subtree is smaller than the root.',
      'Inserting already-sorted numbers into an unbalanced BST, degrading it into an O(n) chain.',
    ],
    complexity: { time: 'O(log n) balanced, O(n) skewed', space: 'O(h)', rationale: 'Each comparison eliminates half of the remaining tree when balanced.' },
    exercise: {
      question: 'In a BST with root `10`, where must the value `6` be placed?',
      options: ['In the left subtree', 'In the right subtree', 'Above the root'],
      correctIndex: 0,
      explanation: 'Since `6 < 10`, BST order places it in the left subtree.',
    },
  },
  {
    id: 'avl-trees',
    title: 'AVL Trees',
    category: 'data-structures',
    difficulty: 'Advanced',
    visualKind: 'avl',
    beginnerExplanation:
      'An **AVL Tree** is a self-balancing Binary Search Tree. Whenever one side gets more than 1 level taller than the other, it performs a smart **rotation** to stay balanced and fast.',
    realWorldExample: 'A seesaw that automatically shifts weights left or right so neither side ever drops too low.',
    advancedExplanation:
      'Maintains `|height(left) - height(right)| <= 1` at every node using LL, RR, LR, and RL single/double rotations, guaranteeing strict O(log n) height.',
    code: `def balance_factor(left_h, right_h):\n    return left_h - right_h\n\nbf = balance_factor(3, 1)\nif bf > 1:\n    print("Left-heavy! Perform Right Rotation to rebalance.")`,
    commonMistakes: [
      'Forgetting to update node heights bottom-up after a rotation.',
      'Applying a single rotation when a Left-Right (LR) or Right-Left (RL) double rotation is needed.',
    ],
    complexity: { time: 'O(log n) guaranteed search/insert/delete', space: 'O(n)', rationale: 'Strict height balance keeps tree height logarithmic.' },
    exercise: {
      question: 'What triggers an AVL tree rotation?',
      options: ['Left and right subtree heights differ by more than 1', 'A node has 2 children', 'The root value is even'],
      correctIndex: 0,
      explanation: 'AVL balance requires `|balance_factor| <= 1`; 2 or -2 triggers rebalancing rotations.',
    },
  },
  {
    id: 'heaps',
    title: 'Heaps',
    category: 'data-structures',
    difficulty: 'Intermediate',
    visualKind: 'heap',
    beginnerExplanation:
      'A **Min-Heap** keeps the smallest item right at the top (root) so you can always grab the highest-priority item instantly.',
    realWorldExample: 'A hospital emergency room queue where the most urgent patient is always treated next regardless of arrival time.',
    advancedExplanation:
      'Stored compactly in an array (`parent = (i-1)//2`, `left = 2*i+1`, `right = 2*i+2`) with O(log n) `heappush` and `heappop`, and O(1) peek.',
    code: `import heapq\ntasks = [30, 10, 50]\nheapq.heapify(tasks)\nheapq.heappush(tasks, 5)\nfirst = heapq.heappop(tasks)\nprint("Most urgent:", first, "Heap:", tasks)`,
    commonMistakes: [
      'Expecting a heap array to be fully sorted—only the heap property (`parent <= children`) is maintained.',
      'Forgetting Python’s `heapq` is a Min-Heap (negate numbers to simulate a Max-Heap).',
    ],
    complexity: { time: 'O(1) peek, O(log n) push/pop, O(n) heapify', space: 'O(n)', rationale: 'Bubbling up/down moves at most tree height log(n).' },
    exercise: {
      question: 'In a Min-Heap, where is the smallest number always located?',
      options: ['At the root (index 0)', 'At the very end', 'In the middle'],
      correctIndex: 0,
      explanation: 'Every parent in a Min-Heap is smaller than or equal to its children, putting the minimum at index 0.',
    },
  },
  {
    id: 'graphs',
    title: 'Graphs',
    category: 'data-structures',
    difficulty: 'Intermediate',
    visualKind: 'graph',
    beginnerExplanation:
      'A **Graph** is a network of points (nodes/vertices) connected by lines (edges). Unlike trees, graphs can connect in loops and from any node to any other.',
    realWorldExample: 'A city metro map where stations are nodes and train tracks are edges.',
    advancedExplanation:
      'Represented as an Adjacency List (`dict[node, list[neighbor]]`) for sparse graphs (`O(V + E)` space) or an Adjacency Matrix (`O(V^2)` space).',
    code: `graph = {\n    "A": ["B", "C"],\n    "B": ["D"],\n    "C": ["D"],\n    "D": []\n}\nprint("Neighbors of A:", graph["A"])`,
    commonMistakes: [
      'Forgetting a `visited` set when walking a graph, causing an infinite loop on cycles!',
      'Adding an edge only in one direction for an undirected graph.',
    ],
    complexity: { time: 'O(V + E) traversal', space: 'O(V + E) adjacency list', rationale: 'Each vertex and edge is inspected once.' },
    exercise: {
      question: 'Why do graph algorithms need a `visited` set whereas tree algorithms usually do not?',
      options: ['Graphs can contain cycles (loops) back to already-seen nodes', 'Graphs have no values', 'Trees cannot have edges'],
      correctIndex: 0,
      explanation: 'Without tracking visited nodes, cyclic edges would loop forever.',
    },
  },
  {
    id: 'tries',
    title: 'Tries',
    category: 'data-structures',
    difficulty: 'Advanced',
    visualKind: 'trie',
    beginnerExplanation:
      'A **Trie** (prefix tree) stores words letter by letter along shared branches, making autocomplete and prefix lookups blazing fast.',
    realWorldExample: 'Typing "ca" on your phone keyboard and instantly seeing "cat", "car", and "cake" suggested.',
    advancedExplanation:
      'Each node maps character -> child node plus an `is_end` marker. Lookup time depends only on word length `L` (`O(L)`), independent of dictionary size `N`.',
    code: `words = ["cat", "car", "dog"]\ntrie = {}\nfor w in words:\n    curr = trie\n    for ch in w:\n        curr = curr.setdefault(ch, {})\n    curr["#"] = True\nprint("Has prefix 'ca':", "a" in trie.get("c", {}))`,
    commonMistakes: [
      'Forgetting an end-of-word flag (`is_end` / `#`), so searching `"ca"` falsely reports `"ca"` exists when only `"cat"` was inserted.',
      'Not accounting for memory overhead when storing huge alphabets.',
    ],
    complexity: { time: 'O(L) insert & search (word length L)', space: 'O(total characters)', rationale: 'Walks one node per character.' },
    exercise: {
      question: 'In a Trie, what makes words like "cat" and "car" fast to store together?',
      options: ['They share the same "c -> a" prefix nodes', 'They are sorted alphabetically first', 'They are hashed into numbers'],
      correctIndex: 0,
      explanation: 'Shared prefixes reuse the exact same path from the root.',
    },
  },

  // ==================== ALGORITHMS (14) ====================
  {
    id: 'linear-search',
    title: 'Linear Search',
    category: 'algorithms',
    difficulty: 'Beginner',
    visualKind: 'searching',
    beginnerExplanation:
      'Linear Search checks items one by one from left to right until it finds your target—simple and works on ANY list, sorted or unsorted.',
    realWorldExample: 'Looking for your red hoodie in an unorganized pile of laundry by checking one shirt at a time.',
    advancedExplanation:
      'Requires no pre-sorting and takes O(n) worst-case comparisons with O(1) extra space.',
    code: `nums = [14, 7, 23, 9]\ntarget = 23\nfound = -1\nfor i in range(len(nums)):\n    if nums[i] == target:\n        found = i\n        break\nprint("Index:", found)`,
    commonMistakes: [
      'Forgetting `break` or early `return` after finding the first match.',
      'Returning `True` instead of `-1` when index is expected.',
    ],
    complexity: { time: 'O(n)', space: 'O(1)', rationale: 'In the worst case, every element is inspected once.' },
    exercise: {
      question: 'Does Linear Search require the list to be sorted?',
      options: ['No, it works on any list order', 'Yes, always ascending', 'Only for strings'],
      correctIndex: 0,
      explanation: 'Because it checks every item sequentially, order does not matter.',
    },
  },
  {
    id: 'binary-search',
    title: 'Binary Search',
    category: 'algorithms',
    difficulty: 'Beginner',
    visualKind: 'searching',
    beginnerExplanation:
      'Binary Search finds a target in a **sorted** list by checking the middle item and throwing away the half where the target cannot possibly be.',
    realWorldExample: 'Opening a paper dictionary in the middle: if your word comes later, flip only through the right half!',
    advancedExplanation:
      'Reduces the search interval `[left, right]` by half each step, guaranteeing `ceil(log2(n))` comparisons.',
    code: `nums = [2, 5, 8, 12, 16, 23]\ntarget = 16\nleft, right = 0, len(nums) - 1\nans = -1\nwhile left <= right:\n    mid = (left + right) // 2\n    if nums[mid] == target:\n        ans = mid\n        break\n    elif nums[mid] < target:\n        left = mid + 1\n    else:\n        right = mid - 1\nprint("Found at:", ans)`,
    commonMistakes: [
      'Running Binary Search on an unsorted array.',
      'Using `while left < right` instead of `left <= right`, skipping a 1-item window.',
    ],
    complexity: { time: 'O(log n)', space: 'O(1)', rationale: 'Search space halves on every iteration.' },
    exercise: {
      question: 'Out of 1,000,000 sorted items, roughly how many checks does Binary Search need at most?',
      options: ['~20 checks', '~500,000 checks', '~1,000 checks'],
      correctIndex: 0,
      explanation: 'Because 2^20 > 1,000,000, halving 20 times narrows down to 1 item!',
    },
  },
  {
    id: 'bubble-sort',
    title: 'Bubble Sort',
    category: 'algorithms',
    difficulty: 'Beginner',
    visualKind: 'sorting',
    beginnerExplanation:
      'Bubble Sort compares neighbor pairs and swaps them if they are out of order, letting larger numbers "bubble" up to the right end.',
    realWorldExample: 'Lining up books by height by repeatedly swapping two neighbors whenever the taller one is on the left.',
    advancedExplanation:
      'Stable in-place O(n^2) comparison sort. With an early-exit `swapped` flag, already-sorted arrays finish in O(n).',
    code: `arr = [5, 2, 8, 1, 3]\nn = len(arr)\nfor i in range(n):\n    for j in range(0, n - i - 1):\n        if arr[j] > arr[j + 1]:\n            arr[j], arr[j + 1] = arr[j + 1], arr[j]\nprint(arr)`,
    commonMistakes: [
      'Comparing `arr[j]` with `arr[j + 1]` up to `n` instead of `n - i - 1`, causing `IndexError`.',
    ],
    complexity: { time: 'O(n²)', space: 'O(1)', rationale: 'Nested loops compare adjacent pairs.' },
    exercise: {
      question: 'After the first full pass of Bubble Sort on `[5, 2, 8, 1]`, which number is guaranteed at the far right?',
      options: ['8 (the largest)', '1 (the smallest)', '5'],
      correctIndex: 0,
      explanation: 'The largest value bubbles all the way to the last slot on pass 1.',
    },
  },
  {
    id: 'selection-sort',
    title: 'Selection Sort',
    category: 'algorithms',
    difficulty: 'Beginner',
    visualKind: 'sorting',
    beginnerExplanation:
      'Selection Sort scans the unsorted part to find the smallest item, then swaps it directly into the next sorted spot.',
    realWorldExample: 'Picking the smallest card from your hand and placing it at the front, then repeating for the rest.',
    advancedExplanation:
      'Performs O(n^2) comparisons but at most O(n) swaps—useful when writes are expensive.',
    code: `arr = [29, 10, 14, 37, 13]\nfor i in range(len(arr)):\n    min_idx = i\n    for j in range(i + 1, len(arr)):\n        if arr[j] < arr[min_idx]:\n            min_idx = j\n    arr[i], arr[min_idx] = arr[min_idx], arr[i]\nprint(arr)`,
    commonMistakes: [
      'Swapping inside the inner loop instead of finding `min_idx` first and swapping once per outer pass.',
    ],
    complexity: { time: 'O(n²)', space: 'O(1)', rationale: 'Always scans remaining n - i items to pick minimum.' },
    exercise: {
      question: 'How many swaps does Selection Sort do at most per outer loop pass?',
      options: ['1 swap', 'n swaps', 'log n swaps'],
      correctIndex: 0,
      explanation: 'It finds the minimum index first, then performs a single swap.',
    },
  },
  {
    id: 'insertion-sort',
    title: 'Insertion Sort',
    category: 'algorithms',
    difficulty: 'Beginner',
    visualKind: 'sorting',
    beginnerExplanation:
      'Insertion Sort picks one item at a time and slides it left into its exact sorted position among the items already sorted.',
    realWorldExample: 'Sorting playing cards in your hand one card at a time.',
    advancedExplanation:
      'Adaptive and stable O(n^2) sort; runs in O(n) on nearly sorted inputs and is used inside Timsort for small runs.',
    code: `arr = [12, 11, 13, 5, 6]\nfor i in range(1, len(arr)):\n    key = arr[i]\n    j = i - 1\n    while j >= 0 and arr[j] > key:\n        arr[j + 1] = arr[j]\n        j -= 1\n    arr[j + 1] = key\nprint(arr)`,
    commonMistakes: [
      'Forgetting `j >= 0` in the while condition, wrapping around to negative Python indices!',
    ],
    complexity: { time: 'O(n²) worst, O(n) nearly sorted', space: 'O(1)', rationale: 'Shifts elements left until sorted spot is found.' },
    exercise: {
      question: 'When is Insertion Sort surprisingly fast (`O(n)`)?',
      options: ['When the array is already nearly sorted', 'When the array is reversed', 'When the array has 10 million random items'],
      correctIndex: 0,
      explanation: 'Nearly sorted items rarely need to shift left.',
    },
  },
  {
    id: 'merge-sort',
    title: 'Merge Sort',
    category: 'algorithms',
    difficulty: 'Intermediate',
    visualKind: 'sorting',
    beginnerExplanation:
      'Merge Sort splits the list in half over and over until every piece has 1 item, then **merges** pairs back together in sorted order.',
    realWorldExample: 'Splitting a huge pile of exam papers among friends to sort small stacks, then zipping two sorted stacks into one.',
    advancedExplanation:
      'Divide-and-conquer stable sort guaranteeing O(n log n) worst-case time using O(n) auxiliary merge space.',
    code: `def merge_sort(arr):\n    if len(arr) <= 1:\n        return arr\n    mid = len(arr) // 2\n    left = merge_sort(arr[:mid])\n    right = merge_sort(arr[mid:])\n    res, i, j = [], 0, 0\n    while i < len(left) and j < len(right):\n        if left[i] <= right[j]:\n            res.append(left[i]); i += 1\n        else:\n            res.append(right[j]); j += 1\n    return res + left[i:] + right[j:]\n\nprint(merge_sort([8, 3, 5, 1, 9]))`,
    commonMistakes: [
      'Forgetting to append leftover items from `left[i:]` or `right[j:]` after one half finishes.',
    ],
    complexity: { time: 'O(n log n)', space: 'O(n)', rationale: 'log n split levels each doing O(n) merge work.' },
    exercise: {
      question: 'What is the base case that stops Merge Sort from splitting further?',
      options: ['List length is 0 or 1', 'List length is even', 'The first item is 0'],
      correctIndex: 0,
      explanation: 'A 1-element (or empty) list is already sorted!',
    },
  },
  {
    id: 'quick-sort',
    title: 'Quick Sort',
    category: 'algorithms',
    difficulty: 'Intermediate',
    visualKind: 'sorting',
    beginnerExplanation:
      'Quick Sort picks a **pivot** number, puts smaller numbers on the left and larger numbers on the right, then repeats on both sides.',
    realWorldExample: 'Organizing students by height by picking one student and asking shorter students to stand left and taller ones right.',
    advancedExplanation:
      'In-place divide-and-conquer sort with O(n log n) average time; randomized pivot selection avoids O(n^2) worst-case on sorted input.',
    code: `def quick_sort(arr):\n    if len(arr) <= 1:\n        return arr\n    pivot = arr[-1]\n    left = [x for x in arr[:-1] if x <= pivot]\n    right = [x for x in arr[:-1] if x > pivot]\n    return quick_sort(left) + [pivot] + quick_sort(right)\n\nprint(quick_sort([9, 3, 7, 1, 5]))`,
    commonMistakes: [
      'Not excluding the pivot from recursive sub-calls, causing infinite recursion.',
    ],
    complexity: { time: 'O(n log n) average, O(n²) worst', space: 'O(log n) stack', rationale: 'Balanced partitions split depth logarithmically.' },
    exercise: {
      question: 'After partitioning around `pivot = 5`, where do numbers smaller than `5` sit?',
      options: ['To the left of the pivot', 'To the right of the pivot', 'Removed from the array'],
      correctIndex: 0,
      explanation: 'Partitioning groups all values <= pivot to its left and > pivot to its right.',
    },
  },
  {
    id: 'tree-traversal',
    title: 'Tree Traversal',
    category: 'algorithms',
    difficulty: 'Intermediate',
    visualKind: 'tree_traversal',
    beginnerExplanation:
      'Tree Traversal is how we visit every node in a tree in a predictable order: **Inorder** (Left-Root-Right), **Preorder** (Root-Left-Right), **Postorder** (Left-Right-Root), or **Level-Order** (top-to-bottom).',
    realWorldExample: 'Reading a book’s Table of Contents (Preorder) vs summing folder sizes from subfolders up (Postorder).',
    advancedExplanation:
      'Inorder traversal on a BST outputs elements in sorted ascending order; Postorder safely frees child nodes before parent nodes.',
    code: `class Node:\n    def __init__(self, v, l=None, r=None):\n        self.val, self.left, self.right = v, l, r\n\ndef inorder(n, out):\n    if not n:\n        return\n    inorder(n.left, out)\n    out.append(n.val)\n    inorder(n.right, out)\n\nroot = Node(10, Node(5, Node(2), Node(7)), Node(15))\nres = []\ninorder(root, res)\nprint("Inorder:", res)`,
    commonMistakes: [
      'Mixing up Preorder (print before children) vs Inorder (print between left and right) vs Postorder (print after children).',
    ],
    complexity: { time: 'O(n)', space: 'O(h)', rationale: 'Every node is visited exactly once.' },
    exercise: {
      question: 'Which traversal prints a Binary Search Tree’s numbers in sorted order?',
      options: ['Inorder (Left → Root → Right)', 'Preorder', 'Postorder'],
      correctIndex: 0,
      explanation: 'Inorder visits smaller left nodes, then the node itself, then larger right nodes.',
    },
  },
  {
    id: 'graph-traversal',
    title: 'Graph Traversal',
    category: 'algorithms',
    difficulty: 'Intermediate',
    visualKind: 'graph_traversal',
    beginnerExplanation:
      'Graph Traversal explores a connected network starting from one node and remembering every visited node in a `visited` set so we never walk in circles.',
    realWorldExample: 'Exploring rooms in a castle and marking each doorway with chalk so you never enter the same room twice.',
    advancedExplanation:
      'Both BFS (queue) and DFS (stack/recursion) visit all reachable vertices and edges in O(V + E) time.',
    code: `graph = {"A": ["B", "C"], "B": ["D"], "C": ["D"], "D": []}\nvisited = set()\norder = []\ndef walk(node):\n    if node in visited:\n        return\n    visited.add(node)\n    order.append(node)\n    for nxt in graph[node]:\n        walk(nxt)\nwalk("A")\nprint("Visited:", order)`,
    commonMistakes: [
      'Marking a node as visited too late (after popping instead of when pushing), causing duplicate queue entries.',
    ],
    complexity: { time: 'O(V + E)', space: 'O(V)', rationale: 'Visits each vertex and checks each edge once.' },
    exercise: {
      question: 'What data structure prevents walking endlessly around a cycle in a graph?',
      options: ['A `visited` set', 'A sorting function', 'A math variable'],
      correctIndex: 0,
      explanation: 'Recording visited nodes stops re-visiting the same node.',
    },
  },
  {
    id: 'bfs',
    title: 'BFS (Breadth-First Search)',
    category: 'algorithms',
    difficulty: 'Intermediate',
    visualKind: 'graph_traversal',
    beginnerExplanation:
      'BFS explores **layer by layer** using a **Queue**: first all neighbors 1 step away, then 2 steps away, guaranteeing the shortest path in unweighted graphs!',
    realWorldExample: 'Ripples spreading outward in concentric circles when you drop a pebble in a pond.',
    advancedExplanation:
      'FIFO queue order guarantees the first time a target is reached is via minimum edge count (`O(V + E)`).',
    code: `from collections import deque\ngraph = {"A": ["B", "C"], "B": ["D"], "C": ["E"], "D": [], "E": []}\nq = deque(["A"])\nvisited = {"A"}\norder = []\nwhile q:\n    curr = q.popleft()\n    order.append(curr)\n    for nxt in graph[curr]:\n        if nxt not in visited:\n            visited.add(nxt)\n            q.append(nxt)\nprint("BFS:", order)`,
    commonMistakes: [
      'Using a Stack instead of a Queue (which turns BFS into DFS).',
    ],
    complexity: { time: 'O(V + E)', space: 'O(V)', rationale: 'Queue holds at most one frontier layer of vertices.' },
    exercise: {
      question: 'Which structure powers BFS to explore level by level?',
      options: ['Queue (FIFO)', 'Stack (LIFO)', 'Heap'],
      correctIndex: 0,
      explanation: 'FIFO ensures closer nodes are always processed before farther layers.',
    },
  },
  {
    id: 'dfs',
    title: 'DFS (Depth-First Search)',
    category: 'algorithms',
    difficulty: 'Intermediate',
    visualKind: 'graph_traversal',
    beginnerExplanation:
      'DFS explores **as deep as possible** down one path before backtracking to try another branch—powered by recursion or a **Stack**.',
    realWorldExample: 'Solving a maze by following one corridor all the way to a dead end, then walking back to the last turn.',
    advancedExplanation:
      'Ideal for cycle detection, topological sorting, connected components, and pathfinding (`O(V + E)`).',
    code: `graph = {"A": ["B", "C"], "B": ["D"], "C": [], "D": []}\nvisited = set()\norder = []\ndef dfs(node):\n    visited.add(node)\n    order.append(node)\n    for nxt in graph[node]:\n        if nxt not in visited:\n            dfs(nxt)\ndfs("A")\nprint("DFS:", order)`,
    commonMistakes: [
      'Forgetting `visited` check before recursing on neighbors.',
    ],
    complexity: { time: 'O(V + E)', space: 'O(V)', rationale: 'Recursion stack depth is at most V.' },
    exercise: {
      question: 'How does DFS decide which node to visit next?',
      options: ['Follows one branch as deep as possible before backtracking', 'Visits all direct neighbors first', 'Picks the largest number'],
      correctIndex: 0,
      explanation: 'DFS dives deep down each path before backing up.',
    },
  },
  {
    id: 'greedy',
    title: 'Greedy Algorithms',
    category: 'algorithms',
    difficulty: 'Intermediate',
    visualKind: 'greedy',
    beginnerExplanation:
      'A Greedy algorithm makes the **best-looking choice right now** at each step without looking ahead, hoping those local best choices lead to the global best answer.',
    realWorldExample: 'Making \$0.41 change with the fewest coins by always picking the largest coin that fits (25¢, then 10¢, then 5¢, then 1¢).',
    advancedExplanation:
      'Works cleanly when the problem exhibits the **greedy-choice property** and **optimal substructure** (e.g., Activity Selection, Huffman Coding, Dijkstra).',
    code: `coins = [25, 10, 5, 1]\namount = 41\npicked = []\nfor c in coins:\n    while amount >= c:\n        amount -= c\n        picked.append(c)\nprint("Coins used:", picked)`,
    commonMistakes: [
      'Assuming greedy works for ALL coin sets (for coins `[1, 3, 4]` and target `6`, greedy picks `4+1+1` = 3 coins, while DP finds `3+3` = 2 coins!).',
    ],
    complexity: { time: 'O(n log n) if sorting needed', space: 'O(1)', rationale: 'One linear greedy pass after ordering choices.' },
    exercise: {
      question: 'When does a Greedy algorithm fail?',
      options: ['When the best local step traps you out of a better global combination', 'When using integers', 'When using a loop'],
      correctIndex: 0,
      explanation: 'Some problems require trying combinations (DP) instead of taking the biggest immediate option.',
    },
  },
  {
    id: 'dynamic-programming',
    title: 'Dynamic Programming',
    category: 'algorithms',
    difficulty: 'Intermediate',
    visualKind: 'dp',
    beginnerExplanation:
      '**Dynamic Programming (DP)** breaks a big problem into smaller subproblems and **saves each answer in a table** so you never solve the same subproblem twice.',
    realWorldExample: 'Writing down `step 3 = 3` on a sticky note so when step 4 needs step 3, you just read the note instead of recounting!',
    advancedExplanation:
      'Applies when a problem has overlapping subproblems and optimal substructure. Implemented top-down (memoization) or bottom-up (tabulation).',
    code: `n = 5\ndp = [0] * (n + 1)\ndp[1] = 1\ndp[2] = 2\nfor i in range(3, n + 1):\n    dp[i] = dp[i - 1] + dp[i - 2]\nprint("Ways to climb 5 stairs:", dp[n])`,
    commonMistakes: [
      'Forgetting base cases `dp[1]` and `dp[2]` before filling the table.',
      'Recomputing recursive calls without memoization (turning O(n) into O(2^n)).',
    ],
    complexity: { time: 'O(n)', space: 'O(n) or O(1) optimized', rationale: 'Each subproblem index 1..n is computed once.' },
    exercise: {
      question: 'What is the core trick of Dynamic Programming?',
      options: ['Save subproblem answers so you never recompute them', 'Guess randomly until correct', 'Sort the array twice'],
      correctIndex: 0,
      explanation: 'Storing solved subproblems turns exponential repetition into fast table lookups.',
    },
  },
  {
    id: 'backtracking',
    title: 'Backtracking',
    category: 'algorithms',
    difficulty: 'Advanced',
    visualKind: 'backtracking',
    beginnerExplanation:
      '**Backtracking** tries building a solution one choice at a time: **Choose → Explore → Undo (Backtrack)**. If a path hits a dead end, it undoes the last step and tries another option.',
    realWorldExample: 'Solving a Sudoku puzzle with a pencil: write a number, see if it leads to a conflict, erase it, and try the next digit.',
    advancedExplanation:
      'Prunes invalid branches early in the state-space search tree before generating full permutations or subsets.',
    code: `nums = [1, 2]\nres = []\ndef backtrack(idx, path):\n    if idx == len(nums):\n        res.append(list(path))\n        return\n    path.append(nums[idx])\n    backtrack(idx + 1, path)\n    path.pop()\n    backtrack(idx + 1, path)\n\nbacktrack(0, [])\nprint("Subsets:", res)`,
    commonMistakes: [
      'Appending `path` directly (`res.append(path)`) instead of a copy (`list(path)`), causing all saved results to mutate!',
      'Forgetting `path.pop()` to undo the choice after exploring.',
    ],
    complexity: { time: 'O(2^n) subsets / O(n!) permutations', space: 'O(n) recursion depth', rationale: 'Explores branching decision tree.' },
    exercise: {
      question: 'Why do we call `path.pop()` right after the recursive call in backtracking?',
      options: ['To undo the choice before trying the next branch', 'To sort the results', 'To stop recursion'],
      correctIndex: 0,
      explanation: 'Undoing the choice restores `path` cleanly for sibling branches.',
    },
  },
];
