import type { ProgrammingLanguage } from './types';

export interface CodeSample {
  id: string;
  title: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  category:
    | 'variables'
    | 'loops'
    | 'functions'
    | 'recursion'
    | 'linked-list'
    | 'sorting'
    | 'pointers'
    | 'sql'
    | 'web'
    | 'error';
  language: ProgrammingLanguage;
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
    title: 'Linked List & Pointers',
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
    title: 'JavaScript Score Loop',
    level: 'beginner',
    category: 'loops',
    language: 'javascript',
    description: 'Live JavaScript VM execution visualized step by step.',
    code: `let score = 0;
let bonuses = [5, 12, 3, 15];
for (let i = 0; i < bonuses.length; i++) {
  if (bonuses[i] >= 10) {
    score = score + bonuses[i];
  }
}
console.log("Final score:", score);`,
  },
  {
    id: 'ts-typed-sum',
    title: 'TypeScript Typed Function',
    level: 'beginner',
    category: 'functions',
    language: 'typescript',
    description: 'Transpiles TypeScript types and traces every step inside the live VM.',
    code: `function addBonus(base: number, bonus: number): number {
  let total: number = base + bonus;
  return total;
}

let level: number = 1;
let xp: number = addBonus(50, 25);
console.log("Level", level, "XP:", xp);`,
  },
  {
    id: 'c-pointers',
    title: 'C Pointers & Memory',
    level: 'beginner',
    category: 'pointers',
    language: 'c',
    description: 'Watch a C pointer store an address (&hp) and update the value through *ptr.',
    code: `#include <stdio.h>

int main() {
    int hp = 100;
    int *ptr = &hp;
    *ptr = 75;
    int shield = 25;
    int total = hp + shield;
    printf("Total defense: %d\\n", total);
    return 0;
}`,
  },
  {
    id: 'cpp-loop-array',
    title: 'C++ Scores & Loop',
    level: 'beginner',
    category: 'loops',
    language: 'cpp',
    description: 'Trace C++ variables, arrays, conditions, and cout step by step.',
    code: `#include <iostream>
using namespace std;

int main() {
    int scores[] = {10, 25, 15, 40};
    int best = 0;
    for (int i = 0; i < 4; i++) {
        if (scores[i] > best) {
            best = scores[i];
        }
    }
    cout << "Best score: " << best << endl;
    return 0;
}`,
  },
  {
    id: 'java-countdown',
    title: 'Java Methods & Loops',
    level: 'beginner',
    category: 'functions',
    language: 'java',
    description: 'Real JDK compilation and step-by-step execution trace.',
    code: `public class Main {
    static int powerUp(int base, int boost) {
        int result = base + boost;
        return result;
    }

    public static void main(String[] args) {
        int coins = 12;
        int total = powerUp(coins, 8);
        for (int step = 1; step <= 3; step++) {
            total = total + step;
        }
        System.out.println("Total coins: " + total);
    }
}`,
  },
  {
    id: 'csharp-demo',
    title: 'C# Array & Loop',
    level: 'beginner',
    category: 'loops',
    language: 'csharp',
    description: 'Step through C# variables, arrays, and Console.WriteLine.',
    code: `using System;

class Program {
    static void Main() {
        int[] gems = {3, 6, 9};
        int sum = 0;
        for (int i = 0; i < 3; i++) {
            sum = sum + gems[i];
        }
        Console.WriteLine("Gems collected: " + sum);
    }
}`,
  },
  {
    id: 'go-demo',
    title: 'Go Slices & Functions',
    level: 'beginner',
    category: 'functions',
    language: 'go',
    description: 'Trace Go := bindings, loops, and fmt.Println.',
    code: `package main
import "fmt"

func doubleScore(n int) int {
    return n * 2
}

func main() {
    points := 15
    boosted := doubleScore(points)
    fmt.Println("Boosted:", boosted)
}`,
  },
  {
    id: 'rust-demo',
    title: 'Rust Mutability & Loops',
    level: 'beginner',
    category: 'loops',
    language: 'rust',
    description: 'Trace Rust let mut variables, ranges, and println!.',
    code: `fn main() {
    let mut energy = 10;
    for round in 1..4 {
        energy = energy + round * 5;
    }
    println!("Energy: {}", energy);
}`,
  },
  {
    id: 'php-demo',
    title: 'PHP Variables & Loops',
    level: 'beginner',
    category: 'variables',
    language: 'php',
    description: 'Watch PHP $variables and arrays animate step by step.',
    code: `<?php
$player = "Aarav";
$coins = 50;
$bonus = 20;
$total = $coins + $bonus;
echo $player . " has " . $total . " coins";
?>`,
  },
  {
    id: 'dart-demo',
    title: 'Dart Functions & Lists',
    level: 'beginner',
    category: 'functions',
    language: 'dart',
    description: 'Trace Dart variables, lists, and print statements.',
    code: `int addXp(int current, int reward) {
  return current + reward;
}

void main() {
  var xp = 40;
  xp = addXp(xp, 35);
  print("Updated XP: $xp");
}`,
  },
  {
    id: 'sql-demo',
    title: 'SQL Tables & Queries',
    level: 'beginner',
    category: 'sql',
    language: 'sql',
    description: 'Watch tables get created, rows inserted, and SELECT filters highlight matching rows.',
    code: `CREATE TABLE players (id INT, name TEXT, score INT);
INSERT INTO players VALUES (1, 'Aarav', 92);
INSERT INTO players VALUES (2, 'Luna', 78);
INSERT INTO players VALUES (3, 'Kai', 95);
SELECT name, score FROM players WHERE score >= 90 ORDER BY score DESC;`,
  },
  {
    id: 'html-demo',
    title: 'HTML DOM Structure',
    level: 'beginner',
    category: 'web',
    language: 'html',
    description: 'Watch HTML elements build a DOM tree and render live.',
    code: `<section class="card">
  <h1>Welcome, Coder!</h1>
  <p>Each HTML tag builds a box in the page tree.</p>
  <button>Start Quest</button>
</section>`,
  },
  {
    id: 'css-demo',
    title: 'CSS Box Model & Styling',
    level: 'beginner',
    category: 'web',
    language: 'css',
    description: 'See how CSS selectors apply colors, padding, borders, and spacing.',
    code: `.card {
  background: #eff6ff;
  color: #1e3a8a;
  padding: 20px;
  border: 2px solid #3b82f6;
  border-radius: 16px;
}

.badge {
  background: #10b981;
  color: #ffffff;
  padding: 6px 12px;
}`,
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
