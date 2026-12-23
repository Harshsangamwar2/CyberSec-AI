import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.api import health, chat, documents, conversations, search, cve, sources

logger = logging.getLogger("uvicorn.error")

app = FastAPI(
    title="CyberSec-RAG",
    version="0.2.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS — driven by ALLOWED_ORIGINS env var (set to your Vercel domain in production)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

# Include routers
app.include_router(health.router, prefix=settings.API_PREFIX)
app.include_router(chat.router, prefix=settings.API_PREFIX)
app.include_router(documents.router, prefix=settings.API_PREFIX)
app.include_router(conversations.router, prefix=settings.API_PREFIX)
app.include_router(search.router, prefix=settings.API_PREFIX)
app.include_router(cve.router, prefix=settings.API_PREFIX)
app.include_router(sources.router, prefix=settings.API_PREFIX)


@app.on_event("startup")
async def startup_event():
    logger.info("CyberSec-RAG backend starting up")


@app.on_event("shutdown")
async def shutdown_event():
    logger.info("CyberSec-RAG backend shutting down")
