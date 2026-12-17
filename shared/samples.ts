export interface CodeSample {
  id: string;
  title: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  category: 'variables' | 'loops' | 'functions' | 'recursion' | 'linked-list' | 'sorting' | 'error';
  language: 'python' | 'javascript';
  description: string;
  code: string;
}

export interface CuratedQuestion {
  id: string;
  title: string;
  difficulty: 'Beginner' | 'Easy' | 'Medium';
  topic: string;
  prompt: string;
}

export const CODE_SAMPLES: CodeSample[] = [
  {
    id: 'beginner-variables',
    title: 'Variables & Math Flow',
    level: 'beginner',
    category: 'variables',
    language: 'python',
    description: 'Watch boxes get created, values fly inside, update, and combine.',
    code: `a = 10
b = 5
c = a + b
a = a + 3
print("Result:", c, "Updated a:", a)`,
  },
  {
    id: 'loop-sum',
    title: 'Loop Through Numbers',
    level: 'beginner',
    category: 'loops',
    language: 'python',
    description: 'See how a loop checks each item in an array and updates total.',
    code: `nums = [4, 7, 2, 9]
total = 0
for n in nums:
    if n > 5:
        total = total + n
    else:
        total = total + 1
print("Total:", total)`,
  },
  {
    id: 'linked-list-build',
    title: 'Linked List & Pointer Movement',
    level: 'intermediate',
    category: 'linked-list',
    language: 'python',
    description: 'Create Node objects and watch pointers physically connect and walk.',
    code: `class Node:
    def __init__(self, val):
        self.val = val
        self.next = None

head = Node(10)
second = Node(20)
third = Node(30)
head.next = second
second.next = third

curr = head
total = 0
while curr is not None:
    total = total + curr.val
    curr = curr.next
print("Sum:", total)`,
  },
  {
    id: 'recursion-factorial',
    title: 'Recursion Call Stack',
    level: 'intermediate',
    category: 'recursion',
    language: 'python',
    description: 'Explore nested function frames stacking up and unwinding with return values.',
    code: `def factorial(n):
    if n <= 1:
        return 1
    sub = factorial(n - 1)
    result = n * sub
    return result

ans = factorial(4)
print("4! =", ans)`,
  },
  {
    id: 'bubble-sort',
    title: 'Bubble Sort Comparisons',
    level: 'intermediate',
    category: 'sorting',
    language: 'python',
    description: 'Watch elements compare and swap step by step until sorted.',
    code: `arr = [5, 2, 8, 1, 3]
n = len(arr)
for i in range(n):
    for j in range(0, n - i - 1):
        if arr[j] > arr[j + 1]:
            temp = arr[j]
            arr[j] = arr[j + 1]
            arr[j + 1] = temp
print("Sorted:", arr)`,
  },
  {
    id: 'error-index',
    title: 'Error Diagnosis Demo',
    level: 'beginner',
    category: 'error',
    language: 'python',
    description: 'Trigger an IndexError so the visual error inspector shows why and how to fix it.',
    code: `items = [10, 20, 30]
index = 3
value = items[index]
print(value)`,
  },
  {
    id: 'js-variables',
    title: 'JavaScript Loop & Condition',
    level: 'beginner',
    category: 'loops',
    language: 'javascript',
    description: 'Real deterministic JavaScript execution visualized step by step.',
    code: `let score = 0;
let bonuses = [5, 12, 3, 15];
for (let i = 0; i < bonuses.length; i++) {
  if (bonuses[i] >= 10) {
    score = score + bonuses[i];
  }
}
console.log("Final score:", score);`,
  },
];

export const CURATED_QUESTIONS: CuratedQuestion[] = [
  {
    id: 'reverse-linked-list',
    title: 'Reverse a Linked List',
    difficulty: 'Easy',
    topic: 'Linked List',
    prompt: `Given the head of a singly linked list, reverse the list, and return the reversed list.

Example 1:
Input: head = [1, 2, 3, 4, 5]
Output: [5, 4, 3, 2, 1]

Constraints:
- The number of nodes in the list is in the range [0, 5000].
- -5000 <= Node.val <= 5000`,
  },
  {
    id: 'two-sum',
    title: 'Two Sum',
    difficulty: 'Easy',
    topic: 'Array & Hash Map',
    prompt: `Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target. You may assume that each input would have exactly one solution, and you may not use the same element twice.

Example 1:
Input: nums = [2, 7, 11, 15], target = 9
Output: [0, 1]

Constraints:
- 2 <= nums.length <= 10^4
- -10^9 <= nums[i] <= 10^9`,
  },
  {
    id: 'binary-search',
    title: 'Binary Search',
    difficulty: 'Beginner',
    topic: 'Searching',
    prompt: `Given an array of integers nums which is sorted in ascending order, and an integer target, write a function to search target in nums. If target exists, then return its index. Otherwise, return -1. You must write an algorithm with O(log n) runtime complexity.

Example 1:
Input: nums = [-1, 0, 3, 5, 9, 12], target = 9
Output: 4

Constraints:
- 1 <= nums.length <= 10^4
- All the integers in nums are unique and sorted in ascending order.`,
  },
  {
    id: 'climbing-stairs',
    title: 'Climbing Stairs (Dynamic Programming)',
    difficulty: 'Easy',
    topic: 'Dynamic Programming',
    prompt: `You are climbing a staircase. It takes n steps to reach the top. Each time you can either climb 1 or 2 steps. In how many distinct ways can you climb to the top?

Example 1:
Input: n = 4
Output: 5

Constraints:
- 1 <= n <= 45`,
  },
  {
    id: 'max-depth-binary-tree',
    title: 'Maximum Depth of Binary Tree',
    difficulty: 'Easy',
    topic: 'Binary Tree',
    prompt: `Given the root of a binary tree, return its maximum depth. A binary tree's maximum depth is the number of nodes along the longest path from the root node down to the farthest leaf node.

Example 1:
Input: root = [3, 9, 20, null, null, 15, 7]
Output: 3

Constraints:
- The number of nodes in the tree is in the range [0, 10^4].`,
  },
];
