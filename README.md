# CyberSec-RAG

A ChatGPT-style Retrieval-Augmented Generation (RAG) platform focused strictly on **cybersecurity, computer science, digital forensics, data science, AI/ML, and threat intelligence**.

## Features

- **ChatGPT-Style Dark UI:** Minimal charcoal/gray interface (`#171717` / `#212121` / `#2f2f2f`), responsive mobile drawer, chat history, uploaded documents panel, settings modal, and fixed bottom composer with file attachment.
- **Streaming AI Responses:** Server-Sent Events (`/api/chat/stream`) with typing indicator, stop control, and XSS-safe Markdown rendering (headings, bullet lists, tables, fenced code blocks with copy button).
- **Local LLM Integration (Ollama):** Auto-discovers installed Ollama models (e.g., `qwen2.5:3b`) with configurable temperature and grounded extractive fallback if Ollama is offline.
- **RAG Pipeline & Citations:** Supports uploading `.txt`, `.md`, `.json`, `.csv`, `.log`, `.yaml`, `.xml`, `.html`, and text-based `.pdf` files (`pypdf` included in `requirements.txt`). Content is chunked with overlap, indexed in SQLite using TF-IDF + bigram cosine similarity with CVE-ID boosting, and cited inline (`[1]`, `[2]`) with expandable source cards.
- **Live CVE Search:** Queries the public NVD 2.0 API via `/api/cve` and enriches chat prompts containing `CVE-YYYY-NNNN` identifiers.
- **Defense-in-Depth Safeguards:**
  - **Direct & indirect prompt-injection protection:** Heuristic detection/blocking of instruction overrides and system-prompt extraction, plus `<untrusted_context>` XML delimiter sandboxing for retrieved document chunks.
  - **Server-side domain restriction:** Validates both user queries (before calling the LLM) and uploaded documents so unrelated topics (politics, sports, entertainment, cooking, lifestyle, unrelated personal medical/finance) are politely declined.

## Architecture

```text
frontend/   React 18 + TypeScript + Vite + Tailwind CSS (deployable to Vercel)
backend/    FastAPI + SQLite RAG Store + Ollama Client + Domain/Injection Guards
```

### Current Retrieval & Database Status
- **Active runtime store:** SQLite (`backend/data/cybersec_rag.db`) with TF-IDF + bigram cosine similarity.
- **Supabase / PostgreSQL (`pgvector`):** Schema (`backend/app/models/document.py`) and async SQLAlchemy setup (`backend/app/db/database.py`) are ready for PostgreSQL + `pgvector` deployment (e.g., Supabase).

## Quick Start (Local Development)

### 1. Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env as needed (never commit .env)
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Start Ollama and ensure a model is installed:
```powershell
ollama pull qwen2.5:3b
ollama serve
```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173`.

## Personal Vercel + Local AI Setup (Recommended for single-user use)

This mode keeps the **frontend on Vercel** but sends all API requests from your browser to a backend running on your own Windows PC. FastAPI uses your local Ollama model and stores documents, indexes, and conversations in the local SQLite database. Render is not used.

### Start the local backend on Windows

1. Pull the latest `main` branch of this repository.
2. Make sure Ollama is installed and your model is available (for example, `ollama list`).
3. Open PowerShell in the repository folder.
4. Run:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\start-local.ps1
```

The script creates `backend\.venv`, installs the backend requirements, checks/starts Ollama, and starts FastAPI bound to `127.0.0.1:8000`. It does not expose the backend to your LAN or the public internet. Keep the PowerShell window open while using the site.

5. Open `https://cybersec-rag-harshsangamwar.vercel.app` on the **same PC**. If Chrome/Edge asks to allow Local Network Access for the site, allow it.
6. Confirm the health page shows Ollama online: `http://127.0.0.1:8000/api/health`.

The Vercel production frontend is configured in code to use `http://127.0.0.1:8000/api` for this exact Vercel hostname. This is intentionally a personal setup: the website will not work for other visitors unless they separately run their own compatible local backend and model.

**Privacy and availability:** chat prompts, uploaded files, the SQLite index, and model inference stay on this PC, except features that explicitly fetch public CVE data from NVD. Your PC must remain on, online, and running Ollama + FastAPI. Do not use this mode from a public/shared computer.

## Docker Compose (Full Stack)

```bash
docker compose up --build
```

Then pull the model into the Ollama container:
```bash
docker compose exec ollama ollama pull qwen2.5:3b
```

Services:
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000/api/health`
- API Docs: `http://localhost:8000/docs`
- PostgreSQL (`pgvector`): port `5432`
- Ollama: port `11434`

## Deployment Guide

Vercel hosts the **frontend** only. Host the **backend**, **database**, and **Ollama** separately:

1. **Frontend (Vercel):**
   - Root Directory: `frontend`
   - Framework Preset: `Vite`
   - Build Command: `npm run build` · Output Directory: `dist`
   - Env Var: `VITE_API_BASE_URL=https://<your-backend-url>/api`
   - Optional Auth Env Vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`

2. **Database (Supabase / Neon PostgreSQL with `pgvector`):**
   - Enable the `vector` extension in SQL Editor: `CREATE EXTENSION IF NOT EXISTS vector;`
   - Copy the async PostgreSQL connection string into `DATABASE_URL`.

3. **Backend (Render via `render.yaml`, or Docker VPS):**
   - Set `ALLOWED_ORIGINS` to your exact Vercel URL (e.g., `https://cybersec-rag.vercel.app`).
   - Set `OLLAMA_BASE_URL` to your running Ollama server URL (needs >= 4 GB RAM for `qwen2.5:3b`).

4. **LLM Server (Ollama `qwen2.5:3b`):**
   - Recommended: Oracle Cloud Always Free ARM VM / VPS running Docker Compose, or a secure tunnel (e.g., Cloudflare Tunnel) to a local machine running Ollama.

## Security Notes
- Never commit `.env` files, API keys, JWT secrets, or local database files (`*.db`).
- Always restrict `ALLOWED_ORIGINS` in production instead of using `*`.
- Review retrieved source citations for critical security decisions.
