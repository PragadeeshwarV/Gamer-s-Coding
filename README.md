# CodeSight — Visual Programming Learning Studio

**Don't just explain code. Show people what is happening.**

CodeSight is an interactive visual programming platform for 6th-grade beginners, CS students, LeetCode learners, and developers exploring unfamiliar codebases.

## Project Structure

- `frontend/` — React + TypeScript + Vite + Tailwind CSS + Monaco Editor + Motion + GSAP + Three.js
- `backend/` — FastAPI REST & WebSocket server with SQLite/PostgreSQL persistence
- `execution-engine/` — Deterministic sandboxed Python (`ast` + `sys.settrace`) and JavaScript (`node:vm`) trace engines
- `animation-engine/` — Reusable animation tokens, Web Audio sound engine, and timeline playback controller
- `mobile/` — Native React Native + Expo application sharing `@shared/` models
- `shared/` — Shared TypeScript types, beginner glossary, and curated samples
- `database/` — SQL schema (`schema.sql`) and local SQLite storage
- `sample-projects/` — Multi-file sample project for Large Codebase Explorer
- `tests/` — Automated backend, execution engine, and acceptance tests

## Quick Start (Local Development)

### 1. Backend (Python 3.11+)
```powershell
cd backend
pip install -r requirements.txt
$env:PYTHONPATH = (Get-Location).Path
python -m uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Node.js 20+)
```powershell
cd frontend
npm install
npm run dev
```
Open **http://localhost:5173** in your browser. (No API key is required for the full offline/demo experience.)

### 3. One-Command Startup (Windows PowerShell)
```powershell
.\scripts\start_dev.ps1
```

### 4. Mobile App (Expo / React Native)
```powershell
cd mobile
npm install
npx expo start
```
Set `EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:8000` to connect a physical phone to your local backend.

### 5. Docker Compose (PostgreSQL + Backend + Frontend)
```bash
docker compose up --build
```

## Running Tests

```powershell
# Backend & Execution Engine Acceptance Tests (Tests A-I, K)
python -m pytest tests/test_backend_and_engine.py -v

# Frontend Unit Tests & TypeScript Production Build
cd frontend
npm run test
npm run build
```

## Optional AI API Configuration

Copy `.env.example` to `.env` and optionally set `OPENAI_API_KEY` or `GEMINI_API_KEY`, or enter a key inside the AI Tutor settings panel in the UI. Without any key, CodeSight uses its built-in deterministic trace-grounded tutor.
