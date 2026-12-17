from __future__ import annotations

import re
from typing import Any, Dict, List

TERM_BANK: Dict[str, Dict[str, str]] = {
    "linked list": {
        "term": "Linked List",
        "meaning": "A chain of separate Node boxes where each node stores a value and a `next` arrow pointing to the following node.",
        "analogy": "Like a scavenger hunt: each clue card holds a number and tells you where the next card is hidden.",
    },
    "node": {
        "term": "Node",
        "meaning": "A single building-block object containing data (`val`) and a link (`next`, `left`, `right`) to other nodes.",
        "analogy": "One train car with cargo inside and a hook attaching to the next car.",
    },
    "head": {
        "term": "Head",
        "meaning": "The pointer variable referencing the very first node of a linked list.",
        "analogy": "The front door of the chain—without `head`, you cannot reach the rest of the nodes.",
    },
    "pointer": {
        "term": "Pointer",
        "meaning": "A variable that stores the location/reference of a node rather than copying the node.",
        "analogy": "A finger pointing at one specific train car as you walk down the train.",
    },
    "array": {
        "term": "Array",
        "meaning": "A numbered row of elements placed side by side in memory, accessed by index (0, 1, 2...).",
        "analogy": "Numbered lockers side by side in a school hallway.",
    },
    "indices": {
        "term": "Indices (Index)",
        "meaning": "Position numbers inside an array starting at 0 for the first item.",
        "analogy": "Seat numbers in a movie theater row starting from seat 0.",
    },
    "target": {
        "term": "Target",
        "meaning": "The goal value you are trying to find or sum up to.",
        "analogy": "The exact price tag you want two coins to add up to.",
    },
    "sorted": {
        "term": "Sorted",
        "meaning": "Arranged in increasing (or decreasing) order from smallest to largest.",
        "analogy": "Books arranged alphabetically or numbers lined up from 1 to 100.",
    },
    "o(log n)": {
        "term": "O(log n) Time",
        "meaning": "Cut the search space in half at every step so even 1,000,000 items take only ~20 steps.",
        "analogy": "Guessing a number between 1 and 100 by always guessing the middle.",
    },
    "binary tree": {
        "term": "Binary Tree",
        "meaning": "A branching hierarchy where every node has at most two children: `left` and `right`.",
        "analogy": "An upside-down tree starting from a single root at the top.",
    },
    "root": {
        "term": "Root",
        "meaning": "The topmost starting node of a tree.",
        "analogy": "The trunk base of a family tree.",
    },
    "leaf": {
        "term": "Leaf Node",
        "meaning": "A node at the bottom of a tree that has no children (`left` and `right` are None).",
        "analogy": "The tips of branches with no further splits.",
    },
    "dynamic programming": {
        "term": "Dynamic Programming (DP)",
        "meaning": "Solving a problem by breaking it into smaller overlapping subproblems and saving each answer so you never recompute it.",
        "analogy": "Writing down math answers on a notepad so when the same sub-question appears again, you read it instantly.",
    },
    "distinct": {
        "term": "Distinct",
        "meaning": "Unique / different from one another (no duplicate sequences counted twice).",
        "analogy": "Two different walking routes to the same destination count as 2 distinct ways.",
    },
    "hash map": {
        "term": "Hash Map",
        "meaning": "A dictionary storing key -> value pairs for near-instant lookups.",
        "analogy": "A phonebook index where looking up a name takes one jump instead of reading every page.",
    },
    "constraints": {
        "term": "Constraints",
        "meaning": "Guaranteed size and value limits on the input (telling you how fast your solution needs to be).",
        "analogy": "Bridge weight limits telling you what kind of vehicle can safely cross.",
    },
}


def _split_sentences(text: str) -> List[str]:
    raw_lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    sentences: List[str] = []
    for ln in raw_lines:
        parts = re.split(r"(?<=[.!?])\s+", ln)
        for p in parts:
            cleaned = p.strip()
            if cleaned:
                sentences.append(cleaned)
    return sentences


