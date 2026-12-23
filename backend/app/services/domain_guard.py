"""Strict server-side domain restriction for CyberSec-RAG.

Enforces that queries and uploaded documents belong to:
1. Cybersecurity
2. Computer Science
3. Digital Forensics
4. Data Science
5. Artificial Intelligence & Machine Learning
6. Threat Intelligence
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

DECLINE_MESSAGE = (
    "I'm designed specifically for cybersecurity, computer science, data science, "
    "digital forensics, and AI/ML-related topics. I can help with questions within these domains."
)

# High-signal domain keywords (matched on word boundaries, case-insensitive)
_DOMAIN_PATTERNS: dict[str, list[str]] = {
    "cybersecurity": [
        r"cyber\s*sec(?:urity)?", r"infosec", r"network\s+security", r"appsec", r"devsecops",
        r"ethical\s+hacking", r"pen(?:etration)?\s*test(?:ing)?", r"pentest", r"red\s+team",
        r"blue\s+team", r"purple\s+team", r"\bsoc\b", r"\bsiem\b", r"\bsoar\b", r"\bedr\b",
        r"\bxdr\b", r"\bids\b", r"\bips\b", r"firewall", r"\bwaf\b", r"\bvpn\b", r"zero\s+trust",
        r"\biam\b", r"\bmfa\b", r"\b2fa\b", r"rbac", r"oauth", r"\bjwt\b", r"\bsaml\b",
        r"sql\s*i(?:njection)?", r"\bxss\b", r"cross[\s-]site", r"\bcsrf\b", r"\bssrf\b",
        r"\brce\b", r"\blfi\b", r"\brfi\b", r"\bxxe\b", r"\bidor\b", r"buffer\s+overflow",
        r"privilege\s+escalation", r"lateral\s+movement", r"brute\s*force", r"phishing",
        r"ransomware", r"malware", r"trojan", r"spyware", r"rootkit", r"botnet", r"exploit",
        r"payload", r"reverse\s+shell", r"vulnerability", r"vulnerabilities", r"hardening",
        r"patch(?:ing)?", r"owasp", r"nist", r"\biso\s*27001\b", r"cis\s+controls", r"hipaa",
        r"gdpr", r"pci[\s-]dss", r"cryptograph\w*", r"encryption", r"decryption", r"cipher",
        r"\baes\b", r"\brsa\b", r"\becc\b", r"\btls\b", r"\bssl\b", r"\bhttps?\b", r"hashing",
        r"bcrypt", r"argon2", r"sha[\s-]?(?:1|256|512)", r"\bmd5\b", r"\bssh\b", r"nmap",
        r"burp\s*suite", r"metasploit", r"nikto", r"gobuster", r"hydra", r"sqlmap", r"kalilinux",
        r"kali\s+linux", r"incident\s+response", r"sandboxing", r"prompt[\s-]injection",
        r"jailbreak", r"data\s+breach", r"keylogger", r"ddos", r"\bdos\b", r"spoofing",
        r"mitm", r"man[\s-]in[\s-]the[\s-]middle", r"csp\b", r"hsts", r"security\s+header",
        r"authentication", r"authorization", r"password", r"credential", r"token\b",
        r"secret(?:s)?\s+(?:leak|rotation|management)", r"sbom", r"\bsca\b", r"\bsast\b", r"\bdast\b",
    ],
    "threat_intelligence": [
        r"\bcve-\d{4}-\d{4,}\b", r"\bcwe-\d+\b", r"\bcve\b", r"\bcwe\b", r"\bcvss\b", r"\bepss\b",
        r"\bkev\b", r"cisa", r"\bnvd\b", r"mitre", r"att&ck", r"t\d{4}(?:\.\d{3})?",
        r"threat\s+intel\w*", r"threat\s+actor", r"threat\s+hunt\w*", r"threat\s+model\w*",
        r"\bapt\d*\b", r"\bttp(?:s)?\b", r"\bioc(?:s)?\b", r"indicator\s+of\s+compromise",
        r"\byara\b", r"sigma\s+rule", r"\bstix\b", r"\btaxii\b", r"security\s+advisory",
        r"advisories", r"zero[\s-]day", r"0[\s-]day", r"supply[\s-]chain\s+attack", r"kill\s+chain",
        r"attack\s+surface", r"attack\s+vector", r"exploit\s+db", r"log4j", r"log4shell",
        r"heartbleed", r"eternalblue", r"solarwinds", r"xz\s+utils",
    ],
    "digital_forensics": [
        r"digital\s+forensic\w*", r"digital\s+evidence", r"evidence\s+acquisition",
        r"chain\s+of\s+custody", r"memory\s+forensic\w*", r"disk\s+forensic\w*",
        r"network\s+forensic\w*", r"malware\s+forensic\w*", r"malware\s+analysis",
        r"incident\s+investigation", r"forensic\s+(?:image|imaging|tool|analysis|artifact)",
        r"write[\s-]blocker", r"volatility", r"autopsy", r"\bftk\b", r"encase", r"sleuth\s*kit",
        r"wireshark", r"tshark", r"tcpdump", r"\bpcap(?:ng)?\b", r"packet\s+capture",
        r"log\s+analysis", r"event\s+log", r"timeline\s+analysis", r"file\s+carving",
        r"registry\s+hive", r"mft\b", r"dd\s+image", r"e01\b", r"ram\s+dump", r"crash\s+dump",
        r"reverse\s+engineer\w*", r"ghidra", r"ida\s+pro", r"radare2", r"objdump", r"strings\b",
        r"hex\s+dump", r"steganograph\w*", r"artifact(?:s)?",
    ],
    "computer_science": [
        r"programming", r"coding", r"python", r"java\b", r"javascript", r"typescript",
        r"\bc\+\+\b", r"\bc#\b", r"\bc\s+language\b", r"\brust\b", r"\bgolang\b", r"\bbash\b",
        r"powershell", r"shell\s+script", r"\bhtml\b", r"\bcss\b", r"\breact\b", r"\bvite\b",
        r"node\.?js", r"fastapi", r"flask", r"django", r"decorator(?:s)?", r"generator(?:s)?",
        r"async(?:io|\/await)?", r"pointer(?:s)?", r"recursion", r"object[\s-]oriented", r"\boop\b",
        r"\bdsa\b", r"data\s+structure", r"algorithm", r"big[\s-]?o", r"time\s+complexity",
        r"hash\s*map", r"hash\s*table", r"binary\s+tree", r"linked\s+list", r"graph\s+theory",
        r"dynamic\s+programming", r"sorting", r"operating\s+system", r"\bkernel\b", r"process(?:es)?",
        r"thread(?:s|ing)?", r"concurrency", r"deadlock", r"mutex", r"semaphore", r"virtual\s+memory",
        r"linux", r"ubuntu", r"windows\s+(?:server|os|defender|registry|event)",
        r"computer\s+network\w*", r"\btcp(?:\/ip)?\b", r"\budp\b", r"\bdns\b", r"\bdhcp\b",
        r"\bbgp\b", r"\bosi\s+model\b", r"subnet(?:ting)?", r"cidr", r"ip\s+address", r"routing",
        r"socket(?:s)?", r"\bproxy\b", r"load\s+balancer", r"database(?:s)?", r"\bsql\b",
        r"postgres(?:ql)?", r"mysql", r"sqlite", r"mongodb", r"redis", r"nosql", r"\bacid\b",
        r"index(?:ing)?", r"normalization", r"\borm\b", r"sqlalchemy", r"api(?:s)?", r"\brest\b",
        r"graphql", r"websocket", r"microservice", r"software\s+engineer\w*", r"design\s+pattern",
        r"system\s+design", r"unit\s+test", r"ci\/cd", r"\bgit(?:hub|lab)?\b", r"docker",
        r"kubernetes", r"container(?:s|ization)?", r"cloud\s+comput\w*", r"\baws\b", r"\bazure\b",
        r"\bgcp\b", r"vercel", r"compiler", r"interpreter", r"memory\s+leak", r"stack\s+trace",
        r"exception", r"debug(?:ging)?", r"regex", r"regular\s+expression", r"json", r"yaml", r"xml",
    ],
    "data_science": [
        r"data\s+science", r"data\s+analy\w*", r"data\s+engineer\w*", r"data\s+visualiz\w*",
        r"data\s+pipeline", r"\betl\b", r"\belt\b", r"statistics", r"statistical", r"probability",
        r"hypothesis\s+test", r"p[\s-]value", r"regression", r"classification", r"clustering",
        r"anomaly\s+detection", r"time\s+series", r"feature\s+engineer\w*", r"dimensionality",
        r"\bpca\b", r"pandas", r"numpy", r"scipy", r"matplotlib", r"seaborn", r"scikit[\s-]learn",
        r"sklearn", r"xgboost", r"jupyter", r"dataframe", r"correlation", r"distribution",
        r"overfitting", r"cross[\s-]validation", r"precision", r"recall", r"f1[\s-]score", r"roc[\s-]auc",
        r"bigquery", r"spark", r"pyspark", r"airflow", r"warehouse",
    ],
    "ai_ml": [
        r"artificial\s+intelligence", r"\bai\b", r"machine\s+learning", r"\bml\b",
        r"deep\s+learning", r"neural\s+network", r"transformer(?:s)?", r"attention\s+mechanism",
        r"\bllm(?:s)?\b", r"large\s+language\s+model", r"\brag\b", r"retrieval[\s-]augmented",
        r"embedding(?:s)?", r"vector\s+(?:database|db|store|search|index)", r"pgvector",
        r"faiss", r"chroma(?:db)?", r"pinecone", r"qdrant", r"weaviate", r"cosine\s+similarity",
        r"tf[\s-]?idf", r"\bbm25\b", r"chunking", r"tokeniz\w*", r"\bnlp\b",
        r"natural\s+language\s+processing", r"computer\s+vision", r"\bcnn\b", r"\brnn\b",
        r"\blstm\b", r"\bgan\b", r"diffusion\s+model", r"reinforcement\s+learning", r"fine[\s-]tun\w*",
        r"\blora\b", r"quantiz\w*", r"inference", r"hallucination", r"ai\s+agent(?:s)?",
        r"langchain", r"pytorch", r"tensorflow", r"keras", r"hugging\s*face", r"ollama",
        r"openai", r"qwen", r"llama", r"gemini", r"claude", r"gradient\s+descent", r"backprop\w*",
    ],
}

# Explicit out-of-domain markers (used to reject unrelated prompts when no strong technical signal exists)
_OFF_TOPIC_PATTERNS: list[tuple[str, str]] = [
    ("politics", r"\b(politics|political|election|elections|president|prime\s+minister|parliament|senate|congress|democrat|republican|bjp|vote|voting|campaign|geopolitic\w*)\b"),
    ("sports", r"\b(cricket|world\s+cup|ipl|football|soccer|fifa|nba|basketball|tennis|badminton|olympics|match\s+score|who\s+will\s+win|stadium|tournament|athlete|championship|nfl|mlb|formula\s+1)\b"),
    ("entertainment", r"\b(movie|movies|film|bollywood|hollywood|actor|actress|celebrity|netflix|web\s+series|tv\s+show|song|songs|music\s+album|singer|concert|anime|manga|gossip|box\s+office|oscars?)\b"),
    ("cooking", r"\b(recipe|recipes|cook|cooking|bake|baking|cake|biryani|pasta|pizza|curry|ingredient(?:s)?|kitchen|chef|restaurant|dinner|breakfast|lunch|meal\s+prep)\b"),
    ("lifestyle", r"\b(dating|relationship\s+advice|breakup|horoscope|astrology|zodiac|fashion|outfit|makeup|skincare|weight\s+loss|diet\s+plan|workout\s+plan|gym\s+routine|vacation|travel\s+itinerary|hotel|flight\s+booking|wedding)\b"),
    ("medical_personal", r"\b(headache|fever|cough|diabetes|symptom(?:s)?|diagnose|medication|prescription|pregnancy|doctor|hospital|chest\s+pain|surgery|dosage)\b"),
    ("finance_personal", r"\b(stock\s+tip|which\s+stock|mutual\s+fund|buy\s+shares|day\s+trading|forex\s+signal|mortgage|tax\s+return|personal\s+loan|credit\s+card\s+reward|should\s+i\s+invest)\b"),
]

_FOLLOW_UP_RE = re.compile(
    r"^\s*(can\s+you\s+)?(explain\s+(more|further|that|this|it)|give\s+(me\s+)?(an?\s+)?example|"
    r"show\s+(me\s+)?(the\s+)?code|elaborate|continue|why\??|how\s+so\??|summarize\s+(that|this|it)|"
    r"compare\s+them|next\s+step(?:s)?|mitigate\s+it|fix\s+it|rewrite\s+(that|this|it)|"
    r"put\s+(that|it)\s+in\s+a\s+table)\s*[.?!]*\s*$",
    re.IGNORECASE,
)

_COMPILED_DOMAIN: list[tuple[str, list[re.Pattern[str]]]] = [
    (domain, [re.compile(p, re.IGNORECASE) for p in pats])
    for domain, pats in _DOMAIN_PATTERNS.items()
]

_COMPILED_OFF_TOPIC: list[tuple[str, re.Pattern[str]]] = [
    (cat, re.compile(pat, re.IGNORECASE)) for cat, pat in _OFF_TOPIC_PATTERNS
]

# Light greeting handling so "hi" / "hello" / "what can you do?" gets a helpful welcome
_GREETING_RE = re.compile(
    r"^\s*(hi|hello|hey|good\s+(morning|afternoon|evening)|who\s+are\s+you|what\s+can\s+you\s+do|help)\s*[!?.]*\s*$",
    re.IGNORECASE,
)


@dataclass
class DomainResult:
    allowed: bool
    matched_domains: list[str] = field(default_factory=list)
    off_topic_category: str | None = None
    reason: str | None = None
    is_greeting: bool = False

    def to_dict(self) -> dict:
        return {
            "allowed": self.allowed,
            "matched_domains": self.matched_domains,
            "off_topic_category": self.off_topic_category,
            "reason": self.reason,
        }


def _score_domains(text: str) -> tuple[int, list[str]]:
    total_hits = 0
    matched: list[str] = []
    for domain, regexes in _COMPILED_DOMAIN:
        hits = sum(1 for rx in regexes if rx.search(text))
        if hits > 0:
            matched.append(domain)
            total_hits += hits
    return total_hits, matched


def _detect_off_topic(text: str) -> tuple[int, str | None]:
    total_hits = 0
    first_cat: str | None = None
    for cat, rx in _COMPILED_OFF_TOPIC:
        found = len(rx.findall(text))
        if found > 0:
            if first_cat is None:
                first_cat = cat
            total_hits += found
    return total_hits, first_cat


def validate_query_domain(
    query: str,
    has_in_domain_history: bool = False,
    has_relevant_doc_hits: bool = False,
) -> DomainResult:
    text = query.strip()
    if not text:
        return DomainResult(allowed=False, reason="Empty query.")

    if _GREETING_RE.match(text):
        return DomainResult(allowed=True, matched_domains=["greeting"], is_greeting=True)

    dom_hits, domains = _score_domains(text)
    off_hits, off_cat = _detect_off_topic(text)

    # Strong explicit technical match — allow even if ambiguous wording mentions e.g. "cook" or "sports"
    if dom_hits >= 1 and (off_hits == 0 or dom_hits >= off_hits):
        return DomainResult(allowed=True, matched_domains=domains)

    # Short follow-up inside an active technical chat
    if has_in_domain_history and off_hits == 0 and _FOLLOW_UP_RE.match(text):
        return DomainResult(allowed=True, matched_domains=["follow_up"])

    # Uploaded technical doc strongly matches this question (and no off-topic markers)
    if has_relevant_doc_hits and off_hits == 0:
        return DomainResult(allowed=True, matched_domains=["document_context"])

    # Clearly off-topic or lacks any technical/domain signal
    if off_hits > 0:
        return DomainResult(
            allowed=False,
            off_topic_category=off_cat,
            reason=DECLINE_MESSAGE,
        )

    # Ambiguous query with zero recognized domain keywords -> decline politely
    return DomainResult(
        allowed=False,
        off_topic_category="out_of_domain",
        reason=DECLINE_MESSAGE,
    )


def validate_document_domain(title: str, content: str) -> DomainResult:
    """Validate uploaded documents so unrelated content cannot be ingested or bypass domain rules."""
    sample = f"{title}\n{content[:6000]}"
    dom_hits, domains = _score_domains(sample)
    off_hits, off_cat = _detect_off_topic(sample)

    if dom_hits >= 1 and (off_hits == 0 or dom_hits >= 2 or dom_hits >= off_hits):
        return DomainResult(allowed=True, matched_domains=domains)

    if off_hits > 0:
        return DomainResult(
            allowed=False,
            off_topic_category=off_cat,
            reason=(
                f"Document rejected: detected off-topic content ({off_cat}). "
                "Only cybersecurity, computer science, digital forensics, data science, "
                "AI/ML, and threat-intelligence documents may be indexed."
            ),
        )

    return DomainResult(
        allowed=False,
        off_topic_category="out_of_domain",
        reason=(
            "Document rejected: could not confirm relevance to cybersecurity, computer science, "
            "digital forensics, data science, AI/ML, or threat intelligence."
        ),
    )
