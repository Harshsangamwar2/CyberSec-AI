import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.api import health, chat, documents

logger = logging.getLogger("uvicorn.error")

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    openapi_prefix=settings.API_PREFIX,
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS – allow frontend origin (adjust as needed)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # for MVP; restrict in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(health.router, prefix=settings.API_PREFIX)
app.include_router(chat.router, prefix=settings.API_PREFIX)
app.include_router(documents.router, prefix=settings.API_PREFIX)
app.include_router(cve.router, prefix=settings.API_PREFIX)
app.include_router(sources.router, prefix=settings.API_PREFIX)

@app.on_event("startup")
async def startup_event():
    logger.info("CyberSec‑RAG backend starting up")

@app.on_event("shutdown")
async def shutdown_event():
    logger.info("CyberSec‑RAG backend shutting down")
