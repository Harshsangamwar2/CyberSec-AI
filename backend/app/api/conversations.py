from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.services.rag_store import rag_store

router = APIRouter(tags=["Conversations"])


class ConversationCreate(BaseModel):
    title: str = "New Chat"


@router.get("/conversations", summary="List chat history")
async def list_conversations():
    return {"conversations": rag_store.list_conversations()}


@router.post("/conversations", summary="Create a new chat session")
async def create_conversation(payload: ConversationCreate):
    return {"conversation": rag_store.create_conversation(title=payload.title)}


@router.get("/conversations/{conv_id}", summary="Get conversation messages")
async def get_conversation(conv_id: str):
    conv = rag_store.get_conversation(conv_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"conversation": conv}


@router.delete("/conversations/{conv_id}", summary="Delete a chat session")
async def delete_conversation(conv_id: str):
    deleted = rag_store.delete_conversation(conv_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"deleted": True, "id": conv_id}
