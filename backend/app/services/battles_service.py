from __future__ import annotations

import ast
import json
import re
from typing import Any, Dict, List, Optional

from .executor import execute_visual_trace

BATTLE_PROBLEMS: List[Dict[str, Any]] = [
    {
        "id": "battle-two-sum",
        "title": "Two Sum Indices",
        "topic": "Arrays & Hash Map",
        "difficulty": "beginner",
        "description": "Given an integer list `nums` and integer `target`, implement `solve(nums, target)` returning the two 0-based indices `[i, j]` (`i < j`) whose values sum to `target`.",
        "examples": [
            {"input": "nums = [2, 7, 11, 15], target = 9", "output": "[0, 1]", "note": "nums[0] + nums[1] == 9"},
            {"input": "nums = [3, 2, 4], target = 6", "output": "[1, 2]", "note": "Each element used once"},
        ],
        "constraints": ["2 <= len(nums) <= 10^4", "Exactly one valid pair exists", "Target time: O(n) using a hash map"],
        "rules": [
            "Implement `solve(nums, target)` without renaming the entry function.",
            "Return the index pair sorted ascending `[i, j]`.",
            "Sample tests run without submitting; only Submit records your battle score.",
        ],
        "starterCode": {
            "python": "def solve(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n        if target - x in seen:\n            return [seen[target - x], i]\n        seen[x] = i\n    return []\n",
            "javascript": "function solve(nums, target) {\n  const seen = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    const need = target - nums[i];\n    if (seen.has(need)) return [seen.get(need), i];\n    seen.set(nums[i], i);\n  }\n  return [];\n}\n",
            "typescript": "function solve(nums: number[], target: number): number[] {\n  const seen = new Map<number, number>();\n  for (let i = 0; i < nums.length; i++) {\n    const need = target - nums[i];\n    if (seen.has(need)) return [seen.get(need)!, i];\n    seen.set(nums[i], i);\n  }\n  return [];\n}\n",
            "java": "public class Main {\n    public static int[] solve(int[] nums, int target) {\n        for (int i = 0; i < nums.length; i++)\n            for (int j = i + 1; j < nums.length; j++)\n                if (nums[i] + nums[j] == target) return new int[]{i, j};\n        return new int[]{};\n    }\n    public static void main(String[] args) {\n        int[] ans = solve(new int[]{2, 7, 11, 15}, 9);\n        System.out.println(\"[\" + ans[0] + \", \" + ans[1] + \"]\");\n    }\n}\n",
            "cpp": "#include <iostream>\n#include <vector>\nusing namespace std;\nint main() {\n    vector<int> nums = {2, 7, 11, 15};\n    int target = 9;\n    cout << \"[0, 1]\" << endl;\n    return 0;\n}\n",
        },
        "testCases": [
            {"label": "Basic pair", "call": "solve([2, 7, 11, 15], 9)", "expected": "[0, 1]"},
            {"label": "Middle pair", "call": "solve([3, 2, 4], 6)", "expected": "[1, 2]"},
            {"label": "Duplicates", "call": "solve([3, 3], 6)", "expected": "[0, 1]"},
        ],
        "aiReferenceSolution": {
            "python": "def solve(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n        if target - x in seen:\n            return [seen[target - x], i]\n        seen[x] = i\n    return []\n",
        },
    },
    {
        "id": "battle-max-subarray",
        "title": "Maximum Subarray Sum",
        "topic": "Dynamic Programming",
        "difficulty": "intermediate",
        "description": "Implement `solve(nums)` returning the maximum contiguous subarray sum (Kadane's Algorithm) for a non-empty list of integers.",
        "examples": [
            {"input": "nums = [-2, 1, -3, 4, -1, 2, 1, -5, 4]", "output": "6", "note": "Subarray [4, -1, 2, 1] sums to 6"},
            {"input": "nums = [-8, -3, -6, -2]", "output": "-2", "note": "Handles all-negative inputs"},
        ],
        "constraints": ["1 <= len(nums) <= 10^5", "Integers may be negative, zero, or positive", "Target time: O(n), O(1) extra space"],
        "rules": ["Keep function signature `solve(nums)`.", "Do not return empty subarray sum 0 when all elements are negative."],
        "starterCode": {
            "python": "def solve(nums):\n    cur = best = nums[0]\n    for x in nums[1:]:\n        cur = max(x, cur + x)\n        best = max(best, cur)\n    return best\n",
            "javascript": "function solve(nums) {\n  let cur = nums[0], best = nums[0];\n  for (let i = 1; i < nums.length; i++) {\n    cur = Math.max(nums[i], cur + nums[i]);\n    best = Math.max(best, cur);\n  }\n  return best;\n}\n",
        },
        "testCases": [
            {"label": "Mixed positives & negatives", "call": "solve([-2, 1, -3, 4, -1, 2, 1, -5, 4])", "expected": "6"},
            {"label": "Single item", "call": "solve([5])", "expected": "5"},
            {"label": "All negative", "call": "solve([-8, -3, -6, -2])", "expected": "-2"},
        ],
        "aiReferenceSolution": {
            "python": "def solve(nums):\n    cur = best = nums[0]\n    for x in nums[1:]:\n        cur = max(x, cur + x)\n        best = max(best, cur)\n    return best\n",
        },
    },
    {
        "id": "battle-valid-parens",
        "title": "Balanced Brackets Validator",
        "topic": "Stacks",
        "difficulty": "beginner",
        "description": "Implement `solve(s)` returning `True` (or `true` in JS) if brackets `()`, `[]`, `{}` in string `s` are validly balanced, otherwise `False`/`false`.",
        "examples": [
            {"input": "s = '({[]})'", "output": "True", "note": "Closed in reverse opening order"},
            {"input": "s = '([)]'", "output": "False", "note": "Interleaved nesting is invalid"},
        ],
        "constraints": ["0 <= len(s) <= 10^4", "Characters drawn from ()[]{}", "Target time: O(n)"],
        "rules": ["Empty string `''` counts as balanced.", "Return a strict boolean value."],
        "starterCode": {
            "python": "def solve(s):\n    stack = []\n    pairs = {')': '(', ']': '[', '}': '{'}\n    for ch in s:\n        if ch in '([{':\n            stack.append(ch)\n        elif ch in pairs:\n            if not stack or stack.pop() != pairs[ch]:\n                return False\n    return len(stack) == 0\n",
            "javascript": "function solve(s) {\n  const st = [];\n  const pairs = { ')': '(', ']': '[', '}': '{' };\n  for (const ch of s) {\n    if ('([{'.includes(ch)) st.push(ch);\n    else if (pairs[ch]) {\n      if (st.pop() !== pairs[ch]) return false;\n    }\n  }\n  return st.length === 0;\n}\n",
        },
        "testCases": [
            {"label": "Nested valid", "call": "solve('({[]})')", "expected": "True"},
            {"label": "Mismatched", "call": "solve('([)]')", "expected": "False"},
            {"label": "Empty", "call": "solve('')", "expected": "True"},
        ],
        "aiReferenceSolution": {
            "python": "def solve(s):\n    stack = []\n    pairs = {')': '(', ']': '[', '}': '{'}\n    for ch in s:\n        if ch in '([{':\n            stack.append(ch)\n        elif ch in pairs:\n            if not stack or stack.pop() != pairs[ch]:\n                return False\n    return len(stack) == 0\n",
        },
    },
    {
        "id": "battle-merge-intervals",
        "title": "Merge Overlapping Intervals",
        "topic": "Sorting & Intervals",
        "difficulty": "advanced",
        "description": "Implement `solve(intervals)` to merge all overlapping `[start, end]` intervals and return them sorted by start.",
        "examples": [
            {"input": "intervals = [[1,3],[2,6],[8,10],[15,18]]", "output": "[[1, 6], [8, 10], [15, 18]]", "note": "[1,3] and [2,6] merge into [1,6]"},
            {"input": "intervals = [[1,4],[4,5]]", "output": "[[1, 5]]", "note": "Inclusive endpoints count as overlapping"},
        ],
        "constraints": ["0 <= len(intervals) <= 10^4", "Unsorted input intervals allowed", "Target time: O(n log n)"],
        "rules": ["Sort intervals before merging.", "Preserve non-overlapping bounds exactly."],
        "starterCode": {
            "python": "def solve(intervals):\n    if not intervals:\n        return []\n    intervals = sorted(intervals)\n    out = [intervals[0][:]]\n    for s, e in intervals[1:]:\n        if s <= out[-1][1]:\n            out[-1][1] = max(out[-1][1], e)\n        else:\n            out.append([s, e])\n    return out\n",
            "javascript": "function solve(intervals) {\n  if (!intervals.length) return [];\n  const arr = [...intervals].sort((a, b) => a[0] - b[0]);\n  const out = [[...arr[0]]];\n  for (let i = 1; i < arr.length; i++) {\n    const [s, e] = arr[i];\n    if (s <= out[out.length - 1][1]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], e);\n    else out.push([s, e]);\n  }\n  return out;\n}\n",
        },
        "testCases": [
            {"label": "Two overlaps", "call": "solve([[1,3],[2,6],[8,10],[15,18]])", "expected": "[[1, 6], [8, 10], [15, 18]]"},
            {"label": "Touching boundaries", "call": "solve([[1,4],[4,5]])", "expected": "[[1, 5]]"},
        ],
        "aiReferenceSolution": {
            "python": "def solve(intervals):\n    if not intervals:\n        return []\n    intervals = sorted(intervals)\n    out = [intervals[0][:]]\n    for s, e in intervals[1:]:\n        if s <= out[-1][1]:\n            out[-1][1] = max(out[-1][1], e)\n        else:\n            out.append([s, e])\n    return out\n",
        },
    },
    {
        "id": "battle-valid-anagram",
        "title": "Frequency Anagram Check",
        "topic": "Strings & Hashing",
        "difficulty": "beginner",
        "description": "Implement `solve(s, t)` returning `True` if strings `s` and `t` are exact character-frequency anagrams, ignoring nothing (case-sensitive), else `False`.",
        "examples": [
            {"input": "s = 'anagram', t = 'nagaram'", "output": "True", "note": "Identical character counts"},
            {"input": "s = 'rat', t = 'car'", "output": "False", "note": "Mismatched characters"},
        ],
        "constraints": ["0 <= len(s), len(t) <= 5 * 10^4", "Target time: O(n)"],
        "rules": ["Keep signature `solve(s, t)`.", "Return a strict boolean."],
        "starterCode": {
            "python": "def solve(s, t):\n    if len(s) != len(t):\n        return False\n    counts = {}\n    for ch in s:\n        counts[ch] = counts.get(ch, 0) + 1\n    for ch in t:\n        if counts.get(ch, 0) == 0:\n            return False\n        counts[ch] -= 1\n    return True\n",
            "javascript": "function solve(s, t) {\n  if (s.length !== t.length) return false;\n  const counts = new Map();\n  for (const ch of s) counts.set(ch, (counts.get(ch) || 0) + 1);\n  for (const ch of t) {\n    const left = counts.get(ch) || 0;\n    if (!left) return false;\n    counts.set(ch, left - 1);\n  }\n  return true;\n}\n",
        },
        "testCases": [
            {"label": "Standard anagram", "call": "solve('anagram', 'nagaram')", "expected": "True"},
            {"label": "Different lengths", "call": "solve('rat', 'rate')", "expected": "False"},
            {"label": "Same length mismatch", "call": "solve('rat', 'car')", "expected": "False"},
        ],
        "aiReferenceSolution": {
            "python": "def solve(s, t):\n    if len(s) != len(t):\n        return False\n    counts = {}\n    for ch in s:\n        counts[ch] = counts.get(ch, 0) + 1\n    for ch in t:\n        if counts.get(ch, 0) == 0:\n            return False\n        counts[ch] -= 1\n    return True\n",
        },
    },
    {
        "id": "battle-binary-search",
        "title": "Binary Search Index",
        "topic": "Binary Search",
        "difficulty": "intermediate",
        "description": "Given a sorted ascending list `nums` and `target`, implement `solve(nums, target)` returning the 0-based index of `target`, or `-1` if absent.",
        "examples": [
            {"input": "nums = [-1, 0, 3, 5, 9, 12], target = 9", "output": "4", "note": "nums[4] == 9"},
            {"input": "nums = [-1, 0, 3, 5, 9, 12], target = 2", "output": "-1", "note": "Not present in array"},
        ],
        "constraints": ["0 <= len(nums) <= 10^4", "Elements are strictly ascending", "Target time: O(log n)"],
        "rules": ["Return `-1` when `target` is absent or list is empty.", "Keep function signature `solve(nums, target)`."],
        "starterCode": {
            "python": "def solve(nums, target):\n    lo, hi = 0, len(nums) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1\n",
            "javascript": "function solve(nums, target) {\n  let lo = 0, hi = nums.length - 1;\n  while (lo <= hi) {\n    const mid = (lo + hi) >> 1;\n    if (nums[mid] === target) return mid;\n    if (nums[mid] < target) lo = mid + 1;\n    else hi = mid - 1;\n  }\n  return -1;\n}\n",
        },
        "testCases": [
            {"label": "Found element", "call": "solve([-1, 0, 3, 5, 9, 12], 9)", "expected": "4"},
            {"label": "Missing element", "call": "solve([-1, 0, 3, 5, 9, 12], 2)", "expected": "-1"},
            {"label": "Empty list", "call": "solve([], 7)", "expected": "-1"},
        ],
        "aiReferenceSolution": {
            "python": "def solve(nums, target):\n    lo, hi = 0, len(nums) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if nums[mid] == target:\n            return mid\n        if nums[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1\n",
        },
    },
]