def _classify_sentence(sentence: str) -> str:
    low = sentence.lower()
    if low.startswith("example") or low.startswith("input:") or low.startswith("output:"):
        return "example"
    if "constraint" in low or "<=" in low or "range [" in low or "10^" in low:
        return "constraint"
    if low.startswith("given ") or "you are given" in low:
        return "input"
    if "return " in low or "output" in low or "find " in low or "write a function" in low:
        return "requirement"
    if "assume" in low or "you may not" in low or "must" in low:
        return "output"
    return "context"


def _extract_terms(text: str) -> List[Dict[str, str]]:
    low = text.lower()
    found = []
    seen = set()
    for key, info in TERM_BANK.items():
        if key in low and info["term"] not in seen:
            seen.add(info["term"])
            found.append({
                "term": info["term"],
                "meaning": info["meaning"],
                "conceptId": key.replace(" ", "_"),
                "analogy": info["analogy"],
            })
    return found


def _beginner_translation(sentence: str, role: str) -> str:
    if role == "input":
        return f"This tells us what raw ingredients the problem hands to your function: {sentence}"
    if role == "requirement":
        return f"This is the actual job your code must accomplish: {sentence}"
    if role == "constraint":
        return f"Guardrail / size limit: {sentence} — this tells you if brute force is fast enough or if you need a clever structure."
    if role == "example":
        return f"Concrete test case showing input going in and the expected answer coming out: {sentence}"
    return f"Background detail to keep in mind: {sentence}"


def _extract_numbers_list(text: str) -> List[int]:
    m = re.search(r"\[([-\d,\s]+)\]", text)
    if not m:
        return [1, 2, 3, 4]
    vals = []
    for part in m.group(1).split(","):
        part = part.strip()
        if re.match(r"^-?\d+$", part):
            vals.append(int(part))
    return vals[:12] if vals else [1, 2, 3, 4]


