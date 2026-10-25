# app/api/documents.py

from fastapi import APIRouter

router = APIRouter()

@router.get("/documents", summary="List documents (placeholder)")
async def list_documents():
    return {"documents": []}
