from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.services.rag_store import rag_store

router = APIRouter(tags=["Search"])


class SearchRequest(BaseModel):
    query: str
    top_k: int = Field(default=5, ge=1, le=10)


@router.post("/search", summary="Search indexed chunks using TF-IDF cosine similarity")
async def semantic_search(payload: SearchRequest):
    results = rag_store.search_chunks(payload.query, top_k=payload.top_k)
    return {
        "query": payload.query,
        "engine": "sqlite-tfidf-cosine",
        "results": [
            {k: v for k, v in item.items() if k != "text"}
            for item in results
        ],
    }
