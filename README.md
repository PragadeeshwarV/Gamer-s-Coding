# Gamer's Coding — Interactive Visual Coding Studio

**Learn programming visually with Mayura the Peacock, your step-by-step AI teaching companion.**

Gamer's Coding is an interactive visual programming platform designed to take complete beginners from zero knowledge to advanced Data Structures & Algorithms, LeetCode problem solving, and multi-language code exploration.

## Key Features

- **Official Mascot — Mayura the Peacock**: Expressive animated SVG peacock (`MayuraMascot.tsx`) with 10 emotional/teaching states (`welcome`, `teaching`, `thinking`, `explaining`, `correct_celebration`, `incorrect_encouragement`, `surprise`, `confused`, `lesson_complete`, `speaking`).
- **AI-Guided Onboarding**: Welcomes beginners, asks what they want to learn, recommends a starting topic, demonstrates `a = 10; b = 20; c = a + b; print(c)` visually, checks understanding, and guides onward.
- **Complete 33-Topic DSA Academy**: Fundamentals (7), Data Structures (12, including Binary Trees, BST, AVL Trees, Heaps, Graphs, Tries), and Algorithms (14, including Tree Traversal, BFS, DFS, Greedy, Dynamic Programming, Backtracking).
- **LeetCode Question Studio**: Sentence-by-sentence breakdown, input/output/constraints, terminology cards, animated walkthroughs, hints, pseudocode, Monaco editor, live trace visualizer, and automated test runner.
- **Code Explanation Studio (14 Languages)**: Live execution & visual tracing for Python, JavaScript, TypeScript, Java (`javac` + JVM), SQL (SQLite `:memory:`), HTML & CSS (DOM + Box Model + live preview), and structured educational step interpreters for C, C++, C#, Go, Rust, PHP, and Dart.
- **ChatGPT-Style New Chat & Persistent Chat History**: Multi-conversation sidebar with New Chat, auto-titles, rename, delete confirmation, session ownership isolation (`X-Session-Id`), and SQLite/PostgreSQL persistence.
- **Persistent Notes & Progress**: Create, edit, search, filter by topic, attach to lessons/code lines, export Markdown, and track XP, completed lessons, mistakes, and resume position.
- **Uploads (Files, Folders, ZIP, PDF, DOCX & Image OCR)**: Drag-and-drop and file/folder/ZIP pickers with progress bars and previews.
- **Natural Voice Narration**: Play, Pause, Resume, Stop, Repeat, speed control (`0.8x–1.4x`), and step-synchronized auto-narration.

## Installation & Quick Start

### Prerequisites
- Python 3.11+
- Node.js 20+
- Optional: JDK 17+ (`javac`/`java`) for native Java compilation
- Google Gemini API Key (`GEMINI_API_KEY`) for Mayura AI live tutoring (`google-genai` SDK)

### 0. Configure Gemini Environment (`.env`)
Copy `.env.example` to `.env` in the project root and set your key (never commit `.env`):
```ini
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
TUTOR_PROVIDER=gemini
```

### 1. Backend (FastAPI + SQLAlchemy)
```powershell
cd backend
pip install -r requirements.txt
$env:PYTHONPATH = (Get-Location).Path
python -m uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React + Vite + TypeScript)
```powershell
cd frontend
npm install
npm run dev
```
Open **http://localhost:5173** in your browser.

### 3. One-Command Startup (Windows PowerShell)
```powershell
.\scripts\start_dev.ps1
```

### 4. Production Build & Deployment
```powershell
# Frontend production bundle (outputs to frontend/dist/)
cd frontend
npm run build

# Full Docker Compose stack (PostgreSQL + Backend + Frontend)
docker compose up --build
```

### 5. Installable Platforms (PWA, Windows Desktop, Android APK)

- **Web / PWA**: Build `frontend/dist` (`cd frontend && npm run build`) and serve from FastAPI or Vite preview/dev. Supported Chromium browsers show the native **Install App (PWA)** button in **Get App**; iOS Safari supports **Share -> Add to Home Screen**.
- **Windows Software (`Gamers-Coding-Setup.exe`)**: Packaged via Electron (`desktop/main.cjs`) + PyInstaller standalone backend (`desktop/backend-bin/gamers-coding-backend.exe`), launching on an ephemeral loopback port without needing a development server.
- **Android APK / AAB (`com.gamerscoding.app`)**: Built via Capacitor 6 + Android Gradle in `android-app/` wrapping the responsive web app. Open **Get App -> Configure Backend Server URL** inside the APK to point at your hosted HTTPS API or LAN backend IP (instead of localhost).

## Running Tests
```powershell
# Backend, Chat History, Notes, Challenges, Glossary, Uploads, OCR & 14-Language Tests
python -m pytest tests/test_backend_and_engine.py -v

# Frontend Unit Tests & Production Build
cd frontend
npm run test
npm run build

# End-to-End & Responsive Viewport Verification (Playwright Chromium)
python scripts/verify_responsive_e2e.py
```

## Known Limitations & Transparency
- **Session-Based Ownership**: Without multi-user accounts/passwords, chat history and challenge completion state are scoped per browser session via `X-Session-Id` stored in `localStorage`.
- **Educational Interpreters for C / C++ / C# / Go / Rust / PHP / Dart**: When native toolchains (`gcc`, `g++`, `go`, `rustc`, `php`, `dart`) are absent on the host, these languages run in our structured educational step interpreter (`polyglot_tracer.py`) and are explicitly badged as such in the UI.
- **Image OCR**: Uses native Windows `Windows.Media.Ocr` on Windows (or `tesseract` if installed on Linux/macOS); unclear/blank screenshots pause automatic analysis and ask for a clearer cropped image.
- **Android Device Testing**: APK and AAB compiled and signed cleanly for debug distribution (`aapt2` and `apksigner` verified); no physical Android handset or emulator was attached on the build host during this session.
- **Windows NSIS Installer UI**: The standalone bundled backend executable and NSIS `.exe` installer were built and verified (`gamers-coding-backend.exe` API/trace/SPA tested end-to-end); interactive GUI installation wizard click-through was not run unattended.
