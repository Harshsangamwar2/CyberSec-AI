from __future__ import annotations

import json
import time
from typing import Iterator, Optional
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.services.domain_guard import DECLINE_MESSAGE, validate_query_domain
from app.services.llm import (
    SYSTEM_PROMPT,
    build_extractive_fallback,
    fetch_cve_context,
    resolve_model,
    stream_ollama_chat,
)
from app.services.rag_store import rag_store
from app.services.security import inspect_user_prompt, wrap_untrusted_context

router = APIRouter(tags=["Chat"])

GREETING_REPLY = (
    "Hello! I'm **CyberSec-RAG**, your specialized assistant for **cybersecurity**, "
    "**computer science**, **digital forensics**, **data science**, **AI/ML**, and **threat intelligence**.\n\n"
    "You can ask technical questions, look up CVEs (e.g., `CVE-2021-44228`), or attach security reports using the paperclip button below."
)


class ChatRequest(BaseModel):
    message: str
    conversation_id: Optional[str] = None
    model: Optional[str] = None
    top_k: int = Field(default=4, ge=1, le=10)
    temperature: float = Field(default=0.2, ge=0.0, le=1.0)
    strict_security: bool = True
    use_rag: bool = True


def _format_citations(chunks: list[dict]) -> list[dict]:
    return [
        {
            "index": idx,
            "chunk_id": c["chunk_id"],
            "document_id": c["document_id"],
            "title": c["title"],
            "filename": c.get("filename"),
            "source_url": c.get("source_url"),
            "doc_type": c.get("doc_type"),
            "chunk_index": c.get("chunk_index", 0),
            "total_chunks": c.get("total_chunks", 1),
            "score": c.get("score", 0.0),
            "snippet": c.get("snippet", ""),
        }
        for idx, c in enumerate(chunks, start=1)
    ]


def _prepare_chat_context(payload: ChatRequest) -> dict:
    prompt = payload.message.strip()
    if payload.conversation_id:
        conv = rag_store.get_conversation(payload.conversation_id)
        if conv is None:
            conv = rag_store.create_conversation(title=prompt[:56] or "New Chat")
    else:
        conv = rag_store.create_conversation(title=prompt[:56] or "New Chat")

    conv_id = conv["id"]
    history = conv.get("messages", [])[-6:]
    user_msg = rag_store.add_message(conversation_id=conv_id, role="user", content=prompt)

    # 1. Server-side prompt-injection check (always runs first)
    security = inspect_user_prompt(prompt, strict_mode=payload.strict_security)
    if security.blocked:
        return {
            "conversation_id": conv_id,
            "user_message": user_msg,
            "security": security.to_dict(),
            "domain": {"allowed": False, "reason": "blocked_by_injection_guard"},
            "chunks": [],
            "citations": [],
            "blocked": True,
            "direct_reply": security.message,
            "direct_provider": "prompt-injection-guard",
            "messages": [],
        }

    # 2. Retrieve relevant chunks (needed to handle ambiguous doc-grounded queries intelligently)
    chunks: list[dict] = []
    if payload.use_rag:
        chunks = fetch_cve_context(prompt) + rag_store.search_chunks(prompt, top_k=payload.top_k)
        chunks = chunks[: payload.top_k]

    has_strong_doc_hit = any(c.get("score", 0) >= 0.22 for c in chunks)
    has_in_domain_history = any(
        m.get("role") == "assistant"
        and m.get("provider") not in ("domain-restriction-guard", "prompt-injection-guard")
        for m in history
    )

    # 3. Server-side strict domain validation (before calling the LLM)
    domain_res = validate_query_domain(
        prompt,
        has_in_domain_history=has_in_domain_history,
        has_relevant_doc_hits=has_strong_doc_hit,
    )

    if domain_res.is_greeting:
        return {
            "conversation_id": conv_id,
            "user_message": user_msg,
            "security": security.to_dict(),
            "domain": domain_res.to_dict(),
            "chunks": [],
            "citations": [],
            "blocked": True,
            "direct_reply": GREETING_REPLY,
            "direct_provider": "system-greeting",
            "messages": [],
        }

    if not domain_res.allowed:
        return {
            "conversation_id": conv_id,
            "user_message": user_msg,
            "security": {
                **security.to_dict(),
                "domain_blocked": True,
                "off_topic_category": domain_res.off_topic_category,
            },
            "domain": domain_res.to_dict(),
            "chunks": [],
            "citations": [],
            "blocked": True,
            "direct_reply": domain_res.reason or DECLINE_MESSAGE,
            "direct_provider": "domain-restriction-guard",
            "messages": [],
        }

    wrapped_context, context_flags = wrap_untrusted_context(chunks)
    if context_flags:
        security.context_flags = context_flags
        if security.risk_level == "none":
            security.risk_level = "low"
        if not security.message:
            security.message = "Retrieved context contained suspicious instruction-like patterns and was sandboxed."

    llm_messages: list[dict[str, str]] = [{"role": "system", "content": SYSTEM_PROMPT}]
    for h in history:
        if h.get("role") in ("user", "assistant") and h.get("content"):
            llm_messages.append({"role": h["role"], "content": h["content"][:1500]})

    if wrapped_context:
        user_content = (
            f"{wrapped_context}\n\n"
            f"User Question: {prompt}\n\n"
            "Answer clearly using Markdown. Cite relevant sources inline with [1], [2], etc."
        )
    else:
        user_content = prompt

    llm_messages.append({"role": "user", "content": user_content})

    return {
        "conversation_id": conv_id,
        "user_message": user_msg,
        "security": security.to_dict(),
        "domain": domain_res.to_dict(),
        "chunks": chunks,
        "citations": _format_citations(chunks),
        "blocked": False,
        "direct_reply": None,
        "direct_provider": None,
        "messages": llm_messages,
    }


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post("/chat", summary="Non-streaming RAG chat with domain & injection guards")
async def chat_endpoint(payload: ChatRequest):
    if not payload.message.strip():
        return {"response": "Please enter a question.", "provider": "validation", "citations": [], "security": {}}

    t0 = time.time()
    ctx = _prepare_chat_context(payload)
    if ctx["blocked"]:
        text = ctx["direct_reply"]
        prov = ctx["direct_provider"]
        saved = rag_store.add_message(
            conversation_id=ctx["conversation_id"],
            role="assistant",
            content=text,
            citations=[],
            security=ctx["security"],
            provider=prov,
        )
        return {
            "conversation_id": ctx["conversation_id"],
            "message_id": saved["id"],
            "response": text,
            "citations": [],
            "security": ctx["security"],
            "domain": ctx["domain"],
            "provider": prov,
            "elapsed_ms": int((time.time() - t0) * 1000),
        }

    online, model, _ = resolve_model(payload.model)
    answer_parts: list[str] = []
    provider = f"ollama ({model})" if (online and model) else "extractive-rag"

    if online and model:
        try:
            for tok in stream_ollama_chat(model=model, messages=ctx["messages"], temperature=payload.temperature):
                answer_parts.append(tok)
        except Exception as exc:
            provider = "extractive-rag (ollama error)"
            answer_parts = [build_extractive_fallback(payload.message, ctx["chunks"], f"Ollama error: {exc}.")]
    else:
        answer_parts = [
            build_extractive_fallback(
                payload.message,
                ctx["chunks"],
                "Ollama is offline or no completion model is installed.",
            )
        ]

    full_text = "".join(answer_parts).strip()
    saved = rag_store.add_message(
        conversation_id=ctx["conversation_id"],
        role="assistant",
        content=full_text,
        citations=ctx["citations"],
        security=ctx["security"],
        provider=provider,
    )
    return {
        "conversation_id": ctx["conversation_id"],
        "message_id": saved["id"],
        "response": full_text,
        "citations": ctx["citations"],
        "security": ctx["security"],
        "domain": ctx["domain"],
        "provider": provider,
        "elapsed_ms": int((time.time() - t0) * 1000),
    }


