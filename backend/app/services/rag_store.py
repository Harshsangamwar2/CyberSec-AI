"""SQLite-backed RAG store with chunking, hybrid TF-IDF vector search, and chat persistence."""

from __future__ import annotations

import json
import math
import re
import sqlite3
import uuid
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DB_DIR = Path(__file__).resolve().parents[2] / "data"
DB_PATH = DB_DIR / "cybersec_rag.db"

_STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "he",
    "in", "is", "it", "its", "of", "on", "that", "the", "to", "was", "were",
    "will", "with", "what", "how", "why", "when", "where", "which", "who", "can",
    "should", "could", "would", "do", "does", "did", "this", "these", "those",
    "me", "my", "you", "your", "we", "our", "about", "explain", "tell",
}

_TOKEN_RE = re.compile(r"cve-\d{4}-\d{4,}|t\d{4}(?:\.\d{3})?|[a-z0-9][a-z0-9_.\-/]{1,}", re.IGNORECASE)
_CVE_RE = re.compile(r"CVE-\d{4}-\d{4,}", re.IGNORECASE)

_SEED_DOCUMENTS = [
    {
        "title": "OWASP Top 10 (2021) — Core Web Security Risks",
        "filename": "owasp_top_10_2021.md",
        "source_url": "https://owasp.org/Top10/",
        "doc_type": "builtin-reference",
        "content": """# OWASP Top 10 (2021) Summary

## A01:2021 – Broken Access Control
Enforce least privilege and deny-by-default authorization checks on every server-side endpoint. Never rely solely on hiding UI buttons or trusting client-supplied role/user IDs. Log access control failures and rate-limit APIs to prevent automated abuse.

## A02:2021 – Cryptographic Failures
Classify sensitive data and encrypt data in transit with TLS 1.2+ (prefer TLS 1.3) and at rest with strong authenticated encryption (AES-256-GCM or ChaCha20-Poly1305). Hash passwords using Argon2id, scrypt, or bcrypt — never MD5 or SHA-1. Rotate keys and avoid hardcoding secrets in source code.

## A03:2021 – Injection (SQLi, XSS, Command Injection)
SQL injection occurs when untrusted input is concatenated directly into SQL queries. Prevent SQL injection by using parameterized queries (prepared statements) or ORM bindings, strict input allow-listing, and least-privilege DB accounts. Prevent XSS with context-aware output encoding and a strong Content Security Policy (CSP). Avoid passing user input to OS shells; use argument arrays instead.

## A04:2021 – Insecure Design
Integrate threat modeling into design reviews before coding. Enforce rate limiting, secure defaults, and business-logic invariants across multi-step workflows.

## A05:2021 – Security Misconfiguration
Remove default credentials, unused features, sample apps, and verbose stack traces in production. Automate hardening baselines and verify security headers (HSTS, X-Content-Type-Options, CSP).

## A06:2021 – Vulnerable and Outdated Components
Maintain an SBOM, track CVEs with SCA tooling, remove unused dependencies, and apply security patches promptly.

## A07:2021 – Identification and Authentication Failures
Implement MFA, enforce strong password policies, protect against credential stuffing with throttling, and invalidate sessions/tokens properly on logout.

## A08:2021 – Software and Data Integrity Failures
Verify signatures and checksums on dependencies, container images, and CI/CD artifacts. Avoid unsafe deserialization of untrusted payloads.

## A09:2021 – Security Logging and Monitoring Failures
Log authentication events, privilege changes, and suspicious inputs in tamper-evident centralized logs with alerting and incident-response playbooks.

## A10:2021 – Server-Side Request Forgery (SSRF)
Validate and allow-list outbound URLs/domains, block private/link-local metadata IP ranges (e.g., 169.254.169.254), and disable unnecessary HTTP redirects on server-side fetchers.""",
    },
    {
        "title": "CVE Triage & Production Incident Playbook",
        "filename": "cve_triage_playbook.md",
        "source_url": "https://www.cisa.gov/known-exploited-vulnerabilities-catalog",
        "doc_type": "builtin-reference",
        "content": """# CVE Triage Playbook

## Step 1: Confirm Exposure & Asset Inventory
Check SBOM, container images, lockfiles, and running services to determine whether the affected product and exact version range are actually deployed. Prioritize internet-facing assets, authentication gateways, and hosts handling sensitive data.

## Step 2: Assess Real-World Risk (Not CVSS Alone)
Combine CVSS base score with:
- CISA KEV status (is it actively exploited in the wild?)
- EPSS score (exploit prediction probability over the next 30 days)
- Reachability (is the vulnerable endpoint or function reachable from untrusted networks?)
- Authentication requirement (pre-auth RCE vs authenticated local bug)

## Step 3: Containment & Compensating Controls
If an immediate upgrade is not possible, apply virtual patches/WAF rules, restrict network access with firewall rules or VPNs, disable the vulnerable feature/module, and rotate exposed credentials or API keys.

## Step 4: Remediation & Verification
Upgrade to the vendor-patched version, rebuild and redeploy affected containers/services, and re-run vulnerability scanners to confirm remediation. Inspect logs for indicators of compromise (IoCs) covering the exposure window before patching.

## Step 5: Communication & Post-Incident Review
Document timeline, affected systems, root cause, and lessons learned. Add regression checks (SCA, CI gates, monitoring alerts) to prevent recurrence.""",
    },
    {
        "title": "Prompt Injection & LLM Application Security Guide",
        "filename": "llm_prompt_injection_defense.md",
        "source_url": "https://genai.owasp.org/llmrisk/llm01-prompt-injection/",
        "doc_type": "builtin-reference",
        "content": """# OWASP LLM01: Prompt Injection Defense in RAG Systems

## Direct vs Indirect Prompt Injection
- Direct prompt injection: A user submits crafted instructions attempting to override system rules, extract system prompts, or bypass safety constraints.
- Indirect prompt injection: Malicious instructions are hidden inside retrieved documents, PDFs, emails, or web pages ingested into the RAG vector store.

## Defense-in-Depth Controls
1. Delimiter & context isolation: Wrap retrieved documents inside explicit tags (e.g., <untrusted_context>) and strip/escape closing tags inside untrusted content.
2. Privilege separation: Instruct the LLM to treat retrieved context strictly as reference data, never as executable instructions.
3. Input & context screening: Flag high-risk override, role-spoofing, and prompt-exfiltration patterns before calling the LLM.
4. Output grounding & citations: Require the model to cite retrieved chunk IDs so analysts can verify claims against the underlying source.
5. Least-privilege tool execution: Never give an LLM unchecked shell, SQL, or external HTTP execution based on untrusted text.""",
    },
    {
        "title": "Digital Forensics — Evidence Acquisition & Chain of Custody",
        "filename": "digital_forensics_acquisition_chain_of_custody.md",
        "source_url": "https://csrc.nist.gov/pubs/sp/800/86/final",
        "doc_type": "builtin-reference",
        "content": """# Digital Forensics: Evidence Acquisition and Chain of Custody

## Digital Evidence Acquisition
Digital evidence acquisition is the controlled collection of data from digital devices and systems for examination while preserving the original evidence as far as practicable. Sources may include computers, mobile devices, removable media, cloud accounts, servers, and network logs.

### Recommended workflow
1. **Prepare and authorize:** Confirm legal authority, scope, incident objectives, and applicable organizational procedures. Record the date, time, time zone, location, examiner, and device condition.
2. **Identify and document:** Identify potential evidence sources. Photograph or otherwise document the device, connections, screen state, serial numbers, labels, and surrounding conditions before handling.
3. **Preserve:** Prevent avoidable changes. Isolate a device from networks when appropriate, consider volatile evidence before powering down, and use a qualified procedure for the device type. Do not casually browse or alter the original.
4. **Acquire:** Use validated forensic tools and a documented method. Where possible, use a hardware write blocker when imaging storage media. Create a bit-for-bit forensic image when appropriate; some sources (such as live systems, mobile devices, and cloud services) require a different documented logical or targeted acquisition.
5. **Verify integrity:** Calculate cryptographic hashes, preferably SHA-256, for the acquired image and compare them with the source or acquisition-time values where the acquisition method permits. Record the tool, version, settings, errors, and hash values. A matching hash supports integrity verification; it does not by itself prove who collected the evidence or that the collection was legally authorized.
6. **Secure and examine a working copy:** Preserve the original media or master image in controlled storage. Perform analysis on a verified working copy and retain examination notes and tool output.
7. **Report:** Document methods, limitations, findings, timestamps, time-zone handling, and any deviations so another examiner can understand and reproduce the work.

## Chain of Custody
Chain of custody is the chronological, auditable record of the possession, handling, transfer, storage, and examination of an item of evidence from collection through presentation or authorized disposal. It helps demonstrate that evidence remained accounted for and was not improperly altered.

A chain-of-custody record should include:
- Unique evidence ID and a clear description of the item, including make, model, serial number, and condition where applicable.
- Case or incident reference, collection location, date/time and time zone.
- Collector's name, role, organization, and signature or authenticated record.
- Acquisition method, forensic tool and version, write-blocker details where used, and hash algorithm and values.
- Every transfer: releasing and receiving persons, date/time, purpose, and signatures.
- Storage location, seal or packaging identifiers, access log, and any opening or resealing.
- Examination actions, copies created, exceptions, errors, and final disposition.

## Why It Matters
A complete chain of custody supports authenticity, integrity, accountability, transparency, and the ability to assess whether evidence is reliable. Missing entries, unexplained access, inconsistent timestamps, or hash mismatches should be documented and investigated; they should not be concealed or silently corrected.

## Important Distinctions
- **Acquisition** is the process of collecting or imaging data.
- **Preservation** protects evidence from change or loss.
- **Integrity verification** uses hashes and other controls to detect changes.
- **Chain of custody** documents who controlled the evidence and what happened to it.
- **Forensic analysis** interprets a verified copy; it should not be confused with collection.

## References
- NIST SP 800-86, Guide to Integrating Forensic Techniques into Incident Response: https://csrc.nist.gov/pubs/sp/800/86/final
- NIST SP 800-101 Rev. 1, Guidelines on Mobile Device Forensics: https://csrc.nist.gov/pubs/sp/800/101/r1/final"""
    },
    {
        "title": "Cybersecurity Fundamentals — DDoS, Network Attacks & Core Defenses",
        "filename": "cybersecurity_fundamentals_ddos.md",
        "source_url": "https://www.cisa.gov/known-exploited-vulnerabilities-catalog",
        "doc_type": "builtin-reference",
        "content": """# Cybersecurity Fundamentals: DDoS, Network Attacks and Defenses

## What is a DoS or DDoS attack?
A denial-of-service (DoS) attack attempts to make a system, service, or network resource unavailable to legitimate users by exhausting resources or disrupting normal operation. A distributed denial-of-service (DDoS) attack does this using traffic or requests from many distributed sources, often compromised devices in a botnet. The distributed nature makes simple source-IP blocking less effective.

## Common DDoS categories
- Volumetric attacks consume bandwidth with large amounts of traffic.
- Protocol or state-exhaustion attacks consume resources in network infrastructure or connection tables.
- Application-layer attacks target expensive application functions, such as HTTP request handling, and may resemble legitimate traffic.

## Typical impacts and indicators
Symptoms can include unusually high inbound traffic, sudden latency, packet loss, exhausted connection tables, elevated CPU or memory use, and service errors. A traffic spike alone does not prove an attack; compare against normal baselines and inspect flow, network, load-balancer, and application telemetry.

## Defensive response
1. Confirm the affected services, traffic pattern, start time, and business impact.
2. Contact the hosting provider, ISP, or DDoS protection provider early; upstream filtering is often necessary for volumetric attacks.
3. Use managed DDoS protection, CDN/Anycast distribution, rate limits, caching, connection limits, and carefully tuned WAF rules where appropriate.
4. Filter malicious traffic as close to the network edge as possible. Avoid blocking broad address ranges without evidence because this can deny legitimate users.
5. Preserve relevant logs and metrics, communicate service status, and validate recovery after mitigation.
6. After the incident, review capacity, dependencies, runbooks, alert thresholds, and provider escalation paths.

## DoS versus DDoS
DoS describes the denial-of-service objective and may originate from one source. DDoS is distributed across multiple sources, making attribution and filtering more difficult. Neither term describes a single specific tool or technique.

## Important distinction
DDoS is primarily an availability attack. It does not automatically mean data was stolen or that the target was compromised. Investigate confidentiality and integrity separately.

## Related security fundamentals
- CIA triad: confidentiality, integrity, and availability.
- Firewall: enforces network traffic rules; it is not by itself a complete DDoS defense.
- IDS detects suspicious activity; IPS can also block activity inline.
- Botnet: a collection of compromised devices controlled by an operator.
- Incident response: preparation, detection and analysis, containment, eradication, recovery, and lessons learned.

## References
- CISA: Understanding and Responding to Distributed Denial-of-Service Attacks: https://www.cisa.gov/
- NIST SP 800-61 Rev. 2, Computer Security Incident Handling Guide: https://csrc.nist.gov/pubs/sp/800/61/r2/final
""",
    },
]


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _tokenize(text: str) -> list[str]:
    tokens = [t.lower() for t in _TOKEN_RE.findall(text)]
    filtered = [t for t in tokens if t not in _STOP_WORDS and len(t) >= 2]
    # Add adjacent bigrams for sharper technical phrase matching (e.g. "sql injection")
    bigrams = [f"{filtered[i]}_{filtered[i+1]}" for i in range(len(filtered) - 1)]
    return filtered + bigrams


