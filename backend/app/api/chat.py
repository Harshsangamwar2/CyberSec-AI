# app/api/chat.py

from fastapi import APIRouter

router = APIRouter()

@router.post("/chat", summary="Chat endpoint (placeholder)")
async def chat_endpoint(message: dict):
    """Placeholder chat endpoint.
    Expects a JSON body with a 'message' field.
    Returns a dummy response.
    """
    return {"response": "This is a placeholder chat response. Provide integration with Ollama later."}