@router.post("/chat/stream", summary="Streaming SSE RAG chat with domain & injection guards")
async def chat_stream_endpoint(payload: ChatRequest):
    if not payload.message.strip():
        def _empty() -> Iterator[str]:
            yield _sse("error", {"error": "Please enter a question."})
        return StreamingResponse(_empty(), media_type="text/event-stream")

    ctx = _prepare_chat_context(payload)
    online, model, _ = resolve_model(payload.model)

    def _event_stream() -> Iterator[str]:
        t0 = time.time()
        provider = (
            ctx["direct_provider"]
            if ctx["blocked"]
            else (f"ollama ({model})" if (online and model) else "extractive-rag")
        )
        yield _sse(
            "meta",
            {
                "conversation_id": ctx["conversation_id"],
                "user_message_id": ctx["user_message"]["id"],
                "citations": ctx["citations"],
                "security": ctx["security"],
                "domain": ctx["domain"],
                "provider": provider,
                "model": model,
                "retrieval_method": "sqlite-tfidf-cosine" if payload.use_rag else "disabled",
            },
        )

        if ctx["blocked"]:
            text = ctx["direct_reply"]
            yield _sse("token", {"token": text})
            saved = rag_store.add_message(
                conversation_id=ctx["conversation_id"],
                role="assistant",
                content=text,
                citations=[],
                security=ctx["security"],
                provider=provider,
            )
            yield _sse(
                "done",
                {
                    "message_id": saved["id"],
                    "content": text,
                    "provider": provider,
                    "elapsed_ms": int((time.time() - t0) * 1000),
                },
            )
            return

        collected: list[str] = []
        if online and model:
            try:
                for tok in stream_ollama_chat(
                    model=model,
                    messages=ctx["messages"],
                    temperature=payload.temperature,
                ):
                    collected.append(tok)
                    yield _sse("token", {"token": tok})
            except Exception as exc:
                fallback = build_extractive_fallback(
                    payload.message,
                    ctx["chunks"],
                    f"Ollama stream failed ({exc}).",
                )
                provider = "extractive-rag (ollama error)"
                if not collected:
                    collected.append(fallback)
                    yield _sse("token", {"token": fallback})
                else:
                    suffix = f"\n\n*(Stream interrupted: {exc})*"
                    collected.append(suffix)
                    yield _sse("token", {"token": suffix})
        else:
            fallback = build_extractive_fallback(
                payload.message,
                ctx["chunks"],
                "Ollama is offline or no completion model is installed.",
            )
            collected.append(fallback)
            yield _sse("token", {"token": fallback})

        full_text = "".join(collected).strip()
        saved = rag_store.add_message(
            conversation_id=ctx["conversation_id"],
            role="assistant",
            content=full_text,
            citations=ctx["citations"],
            security=ctx["security"],
            provider=provider,
        )
        yield _sse(
            "done",
            {
                "message_id": saved["id"],
                "content": full_text,
                "provider": provider,
                "elapsed_ms": int((time.time() - t0) * 1000),
            },
        )

    return StreamingResponse(
        _event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
