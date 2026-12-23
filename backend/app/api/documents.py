from __future__ import annotations

from typing import Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.services.domain_guard import validate_document_domain
from app.services.file_parser import extract_text_from_upload
from app.services.rag_store import rag_store

router = APIRouter(tags=["Documents"])


class DocumentCreate(BaseModel):
    title: str
    content: str
    source_url: Optional[str] = None
    filename: Optional[str] = None


class DocumentUploadBase64(BaseModel):
    filename: str
    content_base64: str
    title: Optional[str] = None
    source_url: Optional[str] = None


@router.get("/documents", summary="List indexed documents")
async def list_documents():
    docs = rag_store.list_documents()
    return {"documents": docs, "storage": "sqlite", "stats": rag_store.get_stats()}


@router.post("/documents", summary="Ingest text document with domain check, chunking, and indexing")
async def create_document(payload: DocumentCreate):
    if not payload.content.strip():
        raise HTTPException(status_code=400, detail="Document content cannot be empty.")

    domain_res = validate_document_domain(payload.title, payload.content)
    if not domain_res.allowed:
        raise HTTPException(status_code=400, detail=domain_res.reason)

    doc = rag_store.add_document(
        title=payload.title,
        content=payload.content,
        filename=payload.filename,
        source_url=payload.source_url,
        doc_type="uploaded",
    )
    return {"document": doc, "storage": "sqlite", "domains": domain_res.matched_domains}


@router.post("/documents/upload", summary="Upload and index a document file (domain-checked)")
async def upload_document(payload: DocumentUploadBase64):
    try:
        text = extract_text_from_upload(payload.filename, payload.content_base64)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not text.strip():
        raise HTTPException(status_code=400, detail="No readable text found in the uploaded file.")

    doc_title = (payload.title or payload.filename).strip()
    domain_res = validate_document_domain(doc_title, text)
    if not domain_res.allowed:
        raise HTTPException(status_code=400, detail=domain_res.reason)

    doc = rag_store.add_document(
        title=doc_title,
        content=text,
        filename=payload.filename,
        source_url=payload.source_url,
        doc_type="uploaded",
    )
    return {"document": doc, "storage": "sqlite", "domains": domain_res.matched_domains}


@router.get("/documents/{doc_id}", summary="Inspect a document and its indexed chunks")
async def get_document(doc_id: str):
    doc = rag_store.get_document_chunks(doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    return doc


@router.delete("/documents/{doc_id}", summary="Delete a document and its chunks")
async def delete_document(doc_id: str):
    deleted = rag_store.delete_document(doc_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Document not found.")
    return {"deleted": True, "id": doc_id}
