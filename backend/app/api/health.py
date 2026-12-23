from fastapi import APIRouter
from app.services.llm import check_postgres_listening, resolve_model
from app.services.rag_store import rag_store

router = APIRouter(tags=["Health"])


@router.get("/health", summary="System health & live capabilities")
async def health_check():
    ollama_online, active_model, models = resolve_model()
    stats = rag_store.get_stats()
    return {
        "status": "ok",
        "ollama": {
            "online": ollama_online,
            "active_model": active_model,
            "models": models,
        },
        "retrieval": {
            "engine": "sqlite-tfidf-cosine",
            "vector_db_postgres_listening": check_postgres_listening(),
            "documents": stats["documents"],
            "chunks": stats["chunks"],
            "conversations": stats["conversations"],
        },
    }


@router.get("/models", summary="List locally installed Ollama models")
async def list_models():
    online, active_model, models = resolve_model()
    return {"online": online, "active_model": active_model, "models": models}
