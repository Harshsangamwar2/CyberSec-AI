# CyberSec-AI Backend

A modular FastAPI service implementing the **CyberSec‑RAG** API contract.

## Quick start
```bash
# create a virtual environment (recommended)
python -m venv .venv
source .venv/bin/activate  # on Windows: .venv\Scripts\activate

# install dependencies
pip install -r requirements.txt

# set environment variables (copy .env.example first)
cp .env.example .env
# edit .env with your secrets

# run the development server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

The API will be available at `http://localhost:8000/api`.

## Project layout
```
cybersec_rag_backend/
├─ app/
│  ├─ api/            # FastAPI routers (health, chat, documents, …)
│  ├─ core/           # config, security, dependencies
│  ├─ db/             # SQLAlchemy session handling
│  ├─ models/         # SQLAlchemy models
│  ├─ schemas/        # Pydantic request/response schemas
│  ├─ utils/          # helpers (rate limiting, etc.)
│  └─ main.py         # FastAPI entry point
├─ tests/             # pytest test suite
├─ requirements.txt   # pinned Python deps
├─ .env.example       # template for environment variables
└─ Dockerfile         # container build
```

## Connecting the frontend
The frontend should call the API under the `/api` prefix. Set the base URL in the frontend’s `.env` (e.g. `VITE_API_BASE_URL=http://localhost:8000/api`).

## License
MIT
