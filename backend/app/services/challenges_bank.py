from __future__ import annotations

import random
from typing import Any, Dict, List, Optional, Tuple

# Verified coding challenge bank across topics, formats, difficulties, and languages.
CHALLENGES_BANK: List[Dict[str, Any]] = [
    {
        "id": "predict-var-1",
        "type": "predict_output",
        "topic": "fundamentals",
        "difficulty": "beginner",
        "language": "python",
        "relatedLessonId": "variables",
        "title": "Trace the Variable Reassignment",
        "code": "a = 4\nb = a + 3\na = 10\nprint(a, b)",
        "question": "What will `print(a, b)` display at the end?",
        "options": ["10 7", "10 13", "4 7", "7 10"],
        "correctAnswer": "10 7",
        "explanation": "`b` stored `4 + 3 = 7` BEFORE `a` changed to `10`. Reassigning `a` later does not retroactively change `b`.",
    },
    {
        "id": "predict-var-swap",
        "type": "predict_output",
        "topic": "fundamentals",
        "difficulty": "beginner",
        "language": "python",
        "relatedLessonId": "variables",
        "title": "Swap Without Tuple Unpacking",
        "code": "x = 5\ny = 9\nx = y\ny = x\nprint(x, y)",
        "question": "What gets printed after these two assignments?",
        "options": ["9 9", "9 5", "5 9", "5 5"],
        "correctAnswer": "9 9",
        "explanation": "`x = y` overwrites `x` with `9`, losing the original `5`! That is why a temporary variable (`temp = x`) or `x, y = y, x` is needed to swap values.",
    },
    {
        "id": "predict-cond-1",
        "type": "predict_output",
        "topic": "fundamentals",
        "difficulty": "beginner",
        "language": "python",
        "relatedLessonId": "conditions",
        "title": "First Matching Branch Wins",
        "code": "score = 82\nif score >= 90:\n    grade = 'A'\nelif score >= 75:\n    grade = 'B'\nelif score >= 60:\n    grade = 'C'\nelse:\n    grade = 'D'\nprint(grade)",
        "question": "Which grade is stored in `grade`?",
        "options": ["B", "C", "B and C", "A"],
        "correctAnswer": "B",
        "explanation": "In an `if / elif / else` chain, Python stops at the very first `True` condition (`82 >= 75`) and skips the remaining branches.",
    },
    {
        "id": "predict-loop-acc",
        "type": "predict_output",
        "topic": "loops",
        "difficulty": "beginner",
        "language": "python",
        "relatedLessonId": "loops",
        "title": "Filtered Loop Accumulator",
        "code": "total = 0\nfor x in [2, 5, 1, 4]:\n    if x > 2:\n        total = total + x\nprint(total)",
        "question": "What final value does `total` hold?",
        "options": ["9", "12", "5", "7"],
        "correctAnswer": "9",
        "explanation": "Only values strictly greater than `2` are added: `5 + 4 = 9` (`2` and `1` fail `x > 2`).",
    },
    {
        "id": "predict-while-break",
        "type": "predict_output",
        "topic": "loops",
        "difficulty": "beginner",
        "language": "python",
        "relatedLessonId": "loops",
        "title": "Early Exit with break",
        "code": "n = 1\nwhile n < 10:\n    if n == 4:\n        break\n    n += 1\nprint(n)",
        "question": "What value of `n` is printed?",
        "options": ["4", "3", "5", "10"],
        "correctAnswer": "4",
        "explanation": "`n` steps 1 -> 2 -> 3 -> 4. When `n == 4` becomes True, `break` stops the loop immediately before `n += 1` runs again.",
    },
    {
        "id": "find-error-index",
        "type": "find_error",
        "topic": "arrays_strings",
        "difficulty": "beginner",
        "language": "python",
        "relatedLessonId": "arrays",
        "title": "Spot the Off-by-One List Bug",
        "code": "nums = [10, 20, 30]\nprint(nums[3])",
        "question": "Which explanation correctly describes the bug?",
        "options": [
            "Line 2 causes IndexError: valid indexes for 3 items are 0, 1, and 2",
            "Line 1 is invalid: lists cannot hold 3 integers",
            "Line 2 fails because print requires str(nums[3])",
        ],
        "correctAnswer": "Line 2 causes IndexError: valid indexes for 3 items are 0, 1, and 2",
        "explanation": "List indexing starts at 0, so the last element `30` lives at `nums[2]`, not `nums[3]`.",
    },
    {
        "id": "predict-slice-str",
        "type": "predict_output",
        "topic": "arrays_strings",
        "difficulty": "beginner",
        "language": "python",
        "relatedLessonId": "strings",
        "title": "String Slicing Window",
        "code": "word = 'MAYURA'\nprint(word[1:4])",
        "question": "What substring does `word[1:4]` extract?",
        "options": ["AYU", "MAY", "AYUR", "YUR"],
        "correctAnswer": "AYU",
        "explanation": "Slices include the start index (`1` = 'A') and stop BEFORE index `4` ('R'), keeping indexes 1, 2, 3 -> `'AYU'`.",
    },
    {
        "id": "predict-py-mut",
        "type": "predict_output",
        "topic": "oop_python",
        "difficulty": "intermediate",
        "language": "python",
        "relatedLessonId": "arrays",
        "title": "Shared List Reference Trap",
        "code": "a = [1, 2, 3]\nb = a\nb.append(4)\nprint(len(a), len(b))",
        "question": "What do `len(a)` and `len(b)` print?",
        "options": ["4 4", "3 4", "3 3", "Error"],
        "correctAnswer": "4 4",
        "explanation": "`b = a` points both names at the exact same list object in memory, so `b.append(4)` modifies what `a` sees too.",
    },
    {
        "id": "complete-rec-base",
        "type": "code_completion",
        "topic": "recursion_dp",
        "difficulty": "beginner",
        "language": "python",
        "relatedLessonId": "recursion",
        "title": "Complete the Recursion Base Case",
        "code": "def countdown(n):\n    if ___:\n        return\n    print(n)\n    countdown(n - 1)",
        "question": "Which condition stops recursion cleanly when `n` reaches 0?",
        "options": ["n <= 0", "n > 0", "n == 10", "n != 0"],
        "correctAnswer": "n <= 0",
        "explanation": "Stopping at `n <= 0` prevents infinite recursion when `n` hits `0` (and safely catches negative inputs too).",
    },
    {
        "id": "predict-func-scope",
        "type": "predict_output",
        "topic": "fundamentals",
        "difficulty": "intermediate",
        "language": "python",
        "relatedLessonId": "functions",
        "title": "Missing return Value",
        "code": "def double(n):\n    result = n * 2\n\nans = double(6)\nprint(ans)",
        "question": "What is printed by `print(ans)`?",
        "options": ["None", "12", "6", "NameError"],
        "correctAnswer": "None",
        "explanation": "`double` calculated `12` locally but never ran `return result`, so Python functions return `None` by default.",
    },
    {
        "id": "predict-stack-1",
        "type": "predict_output",
        "topic": "stacks_queues",
        "difficulty": "beginner",
        "language": "python",
        "relatedLessonId": "stacks",
        "title": "LIFO Stack Push & Pop",
        "code": "st = []\nst.append('A')\nst.append('B')\nst.append('C')\nfirst_out = st.pop()\nst.append('D')\nprint(first_out, st[-1])",
        "question": "What are `first_out` and the current top `st[-1]`?",
        "options": ["C D", "A D", "C B", "A B"],
        "correctAnswer": "C D",
        "explanation": "Stacks are Last-In, First-Out: `'C'` was pushed last so `.pop()` returns `'C'`, and `'D'` becomes the new top.",
    },
    {
        "id": "predict-queue-1",
        "type": "predict_output",
        "topic": "stacks_queues",
        "difficulty": "beginner",
        "language": "python",
        "relatedLessonId": "queues",
        "title": "FIFO Queue Serving Order",
        "code": "from collections import deque\nq = deque(['Maya', 'Leo', 'Sam'])\nq.popleft()\nq.append('Zoe')\nprint(q[0])",
        "question": "Who is at the front of the queue `q[0]` now?",
        "options": ["Leo", "Maya", "Sam", "Zoe"],
        "correctAnswer": "Leo",
        "explanation": "Queues are First-In, First-Out: `'Maya'` leaves via `popleft()`, leaving `'Leo'` at the front (`q[0]`).",
    },
    {
        "id": "find-error-ll",
        "type": "find_error",
        "topic": "linked_lists",
        "difficulty": "intermediate",
        "language": "python",
        "relatedLessonId": "linked-lists",
        "title": "Don't Drop the Rest of the Chain",
        "code": "# Goal: move curr forward to next node\n# curr = curr.next.val\nwhile curr != None:\n    print(curr.val)\n    curr = curr.val",
        "question": "Why does `curr = curr.val` break linked list traversal?",
        "options": [
            "It replaces the Node pointer with an integer value; it must be `curr = curr.next`",
            "Linked lists must be indexed using `curr[i]`",
            "`while curr != None` causes an infinite loop for empty lists",
        ],
        "correctAnswer": "It replaces the Node pointer with an integer value; it must be `curr = curr.next`",
        "explanation": "To hop to the next box in memory, you follow the `.next` reference (`curr = curr.next`), not the stored value `.val`.",
    },
    {
        "id": "predict-hash-freq",
        "type": "predict_output",
        "topic": "arrays_strings",
        "difficulty": "intermediate",
        "language": "python",
        "relatedLessonId": "hash-tables",
        "title": "Hash Map Counting Pattern",
        "code": "counts = {}\nfor ch in 'banana':\n    counts[ch] = counts.get(ch, 0) + 1\nprint(counts['a'], counts.get('z', 0))",
        "question": "What does `print(...)` output?",
        "options": ["3 0", "2 0", "3 None", "KeyError"],
        "correctAnswer": "3 0",
        "explanation": "`'a'` appears 3 times in `'banana'`, and `counts.get('z', 0)` safely returns default `0` instead of raising KeyError.",
    },
    {
        "id": "concept-bst-order",
        "type": "concept_check",
        "topic": "trees_graphs",
        "difficulty": "intermediate",
        "language": "python",
        "relatedLessonId": "binary-search-trees",
        "title": "Binary Search Tree Rule",
        "code": "      10\n     /  \\\n    5    15\n   / \\\n  2   7",
        "question": "In which order does **Inorder Traversal** (`left -> node -> right`) print this BST?",
        "options": ["2, 5, 7, 10, 15", "10, 5, 2, 7, 15", "2, 7, 5, 15, 10", "10, 5, 15, 2, 7"],
        "correctAnswer": "2, 5, 7, 10, 15",
        "explanation": "Inorder traversal on a valid Binary Search Tree always visits nodes in ascending sorted order!",
    },
    {
        "id": "complete-tree-height",
        "type": "code_completion",
        "topic": "trees_graphs",
        "difficulty": "intermediate",
        "language": "python",
        "relatedLessonId": "binary-trees",
        "title": "Binary Tree Depth Base Case",
        "code": "def max_depth(root):\n    if ___:\n        return 0\n    return 1 + max(max_depth(root.left), max_depth(root.right))",
        "question": "What should fill `___` so recursion stops below leaf nodes?",
        "options": ["root is None", "root.left is None", "root.val == 0", "root is not None"],
        "correctAnswer": "root is None",
        "explanation": "When we step past a leaf child pointer (`None`), there are 0 nodes left, so `if root is None: return 0` stops cleanly.",
    },
    {
        "id": "concept-bfs-dfs",
        "type": "concept_check",
        "topic": "trees_graphs",
        "difficulty": "intermediate",
        "language": "python",
        "relatedLessonId": "bfs",
        "title": "Shortest Unweighted Path Structure",
        "code": "Explore level 1 neighbors first,\nthen level 2 neighbors, layer by layer.",
        "question": "Which data structure powers Breadth-First Search (BFS) layer-by-layer exploration?",
        "options": ["Queue (FIFO)", "Stack (LIFO)", "Unsorted Set", "Binary Heap"],
        "correctAnswer": "Queue (FIFO)",
        "explanation": "BFS uses a Queue so nodes discovered closer to the start get processed before nodes discovered farther away.",
    },
    {
        "id": "complexity-bin-search",
        "type": "complexity",
        "topic": "sorting_searching",
        "difficulty": "beginner",
        "language": "python",
        "relatedLessonId": "binary-search",
        "title": "Why Binary Search Is So Fast",
        "code": "while left <= right:\n    mid = (left + right) // 2\n    if nums[mid] == target:\n        return mid\n    elif nums[mid] < target:\n        left = mid + 1\n    else:\n        right = mid - 1",
        "question": "What is the worst-case time complexity of Binary Search on a sorted list of `n` items?",
        "options": ["O(log n)", "O(n)", "O(n^2)", "O(1)"],
        "correctAnswer": "O(log n)",
        "explanation": "Each comparison cuts the remaining search range in half, so doubling `n` only adds 1 extra step: `O(log n)`.",
    },
    {
        "id": "predict-two-sum",
        "type": "complexity",
        "topic": "arrays_strings",
        "difficulty": "intermediate",
        "language": "python",
        "relatedLessonId": "hash-tables",
        "title": "Upgrade Nested Loops to a Hash Map",
        "code": "seen = {}\nfor i, x in enumerate(nums):\n    need = target - x\n    if need in seen:\n        return [seen[need], i]\n    seen[x] = i",
        "question": "What is the average time complexity of this Two Sum hash-map solution?",
        "options": ["O(n)", "O(n^2)", "O(n log n)", "O(log n)"],
        "correctAnswer": "O(n)",
        "explanation": "We loop once (`O(n)`) and each dictionary lookup `need in seen` is `O(1)` on average!",
    },
    {
        "id": "predict-dp-stairs",
        "type": "predict_output",
        "topic": "recursion_dp",
        "difficulty": "advanced",
        "language": "python",
        "relatedLessonId": "dp",
        "title": "Climbing Stairs DP Table",
        "code": "dp = [1, 1, 2, 0, 0]\nfor i in range(3, 5):\n    dp[i] = dp[i - 1] + dp[i - 2]\nprint(dp[4])",
        "question": "In how many ways can you climb 4 stairs taking 1 or 2 steps (`dp[4]`)?",
        "options": ["5", "3", "4", "8"],
        "correctAnswer": "5",
        "explanation": "`dp[3] = dp[2] + dp[1] = 2 + 1 = 3`, then `dp[4] = dp[3] + dp[2] = 3 + 2 = 5`.",
    },
    {
        "id": "predict-oop-init",
        "type": "predict_output",
        "topic": "oop_python",
        "difficulty": "intermediate",
        "language": "python",
        "relatedLessonId": "functions",
        "title": "Object Method State Update",
        "code": "class Counter:\n    def __init__(self, start=0):\n        self.value = start\n    def inc(self, step=2):\n        self.value += step\n\nc = Counter(3)\nc.inc()\nc.inc(5)\nprint(c.value)",
        "question": "What does `print(c.value)` display?",
        "options": ["10", "5", "7", "8"],
        "correctAnswer": "10",
        "explanation": "`Counter(3)` starts at `3`, `c.inc()` adds default `2` (-> `5`), then `c.inc(5)` adds `5` (-> `10`).",
    },
    {
        "id": "predict-js-equality",
        "type": "predict_output",
        "topic": "fundamentals",
        "difficulty": "intermediate",
        "language": "javascript",
        "relatedLessonId": "conditions",
        "title": "JavaScript Strict vs Loose Check",
        "code": "let a = 5;\nlet b = '5';\nconsole.log(a == b, a === b);",
        "question": "What does `console.log(a == b, a === b)` output?",
        "options": ["true false", "false false", "true true", "false true"],
        "correctAnswer": "true false",
        "explanation": "`==` converts types (`5 == '5'` is `true`), whereas `===` checks BOTH value and type (`5 === '5'` is `false`).",
    },
    {
        "id": "predict-c-pointer",
        "type": "predict_output",
        "topic": "linked_lists",
        "difficulty": "advanced",
        "language": "c",
        "relatedLessonId": "linked-lists",
        "title": "Dereferencing a C Pointer",
        "code": "int hp = 100;\nint *ptr = &hp;\n*ptr = 65;\nprintf(\"%d\", hp);",
        "question": "What number does `printf` print for `hp`?",
        "options": ["65", "100", "0", "Address of hp"],
        "correctAnswer": "65",
        "explanation": "`ptr` stores the memory address of `hp`. Assigning `*ptr = 65` writes `65` directly into `hp`'s memory slot!",
    },
    {
        "id": "find-error-sql",
        "type": "find_error",
        "topic": "fundamentals",
        "difficulty": "beginner",
        "language": "sql",
        "relatedLessonId": "hash-tables",
        "title": "Spot the SQL Filter Mistake",
        "code": "SELECT name, score\nFROM players\nIF score > 50;",
        "question": "What needs to be fixed for this SQL query to work?",
        "options": [
            "Replace `IF` with `WHERE` before `score > 50`",
            "Replace `SELECT` with `PRINT`",
            "Put quotes around `players`",
        ],
        "correctAnswer": "Replace `IF` with `WHERE` before `score > 50`",
        "explanation": "SQL uses the `WHERE` clause (not `IF`) to filter table rows.",
    },
]

