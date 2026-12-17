# CodeSight Architecture

## Execution Pipeline

```
Source Code (Python / JS)
  ├── Static AST Pass (detects assignments, math ops, branches, loops, defs)
  ├── Security Validator (blocks dangerous imports, builtins, internal attrs)
  ├── Isolated Subprocess Execution (4s timeout, stripped env, step cap)
  ├── Runtime Tracer (sys.settrace / Node vm) -> Stack, Heap, LinkedLists, Stdout
  └── Structured ExecutionEvent[] -> Animation Engine -> Interactive Stage
```

## Folders

- `shared/`: Shared TypeScript models (`types.ts`), beginner glossary (`glossary.ts`), and sample problems/code (`samples.ts`).
- `execution-engine/`: Sandboxed deterministic Python (`python_tracer.py`) and JavaScript (`js_runner.mjs`) trace engines.
- `backend/`: FastAPI application (`app/main.py`), SQLAlchemy SQLite/PostgreSQL persistence, Question Analyzer, Large Codebase Explorer, and Contextual AI Tutor.
- `animation-engine/`: Reusable theme tokens, Web Audio synthesizer (`soundEngine.ts`), and playback timeline controller (`timelineController.ts`).
- `frontend/`: React + TypeScript + Vite + Tailwind CSS + Monaco Editor + Motion + GSAP + Three.js visual learning web application.
- `mobile/`: Native React Native + Expo TypeScript mobile app with swipe gesture step navigation, `expo-document-picker`, `expo-speech`, and `AsyncStorage` offline history.
- `database/`: SQL schema compatible with SQLite and PostgreSQL.
- `sample-projects/`: Multi-file sample codebase for exploring function call graphs and dependencies.
- `tests/`: Automated acceptance and unit test suite.
