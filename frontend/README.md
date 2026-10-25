# CyberSageAi Front‑End

A Vite + React + TypeScript single‑page app that talks to the FastAPI backend.

## Quick start
```bash
cd cybersec_rag_frontend
npm install
npm run dev   # http://localhost:5173
```

## Build for production
```bash
npm run build   # outputs to dist/
# serve with any static server (nginx, Vercel, Netlify, etc.)
```

## Environment variables
Create a `.env` file (Vite prefixes with `VITE_`):
```
VITE_API_BASE_URL=http://localhost:8000/api   # backend URL
VITE_SUPABASE_URL=https://<your‑project>.supabase.co
VITE_SUPABASE_ANON_KEY=your‑anon‑public‑key
```

## Architecture
- **Supabase Auth** – email/password login, JWT stored in local storage.
- **Protected routes** – chat, document upload, CVE search, source list.
- **Components** – `Login`, `Chat`, `UploadDoc`, `CveSearch`, `Sources`.
- **Styling** – Tailwind CSS, dark‑first theme.

---