CHALLENGE_TOPICS = [
    {"id": "all", "label": "All Topics"},
    {"id": "fundamentals", "label": "Fundamentals"},
    {"id": "loops", "label": "Loops"},
    {"id": "arrays_strings", "label": "Arrays & Strings"},
    {"id": "linked_lists", "label": "Linked Lists & Pointers"},
    {"id": "stacks_queues", "label": "Stacks & Queues"},
    {"id": "trees_graphs", "label": "Trees & Graphs"},
    {"id": "recursion_dp", "label": "Recursion & DP"},
    {"id": "sorting_searching", "label": "Search & Sort"},
    {"id": "oop_python", "label": "OOP & Python"},
]


def select_challenges_batch(
    *,
    state: Dict[str, Any],
    topic: str = "all",
    difficulty: str = "all",
    refresh: bool = False,
    batch_size: int = 6,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """
    Pick a stable set of challenges for the current session.
    - Never shuffles or swaps questions mid-attempt when refresh=False if the active batch already matches filters.
    - When refresh=True or filters change, prioritizes uncompleted / unseen challenges before repeating solved ones.
    """
    completed_ids = list(state.get("completedIds", []))
    attempted_ids = list(state.get("attemptedIds", []))
    active_ids = list(state.get("activeIds", []))
    last_topic = state.get("topic", "all")
    last_difficulty = state.get("difficulty", "all")

    pool = [
        c
        for c in CHALLENGES_BANK
        if (topic == "all" or c["topic"] == topic)
        and (difficulty == "all" or c["difficulty"] == difficulty)
    ]

    pool_by_id = {c["id"]: c for c in pool}
    filters_changed = (topic != last_topic) or (difficulty != last_difficulty)

    if not refresh and not filters_changed and active_ids:
        preserved = [pool_by_id[cid] for cid in active_ids if cid in pool_by_id]
        if preserved:
            new_state = {
                "activeIds": [c["id"] for c in preserved],
                "completedIds": completed_ids,
                "attemptedIds": attempted_ids,
                "topic": topic,
                "difficulty": difficulty,
            }
            return preserved, new_state

    # Priority order for fresh rotation:
    # 1. Unattempted & not currently on screen
    # 2. Attempted-but-uncompleted & not currently on screen
    # 3. Remaining uncompleted (even if previously shown)
    # 4. Completed challenges (only after uncompleted are exhausted)
    active_set = set(active_ids) if refresh else set()
    completed_set = set(completed_ids)
    attempted_set = set(attempted_ids)

    tier_unseen_fresh = [c for c in pool if c["id"] not in completed_set and c["id"] not in attempted_set and c["id"] not in active_set]
    tier_retry_fresh = [c for c in pool if c["id"] not in completed_set and c["id"] in attempted_set and c["id"] not in active_set]
    tier_remaining_open = [c for c in pool if c["id"] not in completed_set and c["id"] in active_set]
    tier_completed_other = [c for c in pool if c["id"] in completed_set and c["id"] not in active_set]
    tier_completed_same = [c for c in pool if c["id"] in completed_set and c["id"] in active_set]

    for bucket in (tier_unseen_fresh, tier_retry_fresh, tier_remaining_open, tier_completed_other, tier_completed_same):
        random.shuffle(bucket)

    ordered = tier_unseen_fresh + tier_retry_fresh + tier_remaining_open + tier_completed_other + tier_completed_same
    chosen = ordered[: min(batch_size, len(pool))]

    new_state = {
        "activeIds": [c["id"] for c in chosen],
        "completedIds": completed_ids,
        "attemptedIds": attempted_ids,
        "topic": topic,
        "difficulty": difficulty,
    }
    return chosen, new_state