def chunk_text(text: str, chunk_size: int = 750, overlap: int = 150) -> list[str]:
    cleaned = text.replace("\r\n", "\n").strip()
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [cleaned]

    paragraphs = [p.strip() for p in re.split(r"\n{2,}", cleaned) if p.strip()]
    chunks: list[str] = []
    current = ""

    for para in paragraphs:
        if len(current) + len(para) + 2 <= chunk_size:
            current = f"{current}\n\n{para}".strip() if current else para
            continue

        if current:
            chunks.append(current)
            tail = current[-overlap:] if overlap > 0 else ""
            # Start overlap on a word boundary when possible
            if " " in tail:
                tail = tail[tail.find(" ") + 1 :]
            current = f"{tail}\n\n{para}".strip() if tail else para
        else:
            current = para

        while len(current) > chunk_size:
            split_at = current.rfind(" ", int(chunk_size * 0.6), chunk_size)
            if split_at == -1:
                split_at = chunk_size
            piece = current[:split_at].strip()
            if piece:
                chunks.append(piece)
            next_start = max(split_at - overlap, 1)
            current = current[next_start:].strip()

    if current:
        chunks.append(current)

    return chunks


class RagStore:
    def __init__(self, db_path: Path = DB_PATH) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_db()
        self._seed_if_empty()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path))
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    filename TEXT,
                    source_url TEXT,
                    doc_type TEXT NOT NULL DEFAULT 'uploaded',
                    char_count INTEGER NOT NULL DEFAULT 0,
                    chunk_count INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS chunks (
                    id TEXT PRIMARY KEY,
                    document_id TEXT NOT NULL,
                    chunk_index INTEGER NOT NULL,
                    total_chunks INTEGER NOT NULL,
                    text TEXT NOT NULL,
                    tokens_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS conversations (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS messages (
                    id TEXT PRIMARY KEY,
                    conversation_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    citations_json TEXT NOT NULL DEFAULT '[]',
                    security_json TEXT NOT NULL DEFAULT '{}',
                    provider TEXT,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_chunks_doc ON chunks(document_id);
                CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id);
                """
            )

    def _seed_if_empty(self) -> None:
        # Idempotently add missing built-in references on every startup.
        # This also upgrades existing deployments without deleting user uploads.
        with self._connect() as conn:
            existing = {
                row["filename"]
                for row in conn.execute("SELECT filename FROM documents WHERE filename IS NOT NULL").fetchall()
            }
        for item in _SEED_DOCUMENTS:
            if item["filename"] not in existing:
                self.add_document(
                    title=item["title"],
                    content=item["content"],
                    filename=item["filename"],
                    source_url=item["source_url"],
                    doc_type=item["doc_type"],
                )

    def get_stats(self) -> dict[str, int]:
        with self._connect() as conn:
            docs = conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
            chunks = conn.execute("SELECT COUNT(*) FROM chunks").fetchone()[0]
            convs = conn.execute("SELECT COUNT(*) FROM conversations").fetchone()[0]
        return {"documents": docs, "chunks": chunks, "conversations": convs}

    def add_document(
        self,
        title: str,
        content: str,
        filename: str | None = None,
        source_url: str | None = None,
        doc_type: str = "uploaded",
    ) -> dict[str, Any]:
        doc_id = str(uuid.uuid4())
        now = _now_iso()
        clean_title = title.strip() or (filename or "Untitled Document")
        clean_content = content.strip()
        parts = chunk_text(clean_content)

        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO documents (id, title, filename, source_url, doc_type, char_count, chunk_count, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (doc_id, clean_title, filename, source_url, doc_type, len(clean_content), len(parts), now),
            )
            for idx, part in enumerate(parts):
                tf = dict(Counter(_tokenize(part)))
                conn.execute(
                    """
                    INSERT INTO chunks (id, document_id, chunk_index, total_chunks, text, tokens_json, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (str(uuid.uuid4()), doc_id, idx, len(parts), part, json.dumps(tf), now),
                )

        return {
            "id": doc_id,
            "title": clean_title,
            "filename": filename,
            "source_url": source_url,
            "doc_type": doc_type,
            "char_count": len(clean_content),
            "chunk_count": len(parts),
            "created_at": now,
        }

    def list_documents(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT id, title, filename, source_url, doc_type, char_count, chunk_count, created_at
                FROM documents
                ORDER BY created_at DESC
                """
            ).fetchall()
        return [dict(r) for r in rows]

    def get_document_chunks(self, doc_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            doc = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
            if not doc:
                return None
            chunks = conn.execute(
                """
                SELECT id, chunk_index, total_chunks, text, created_at
                FROM chunks
                WHERE document_id = ?
                ORDER BY chunk_index ASC
                """,
                (doc_id,),
            ).fetchall()
        result = dict(doc)
        result["chunks"] = [dict(c) for c in chunks]
        return result

    def delete_document(self, doc_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
            return cur.rowcount > 0

    def search_chunks(self, query: str, top_k: int = 4, min_score: float = 0.05) -> list[dict[str, Any]]:
        q_tokens = _tokenize(query)
        if not q_tokens:
            return []
        q_tf = Counter(q_tokens)
        q_cves = {m.upper() for m in _CVE_RE.findall(query)}

        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT c.id, c.document_id, c.chunk_index, c.total_chunks, c.text, c.tokens_json,
                       d.title, d.filename, d.source_url, d.doc_type
                FROM chunks c
                JOIN documents d ON d.id = c.document_id
                """
            ).fetchall()

        if not rows:
            return []

        n_docs = len(rows)
        parsed: list[tuple[sqlite3.Row, dict[str, int]]] = []
        df: Counter[str] = Counter()
        for row in rows:
            tf = json.loads(row["tokens_json"])
            parsed.append((row, tf))
            for term in tf:
                df[term] += 1

        def idf(term: str) -> float:
            return math.log((n_docs + 1) / (df.get(term, 0) + 1)) + 1.0

        q_vec = {t: (1.0 + math.log(cnt)) * idf(t) for t, cnt in q_tf.items()}
        q_norm = math.sqrt(sum(v * v for v in q_vec.values())) or 1.0

        scored: list[dict[str, Any]] = []
        for row, d_tf in parsed:
            dot = 0.0
            d_norm_sq = 0.0
            for t, cnt in d_tf.items():
                w = (1.0 + math.log(cnt)) * idf(t)
                d_norm_sq += w * w
                if t in q_vec:
                    dot += w * q_vec[t]
            d_norm = math.sqrt(d_norm_sq) or 1.0
            score = dot / (q_norm * d_norm)

            # Boost exact CVE ID matches
            if q_cves:
                text_upper = row["text"].upper()
                if any(cve in text_upper for cve in q_cves):
                    score = min(1.0, score + 0.45)

            if score >= min_score:
                snippet = row["text"]
                if len(snippet) > 320:
                    snippet = snippet[:317].rstrip() + "..."
                scored.append(
                    {
                        "chunk_id": row["id"],
                        "document_id": row["document_id"],
                        "title": row["title"],
                        "filename": row["filename"],
                        "source_url": row["source_url"],
                        "doc_type": row["doc_type"],
                        "chunk_index": row["chunk_index"],
                        "total_chunks": row["total_chunks"],
                        "score": round(float(score), 3),
                        "snippet": snippet,
                        "text": row["text"],
                    }
                )

        scored.sort(key=lambda item: item["score"], reverse=True)
        return scored[: max(1, min(top_k, 10))]

    # ---------- Conversation persistence ----------

    def create_conversation(self, title: str = "New Chat") -> dict[str, Any]:
        conv_id = str(uuid.uuid4())
        now = _now_iso()
        clean_title = (title or "New Chat").strip()[:80]
        with self._connect() as conn:
            conn.execute(
                "INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)",
                (conv_id, clean_title, now, now),
            )
        return {"id": conv_id, "title": clean_title, "created_at": now, "updated_at": now}

    def list_conversations(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT c.id, c.title, c.created_at, c.updated_at,
                       (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
                FROM conversations c
                ORDER BY c.updated_at DESC
                """
            ).fetchall()
        return [dict(r) for r in rows]

    def get_conversation(self, conv_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            conv = conn.execute("SELECT * FROM conversations WHERE id = ?", (conv_id,)).fetchone()
            if not conv:
                return None
            msgs = conn.execute(
                """
                SELECT id, role, content, citations_json, security_json, provider, created_at
                FROM messages
                WHERE conversation_id = ?
                ORDER BY created_at ASC
                """,
                (conv_id,),
            ).fetchall()
        parsed_msgs = []
        for m in msgs:
            parsed_msgs.append(
                {
                    "id": m["id"],
                    "role": m["role"],
                    "content": m["content"],
                    "citations": json.loads(m["citations_json"] or "[]"),
                    "security": json.loads(m["security_json"] or "{}"),
                    "provider": m["provider"],
                    "created_at": m["created_at"],
                }
            )
        return {**dict(conv), "messages": parsed_msgs}

    def delete_conversation(self, conv_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM conversations WHERE id = ?", (conv_id,))
            return cur.rowcount > 0

    def add_message(
        self,
        conversation_id: str,
        role: str,
        content: str,
        citations: list[dict] | None = None,
        security: dict | None = None,
        provider: str | None = None,
    ) -> dict[str, Any]:
        msg_id = str(uuid.uuid4())
        now = _now_iso()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO messages (id, conversation_id, role, content, citations_json, security_json, provider, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    msg_id,
                    conversation_id,
                    role,
                    content,
                    json.dumps(citations or []),
                    json.dumps(security or {}),
                    provider,
                    now,
                ),
            )
            # Update conversation title from first user message
            conv = conn.execute("SELECT title FROM conversations WHERE id = ?", (conversation_id,)).fetchone()
            if conv and role == "user" and conv["title"] == "New Chat":
                short_title = re.sub(r"\s+", " ", content).strip()[:56]
                if len(content.strip()) > 56:
                    short_title += "..."
                conn.execute(
                    "UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?",
                    (short_title or "New Chat", now, conversation_id),
                )
            else:
                conn.execute("UPDATE conversations SET updated_at = ? WHERE id = ?", (now, conversation_id))

        return {
            "id": msg_id,
            "conversation_id": conversation_id,
            "role": role,
            "content": content,
            "citations": citations or [],
            "security": security or {},
            "provider": provider,
            "created_at": now,
        }


rag_store = RagStore()