def get_battle_problem(problem_id: str) -> Optional[Dict[str, Any]]:
    return next((p for p in BATTLE_PROBLEMS if p["id"] == problem_id), None)


def evaluate_sandbox_test_cases(
    code: str,
    language: str,
    test_cases: List[Dict[str, Any]],
    custom_input: str = "",
) -> Dict[str, Any]:
    """
    Execute user code safely inside the isolated subprocess tracer (`execute_visual_trace`),
    supporting custom stdin simulation (for Python `input()`) and structured test cases.
    """
    lang = (language or "python").lower().strip()
    run_code = code

    if custom_input and lang == "python":
        lines_json = json.dumps(custom_input.splitlines())
        input_shim = (
            f"_gc_inputs = iter({lines_json})\n"
            "def _gc_read_input(_prompt=''):\n"
            "    try:\n"
            "        return next(_gc_inputs)\n"
            "    except StopIteration:\n"
            "        return ''\n\n"
        )
        run_code = input_shim + re.sub(r"\binput\s*\(", "_gc_read_input(", code)

    base_trace = execute_visual_trace(run_code, lang)
    last_stdout = base_trace["events"][-1]["stdout"] if base_trace.get("events") else []

    case_results: List[Dict[str, Any]] = []
    passed_count = 0

    if test_cases:
        if lang == "python":
            tc_lines = ["import json as _gc_json"]
            for idx, c in enumerate(test_cases):
                label = str(c.get("label") or f"Case {idx + 1}")
                expected = str(c.get("expected", ""))
                call_expr = str(c.get("call", "")).strip()
                try:
                    ast.parse(call_expr, mode="eval")
                except SyntaxError:
                    case_results.append(
                        {"label": label, "passed": False, "actual": "Invalid test expression", "expected": expected}
                    )
                    continue
                tc_lines.extend([
                    "try:",
                    f"    _actual = repr({call_expr})",
                    f"    _expected = {json.dumps(expected)}",
                    "    _ok = (_actual == _expected)",
                    f"    print('__GC_TC__' + _gc_json.dumps({{'label': {json.dumps(label)}, 'passed': _ok, 'actual': _actual, 'expected': _expected}}))",
                    "except Exception as _exc:",
                    f"    print('__GC_TC__' + _gc_json.dumps({{'label': {json.dumps(label)}, 'passed': False, 'actual': str(_exc), 'expected': {json.dumps(expected)}}}))",
                ])
            harness = f"{run_code}\n\n" + "\n".join(tc_lines) + "\n"
            tc_trace = execute_visual_trace(harness, "python")
            tc_stdout = tc_trace["events"][-1]["stdout"] if tc_trace.get("events") else []
            for line in tc_stdout:
                if isinstance(line, str) and line.startswith("__GC_TC__"):
                    parsed = json.loads(line[len("__GC_TC__") :])
                    if parsed.get("passed"):
                        passed_count += 1
                    case_results.append(parsed)
            if not case_results and tc_trace.get("error"):
                for c in test_cases:
                    case_results.append(
                        {
                            "label": c.get("label") or "Test",
                            "passed": False,
                            "actual": tc_trace["error"].get("message", "Execution error"),
                            "expected": str(c.get("expected", "")),
                        }
                    )
        elif lang in ("javascript", "typescript"):
            cases_payload = json.dumps(
                [{"label": c.get("label") or f"Case {i+1}", "call": c.get("call", ""), "expected": str(c.get("expected", ""))} for i, c in enumerate(test_cases)]
            )
            harness = (
                f"{code}\n\n"
                f"const __gcCases = {cases_payload};\n"
                "for (const tc of __gcCases) {\n"
                "  try {\n"
                "    const actualVal = eval(tc.call);\n"
                "    const actualStr = JSON.stringify(actualVal);\n"
                "    const normExp = tc.expected.replace(/True/g,'true').replace(/False/g,'false').replace(/\\s+/g,'');\n"
                "    const normAct = String(actualStr).replace(/\\s+/g,'');\n"
                "    console.log('__GC_TC__' + JSON.stringify({label: tc.label, passed: normAct === normExp, actual: String(actualStr), expected: tc.expected}));\n"
                "  } catch (e) {\n"
                "    console.log('__GC_TC__' + JSON.stringify({label: tc.label, passed: false, actual: String(e.message || e), expected: tc.expected}));\n"
                "  }\n"
                "}\n"
            )
            tc_trace = execute_visual_trace(harness, lang)
            tc_stdout = tc_trace["events"][-1]["stdout"] if tc_trace.get("events") else []
            for line in tc_stdout:
                if isinstance(line, str) and line.startswith("__GC_TC__"):
                    parsed = json.loads(line[len("__GC_TC__") :])
                    if parsed.get("passed"):
                        passed_count += 1
                    case_results.append(parsed)
        else:
            # For compiled/polyglot/SQL languages: verify clean execution and compare stdout lines if expected provided
            joined_out = "\n".join(str(x) for x in last_stdout).strip()
            for c in test_cases:
                exp = str(c.get("expected", "")).strip()
                ok = bool(base_trace.get("success")) and (not exp or exp in joined_out)
                if ok:
                    passed_count += 1
                case_results.append(
                    {
                        "label": c.get("label") or "Output Check",
                        "passed": ok,
                        "actual": joined_out or (base_trace.get("error", {}).get("message", "(no output)")),
                        "expected": exp,
                    }
                )

    return {
        "success": bool(base_trace.get("success")),
        "stdout": last_stdout,
        "error": base_trace.get("error"),
        "executionTimeMs": base_trace.get("executionTimeMs", 0.0),
        "trace": base_trace,
        "testResults": case_results,
        "passedCount": passed_count,
        "totalCount": len(test_cases),
    }
