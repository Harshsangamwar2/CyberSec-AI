"""Text extraction helpers for uploaded cybersecurity documents."""

from __future__ import annotations

import base64
import html
import json
import re
from pathlib import Path

TEXT_EXTENSIONS = {
    ".txt",
    ".md",
    ".markdown",
    ".json",
    ".csv",
    ".log",
    ".yaml",
    ".yml",
    ".xml",
    ".html",
    ".htm",
}


def strip_html(raw: str) -> str:
    cleaned = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw, flags=re.IGNORECASE | re.DOTALL)
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)
    cleaned = html.unescape(cleaned)
    return re.sub(r"[ \t]+", " ", cleaned).strip()


def _extract_pdf_best_effort(data: bytes) -> str:
    """Best-effort text extraction for simple uncompressed PDFs without external deps."""
    # Optional pypdf if installed in the environment
    try:
        import io
        from pypdf import PdfReader  # type: ignore

        reader = PdfReader(io.BytesIO(data))
        pages = [page.extract_text() or "" for page in reader.pages]
        joined = "\n\n".join(p.strip() for p in pages if p.strip())
        if joined:
            return joined
    except ImportError:
        pass
    except Exception:
        pass

    # Lightweight literal-string scan for uncompressed text PDFs
    matches = re.findall(rb"\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj", data)
    if matches:
        parts = []
        for m in matches:
            try:
                parts.append(m.decode("latin-1", errors="ignore"))
            except Exception:
                continue
        text = " ".join(parts).strip()
        if len(text) >= 40:
            return re.sub(r"\s+", " ", text)

    raise ValueError(
        "This PDF uses compressed or scanned streams and cannot be extracted without 'pypdf' installed. "
        "Please convert it to .txt/.md or install pypdf in the backend venv."
    )


def extract_text_from_upload(filename: str, content_base64: str) -> str:
    ext = Path(filename).suffix.lower()
    raw_bytes = base64.b64decode(content_base64)

    if len(raw_bytes) > 8 * 1024 * 1024:
        raise ValueError("File exceeds the 8 MB limit.")

    if ext == ".pdf":
        return _extract_pdf_best_effort(raw_bytes)

    if ext not in TEXT_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type '{ext or 'unknown'}'. "
            "Supported: .txt, .md, .json, .csv, .log, .yaml, .xml, .html, .pdf (text-based)."
        )

    decoded = raw_bytes.decode("utf-8", errors="replace").strip()
    if ext in {".html", ".htm"}:
        return strip_html(decoded)
    if ext == ".json":
        try:
            obj = json.loads(decoded)
            return json.dumps(obj, indent=2, ensure_ascii=False)
        except json.JSONDecodeError:
            return decoded
    return decoded
