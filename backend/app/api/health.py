# app/api/health.py

from fastapi import APIRouter

router = APIRouter()

@router.get("/health", summary="Health check", tags=["Health"] )
async def health_check():
    """Simple health endpoint used by orchestrators and load‑balancers."""
    return {"status": "ok"}