def analyze_question_text(prompt: str) -> Dict[str, Any]:
    low = prompt.lower()
    sentences_raw = _split_sentences(prompt)
    if not sentences_raw:
        sentences_raw = ["Paste a programming question to begin."]

    # Detect problem archetype for rich visual learning journey
    is_linked_list = "linked list" in low or ("node" in low and "head" in low and "reverse" in low)
    is_two_sum = "two sum" in low or ("add up to target" in low and "indices" in low)
    is_binary_search = "binary search" in low or ("sorted" in low and "o(log n)" in low)
    is_dp_stairs = "staircase" in low or ("climb" in low and "1 or 2" in low)
    is_tree = "binary tree" in low or ("root" in low and "depth" in low)

    all_terms = _extract_terms(prompt)
    sentence_objs = []
    for idx, s in enumerate(sentences_raw):
        role = _classify_sentence(s)
        terms_in_s = _extract_terms(s)
        sentence_objs.append({
            "id": f"sent_{idx}",
            "sentence": s,
            "role": role,
            "highlightedTerms": [
                {"term": t["term"], "meaning": t["meaning"], "conceptId": t["conceptId"]}
                for t in terms_in_s
            ],
            "beginnerTranslation": _beginner_translation(s, role),
            "visualCue": (
                "Watch the starting data structure appear on the stage."
                if role in ("input", "example")
                else "Keep this rule highlighted while checking edge cases."
            ),
        })

    # Extract constraints
    constraints = []
    for s in sentences_raw:
        if _classify_sentence(s) == "constraint" and not s.lower().startswith("constraints"):
            constraints.append({
                "rule": s.lstrip("- "),
                "whyItMatters": "Large input bounds (like 10^4) mean an O(n) or O(n log n) algorithm will feel instant while O(n^2) could slow down.",
            })
    if not constraints:
        constraints.append({
            "rule": "Handle empty or single-element edge cases safely.",
            "whyItMatters": "Interview tests always verify smallest inputs (0 or 1 item) first.",
        })

    terminology = [
        {
            "term": t["term"],
            "beginnerDefinition": t["meaning"],
            "visualAnalogy": t["analogy"],
        }
        for t in all_terms
    ]

    if is_linked_list:
        vals = _extract_numbers_list(prompt)
        ll_terms = [
            {"term": "Linked List", "beginnerDefinition": TERM_BANK["linked list"]["meaning"], "visualAnalogy": TERM_BANK["linked list"]["analogy"]},
            {"term": "Node", "beginnerDefinition": TERM_BANK["node"]["meaning"], "visualAnalogy": TERM_BANK["node"]["analogy"]},
            {"term": "Pointer", "beginnerDefinition": TERM_BANK["pointer"]["meaning"], "visualAnalogy": TERM_BANK["pointer"]["analogy"]},
            {"term": "Head", "beginnerDefinition": TERM_BANK["head"]["meaning"], "visualAnalogy": TERM_BANK["head"]["analogy"]},
        ]
        existing_names = {t["term"] for t in terminology}
        merged_terms = terminology + [t for t in ll_terms if t["term"] not in existing_names]
        return {
            "title": "Reverse a Singly Linked List",
            "difficulty": "Easy",
            "coreGoal": "Flip every node's `next` arrow to point backward instead of forward, then return the new front (`prev`).",
            "plainEnglishSummary": "Imagine a train where every car hooks to the car behind it. You walk car by car, unhook the forward link, and re-hook it to the car behind you.",
            "sentences": sentence_objs,
            "inputs": [{"name": "head", "type": "Node | None", "description": "Pointer to the first Node in the linked list."}],
            "outputs": [{"type": "Node | None", "description": "Pointer to the new first Node (which used to be the tail)."}],
            "constraints": constraints,
            "terminology": merged_terms,
            "examples": [
                {
                    "title": "Pointer Flip Walkthrough",
                    "inputDisplay": f"head = {vals}",
                    "outputDisplay": f"{list(reversed(vals))}",
                    "explanation": "Three pointers (`prev`, `curr`, `nxt`) move step-by-step so no node gets lost when flipping arrows.",
                    "visualType": "linked_list",
                    "initialState": {"nodes": vals, "prev": None, "curr": 0},
                    "steps": [
                        {"label": "Start: prev = None, curr points to head", "state": {"nodes": vals, "reversedUpTo": -1, "curr": 0}},
                        {"label": "Save curr.next, point curr.next -> prev", "state": {"nodes": vals, "reversedUpTo": 0, "curr": 1}},
                        {"label": "Advance prev and curr one node right", "state": {"nodes": vals, "reversedUpTo": 1, "curr": 2}},
                        {"label": "Continue until curr reaches None; prev is new head!", "state": {"nodes": list(reversed(vals)), "reversedUpTo": len(vals) - 1, "curr": -1}},
                    ],
                }
            ],
            "approaches": [
                {
                    "name": "Iterative Three-Pointer Reversal (Recommended)",
                    "intuition": "Keep `prev` behind `curr`. Before reversing `curr.next = prev`, save `nxt = curr.next` so you don't lose the rest of the list.",
                    "timeComplexity": "O(n) — visit each node once",
                    "spaceComplexity": "O(1) — only 3 pointer variables",
                    "pseudocodeSteps": [
                        "Set prev = None and curr = head",
                        "While curr is not None:",
                        "  Save nxt = curr.next",
                        "  Reverse arrow: curr.next = prev",
                        "  Move forward: prev = curr, curr = nxt",
                        "Return prev (the new head)",
                    ],
                }
            ],
            "guidedQuestions": [
                {
                    "question": "Why do we save `nxt = curr.next` BEFORE setting `curr.next = prev`?",
                    "options": [
                        "Because changing `curr.next` overwrites the bridge to the rest of the list",
                        "To sort the nodes in ascending order",
                        "To delete the first node automatically",
                    ],
                    "correctIndex": 0,
                    "hint": "Think about what happens to the link pointing to node 2 if you immediately point node 1 backward to None.",
                    "explanation": "Once `curr.next` points backward to `prev`, there would be no reference left to the remaining nodes unless we saved `nxt` first.",
                }
            ],
            "hints": [
                "First make sure you understand what a Node and `next` pointer look like visually.",
                "Use three sticky-note pointers: `prev` (already reversed), `curr` (working on now), `nxt` (rest of list).",
                "Watch out for an empty list (`head = None`): the loop simply skips and returns `None`.",
            ],
            "starterCode": {
                "python": """class Node:
    def __init__(self, val):
        self.val = val
        self.next = None

def reverse_list(head):
    prev = None
    curr = head
    while curr is not None:
        nxt = curr.next
        curr.next = prev
        prev = curr
        curr = nxt
    return prev

# Build 1 -> 2 -> 3 and reverse it
n1 = Node(1)
n2 = Node(2)
n3 = Node(3)
n1.next = n2
n2.next = n3

new_head = reverse_list(n1)
print("New head value:", new_head.val)""",
                "javascript": """function reverseList(arr) {
  let left = 0;
  let right = arr.length - 1;
  while (left < right) {
    let temp = arr[left];
    arr[left] = arr[right];
    arr[right] = temp;
    left++;
    right--;
  }
  return arr;
}
console.log(reverseList([1, 2, 3]));""",
            },
            "testHarnessCode": {
                "python": "assert new_head.val == 3 and new_head.next.val == 2 and new_head.next.next.val == 1",
            },
        }

    if is_two_sum:
        vals = _extract_numbers_list(prompt)
        t_match = re.search(r"target\s*=\s*(-?\d+)", low)
        target_val = int(t_match.group(1)) if t_match else 9
        return {
            "title": "Two Sum",
            "difficulty": "Easy",
            "coreGoal": "Find the two positions (indices) in `nums` whose values add up to `target`.",
            "plainEnglishSummary": "Instead of checking every pair one by one, remember each number you have already seen in a notebook (Hash Map) so you can instantly ask: 'Have I already seen `target - current`?'",
            "sentences": sentence_objs,
            "inputs": [
                {"name": "nums", "type": "list[int]", "description": "List of whole numbers."},
                {"name": "target", "type": "int", "description": "Target sum we want two different elements to equal."},
            ],
            "outputs": [{"type": "list[int]", "description": "Two index positions `[i, j]`."}],
            "constraints": constraints,
            "terminology": terminology,
            "examples": [
                {
                    "title": "Hash Map Lookup Step-by-Step",
                    "inputDisplay": f"nums = {vals}, target = {target_val}",
                    "outputDisplay": "[0, 1]",
                    "explanation": "At index 0 (value 2), we need 7. Save {2: 0}. At index 1 (value 7), we need 2 — it's already in `seen`!",
                    "visualType": "hash_map",
                    "initialState": {"nums": vals, "target": target_val, "seen": {}},
                    "steps": [
                        {"label": f"Check index 0 ({vals[0]}): need {target_val - vals[0]}", "state": {"index": 0, "seen": {str(vals[0]): 0}}},
                        {"label": f"Check index 1 ({vals[1] if len(vals) > 1 else 0}): complement found in seen!", "state": {"index": 1, "found": [0, 1]}},
                    ],
                }
            ],
            "approaches": [
                {
                    "name": "Brute Force Nested Loops",
                    "intuition": "Try every pair `(i, j)` and check if `nums[i] + nums[j] == target`.",
                    "timeComplexity": "O(n²)",
                    "spaceComplexity": "O(1)",
                    "pseudocodeSteps": ["For i from 0 to n-1:", "  For j from i+1 to n-1:", "    If nums[i] + nums[j] == target: return [i, j]"],
                },
                {
                    "name": "One-Pass Hash Map (Optimal)",
                    "intuition": "Store `value -> index` in a dictionary `seen` while scanning once.",
                    "timeComplexity": "O(n)",
                    "spaceComplexity": "O(n)",
                    "pseudocodeSteps": ["Create empty dictionary seen = {}", "For index i, num in nums:", "  needed = target - num", "  If needed in seen: return [seen[needed], i]", "  seen[num] = i"],
                },
            ],
            "guidedQuestions": [
                {
                    "question": "If `target = 9` and the current number is `2`, what number are we looking for in `seen`?",
                    "options": ["7 (because 9 - 2 = 7)", "11 (because 9 + 2 = 11)", "4 (because 9 / 2 = 4)"],
                    "correctIndex": 0,
                    "hint": "Subtract the current number from target.",
                    "explanation": "The complement is `target - current = 9 - 2 = 7`.",
                }
            ],
            "hints": [
                "Remember the problem asks for INDICES (positions), not the numbers themselves.",
                "For any number `x`, its partner must be `target - x`.",
                "Using a dictionary lets you check if `target - x` exists in O(1) instant time.",
            ],
            "starterCode": {
                "python": """def two_sum(nums, target):
    seen = {}
    for i in range(len(nums)):
        num = nums[i]
        needed = target - num
        if needed in seen:
            return [seen[needed], i]
        seen[num] = i
    return []

result = two_sum([2, 7, 11, 15], 9)
print("Indices:", result)""",
                "javascript": """let nums = [2, 7, 11, 15];
let target = 9;
let seen = {};
let answer = [];
for (let i = 0; i < nums.length; i++) {
  let needed = target - nums[i];
  if (needed in seen) {
    answer = [seen[needed], i];
    break;
  }
  seen[nums[i]] = i;
}
console.log(answer);""",
            },
            "testHarnessCode": {"python": "assert result == [0, 1]"},
        }

    if is_binary_search:
        vals = _extract_numbers_list(prompt)
        t_match = re.search(r"target\s*=\s*(-?\d+)", low)
        target_val = int(t_match.group(1)) if t_match else (vals[len(vals) // 2] if vals else 9)
        return {
            "title": "Binary Search in Sorted Array",
            "difficulty": "Beginner",
            "coreGoal": "Locate `target` inside a sorted array by repeatedly checking the middle element and cutting the remaining range in half.",
            "plainEnglishSummary": "Just like looking up a word in a paper dictionary: open the middle page. If your word comes later, throw away the left half and repeat!",
            "sentences": sentence_objs,
            "inputs": [
                {"name": "nums", "type": "list[int]", "description": "Sorted array of unique numbers."},
                {"name": "target", "type": "int", "description": "Number to search for."},
            ],
            "outputs": [{"type": "int", "description": "Index of target, or -1 if missing."}],
            "constraints": constraints,
            "terminology": terminology,
            "examples": [
                {
                    "title": "Halving Search Window",
                    "inputDisplay": f"nums = {vals}, target = {target_val}",
                    "outputDisplay": "index",
                    "explanation": "Keep `left` and `right` pointers framing the candidate window.",
                    "visualType": "array",
                    "initialState": {"nums": vals, "left": 0, "right": len(vals) - 1, "target": target_val},
                    "steps": [
                        {"label": "Check middle index between left and right", "state": {"left": 0, "mid": (len(vals) - 1) // 2, "right": len(vals) - 1}},
                        {"label": "Discard the half that cannot contain target", "state": {"left": (len(vals) - 1) // 2 + 1, "right": len(vals) - 1}},
                    ],
                }
            ],
            "approaches": [
                {
                    "name": "Binary Search (Two Pointers)",
                    "intuition": "Because `nums` is sorted, comparing `nums[mid]` tells us immediately which half to discard.",
                    "timeComplexity": "O(log n)",
                    "spaceComplexity": "O(1)",
                    "pseudocodeSteps": ["left = 0, right = len(nums) - 1", "While left <= right:", "  mid = (left + right) // 2", "  If nums[mid] == target: return mid", "  If nums[mid] < target: left = mid + 1", "  Else: right = mid - 1", "Return -1"],
                }
            ],
            "guidedQuestions": [
                {
                    "question": "Why does Binary Search ONLY work when the array is sorted?",
                    "options": [
                        "Because sorting guarantees everything left of `mid` is smaller and everything right is larger",
                        "Because unsorted arrays cannot have indices",
                        "Because Python requires sorted lists for loops",
                    ],
                    "correctIndex": 0,
                    "hint": "Think about how you know which half to safely throw away.",
                    "explanation": "Only sorted order guarantees that if `nums[mid] < target`, `target` cannot possibly sit to the left of `mid`.",
                }
            ],
            "hints": [
                "Use `left = 0` and `right = len(nums) - 1`.",
                "Loop `while left <= right:` so even a 1-element window gets checked.",
            ],
            "starterCode": {
                "python": """def binary_search(nums, target):
    left = 0
    right = len(nums) - 1
    while left <= right:
        mid = (left + right) // 2
        if nums[mid] == target:
            return mid
        elif nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1

idx = binary_search([-1, 0, 3, 5, 9, 12], 9)
print("Found at index:", idx)""",
                "javascript": """let nums = [-1, 0, 3, 5, 9, 12];
let target = 9;
let left = 0;
let right = nums.length - 1;
let ans = -1;
while (left <= right) {
  let mid = Math.floor((left + right) / 2);
  if (nums[mid] === target) { ans = mid; break; }
  if (nums[mid] < target) left = mid + 1;
  else right = mid - 1;
}
console.log(ans);""",
            },
            "testHarnessCode": {"python": "assert idx == 4"},
        }

    if is_dp_stairs:
        return {
            "title": "Climbing Stairs (Dynamic Programming)",
            "difficulty": "Easy",
            "coreGoal": "Count how many unique combinations of 1-step and 2-step moves reach step `n`.",
            "plainEnglishSummary": "To stand on step `n`, your very last move had to come from step `n-1` (1-step hop) or step `n-2` (2-step hop). So `ways(n) = ways(n-1) + ways(n-2)`!",
            "sentences": sentence_objs,
            "inputs": [{"name": "n", "type": "int", "description": "Total number of steps in the staircase."}],
            "outputs": [{"type": "int", "description": "Total distinct ways to reach the top."}],
            "constraints": constraints,
            "terminology": terminology or [
                {"term": "Dynamic Programming", "beginnerDefinition": TERM_BANK["dynamic programming"]["meaning"], "visualAnalogy": TERM_BANK["dynamic programming"]["analogy"]}
            ],
            "examples": [
                {
                    "title": "DP Table Progression",
                    "inputDisplay": "n = 4",
                    "outputDisplay": "5",
                    "explanation": "dp[1]=1, dp[2]=2, dp[3]=dp[2]+dp[1]=3, dp[4]=dp[3]+dp[2]=5.",
                    "visualType": "dp_table",
                    "initialState": {"dp": [0, 1, 2, 0, 0]},
                    "steps": [
                        {"label": "Base cases: step 1 has 1 way, step 2 has 2 ways", "state": {"dp": [1, 1, 2, 0, 0]}},
                        {"label": "Step 3 = Step 2 + Step 1 = 3", "state": {"dp": [1, 1, 2, 3, 0]}},
                        {"label": "Step 4 = Step 3 + Step 2 = 5", "state": {"dp": [1, 1, 2, 3, 5]}},
                    ],
                }
            ],
            "approaches": [
                {
                    "name": "Bottom-Up Dynamic Programming",
                    "intuition": "Build answers from step 1 up to step `n`, storing each step count in a list.",
                    "timeComplexity": "O(n)",
                    "spaceComplexity": "O(n) or O(1)",
                    "pseudocodeSteps": ["If n <= 2: return n", "dp = [0] * (n + 1)", "dp[1] = 1, dp[2] = 2", "For step from 3 to n: dp[step] = dp[step-1] + dp[step-2]", "Return dp[n]"],
                }
            ],
            "guidedQuestions": [
                {
                    "question": "If there are 2 ways to reach step 2 and 3 ways to reach step 3, how many ways reach step 4?",
                    "options": ["5 ways (2 + 3)", "6 ways (2 * 3)", "1 way"],
                    "correctIndex": 0,
                    "hint": "Your last hop to step 4 must come from step 3 or step 2.",
                    "explanation": "Every path to step 4 ends with +1 from step 3 or +2 from step 2, giving 3 + 2 = 5.",
                }
            ],
            "hints": [
                "Try writing out small cases by hand: n=1 (1), n=2 (2), n=3 (3), n=4 (5).",
                "Notice the Fibonacci pattern!",
            ],
            "starterCode": {
                "python": """def climb_stairs(n):
    if n <= 2:
        return n
    dp = [0] * (n + 1)
    dp[1] = 1
    dp[2] = 2
    for i in range(3, n + 1):
        dp[i] = dp[i - 1] + dp[i - 2]
    return dp[n]

ways = climb_stairs(4)
print("Ways for 4 stairs:", ways)""",
                "javascript": """let n = 4;
let dp = [0, 1, 2];
for (let i = 3; i <= n; i++) {
  dp[i] = dp[i - 1] + dp[i - 2];
}
console.log("Ways:", dp[n]);""",
            },
            "testHarnessCode": {"python": "assert ways == 5"},
        }

    if is_tree:
        return {
            "title": "Maximum Depth of Binary Tree",
            "difficulty": "Easy",
            "coreGoal": "Measure the longest path of nodes from the top root down to any bottom leaf.",
            "plainEnglishSummary": "Ask your left branch for its height and your right branch for its height. Take the taller one and add 1 for yourself!",
            "sentences": sentence_objs,
            "inputs": [{"name": "root", "type": "TreeNode | None", "description": "Topmost node of the binary tree."}],
            "outputs": [{"type": "int", "description": "Number of nodes along the deepest root-to-leaf path."}],
            "constraints": constraints,
            "terminology": terminology,
            "examples": [
                {
                    "title": "Recursive Tree Height",
                    "inputDisplay": "root = [3, 9, 20, null, null, 15, 7]",
                    "outputDisplay": "3",
                    "explanation": "Node 9 has depth 1; node 20's branch reaches 15 and 7 (depth 2). Root 3 adds 1 -> 1 + max(1, 2) = 3.",
                    "visualType": "tree",
                    "initialState": {"nodes": [3, 9, 20, None, None, 15, 7]},
                    "steps": [
                        {"label": "Visit root 3 -> ask left (9) and right (20)", "state": {"active": 3}},
                        {"label": "Left leaf 9 returns depth 1", "state": {"active": 9, "depth": 1}},
                        {"label": "Right subtree 20 -> 15/7 returns depth 2; root returns 3", "state": {"active": 20, "depth": 3}},
                    ],
                }
            ],
            "approaches": [
                {
                    "name": "Recursive Depth-First Search (DFS)",
                    "intuition": "Base case: empty node has depth 0. Otherwise `1 + max(depth(left), depth(right))`.",
                    "timeComplexity": "O(n)",
                    "spaceComplexity": "O(h) recursion stack",
                    "pseudocodeSteps": ["If node is None: return 0", "left_depth = max_depth(node.left)", "right_depth = max_depth(node.right)", "Return 1 + max(left_depth, right_depth)"],
                }
            ],
            "guidedQuestions": [
                {
                    "question": "What should `max_depth(None)` return when a branch is empty?",
                    "options": ["0", "1", "-1"],
                    "correctIndex": 0,
                    "hint": "An empty spot has zero nodes.",
                    "explanation": "Returning 0 for `None` serves as the base case so real leaf nodes calculate `1 + max(0, 0) = 1`.",
                }
            ],
            "hints": [
                "First identify the base case: what is the depth of an empty tree (`None`)?",
                "Each non-empty node contributes +1 level above its deeper child.",
            ],
            "starterCode": {
                "python": """class TreeNode:
    def __init__(self, val, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def max_depth(node):
    if node is None:
        return 0
    left_d = max_depth(node.left)
    right_d = max_depth(node.right)
    return 1 + max(left_d, right_d)

root = TreeNode(3, TreeNode(9), TreeNode(20, TreeNode(15), TreeNode(7)))
depth = max_depth(root)
print("Max depth:", depth)""",
                "javascript": """function depth(node) {
  if (!node) return 0;
  return 1 + Math.max(depth(node.left), depth(node.right));
}
let root = { val: 3, left: { val: 9 }, right: { val: 20, left: { val: 15 }, right: { val: 7 } } };
console.log("Max depth:", depth(root));""",
            },
            "testHarnessCode": {"python": "assert depth == 3"},
        }

    # General custom question parser fallback (extracts real inputs/outputs/difficulty from screenshot or text)
    first_line = sentences_raw[0][:85]
    nums_sample = _extract_numbers_list(prompt)
    extracted_inputs: List[Dict[str, str]] = []
    for var_m in re.finditer(r"\b([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(\[[^\]\n]+\]|\"[^\"\n]+\"|'[^'\n]+'|-?\d+)", prompt):
        vname, vval = var_m.group(1), var_m.group(2)
        if not any(inp["name"] == vname for inp in extracted_inputs):
            vtype = "list[int]" if vval.startswith("[") else ("str" if vval[0] in "\"'" else "int")
            extracted_inputs.append({"name": vname, "type": vtype, "description": f"Value shown in question: `{vname} = {vval}`"})
    if not extracted_inputs:
        extracted_inputs.append({"name": "input_data", "type": "Any", "description": f"Sample data extracted from problem: `{nums_sample}`."})

    out_match = re.search(r"Output\s*:\s*([^\n]+)", prompt, flags=re.IGNORECASE)
    in_match = re.search(r"Input\s*:\s*([^\n]+)", prompt, flags=re.IGNORECASE)
    est_difficulty = "Hard" if ("hard" in low or "dp" in low or "graph" in low) else ("Medium" if ("medium" in low or "tree" in low or "binary search" in low) else "Easy")

    return {
        "title": first_line if len(first_line) > 5 else "Custom Programming Problem",
        "difficulty": est_difficulty,
        "coreGoal": next((s for s in sentences_raw if _classify_sentence(s) == "requirement"), sentences_raw[0]),
        "plainEnglishSummary": "Break this problem into clear parts: identify what values arrive as input, what rule transforms them, and what answer comes out.",
        "sentences": sentence_objs,
        "inputs": extracted_inputs,
        "outputs": [
            {
                "type": "Expected Result",
                "description": (
                    f"Problem specifies output: `{out_match.group(1).strip()}`."
                    if out_match
                    else "Expected return value matching the problem statement."
                ),
            }
        ],
        "constraints": constraints,
        "terminology": terminology or [
            {"term": "Variable & Array", "beginnerDefinition": TERM_BANK["array"]["meaning"], "visualAnalogy": TERM_BANK["array"]["analogy"]}
        ],
        "examples": [
            {
                "title": "Sample Walkthrough",
                "inputDisplay": in_match.group(1).strip() if in_match else f"sample = {nums_sample}",
                "outputDisplay": out_match.group(1).strip() if out_match else "Step-by-step result",
                "explanation": "Watch each element of the input get inspected one step at a time.",
                "visualType": "array",
                "initialState": {"nums": nums_sample},
                "steps": [
                    {"label": "Start with the given input items", "state": {"nums": nums_sample, "index": 0}},
                    {"label": "Check each item against the problem rule", "state": {"nums": nums_sample, "index": min(1, len(nums_sample) - 1)}},
                    {"label": "Combine partial results into the final answer", "state": {"nums": nums_sample, "index": len(nums_sample) - 1}},
                ],
            }
        ],
        "approaches": [
            {
                "name": "Step-by-Step Direct Logic",
                "intuition": "Read each input carefully, trace the transformation rule on a tiny example, then turn each clear step into code.",
                "timeComplexity": "O(n)",
                "spaceComplexity": "O(1) - O(n)",
                "pseudocodeSteps": [
                    "Read and name the given inputs",
                    "Create an answer variable with a clean starting value",
                    "Visit each item in the input and apply the condition",
                    "Return the finished answer",
                ],
            }
        ],
        "guidedQuestions": [
            {
                "question": "Before writing any code, what two details from the question must we verify first?",
                "options": [
                    "Exact inputs going in and the expected output coming out",
                    "Which dark-mode theme the code editor uses",
                    "Adding the longest variable names possible",
                ],
                "correctIndex": 0,
                "hint": "Look back at Steps 2 and 3 — input and output come before loops or syntax!",
                "explanation": "Confirming the exact inputs, outputs, and limits ensures your code solves the real problem.",
            }
        ],
        "hints": [
            "Read the Input and Output example slowly before thinking about syntax.",
            "Try solving the tiny example by hand first—notice every comparison or count your brain makes.",
        ],
        "starterCode": {
            "python": f"""def solve(data):
    total = 0
    for item in data:
        total = total + item
    return total

sample = {nums_sample}
answer = solve(sample)
print("Answer:", answer)""",
            "javascript": f"""let sample = {nums_sample};
let total = 0;
for (let i = 0; i < sample.length; i++) {{
  total = total + sample[i];
}}
console.log("Answer:", total);""",
        },
        "testHarnessCode": {"python": "assert isinstance(answer, (int, float, list))"},
    }
