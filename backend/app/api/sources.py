from fastapi import APIRouter

router = APIRouter(tags=["Sources"])

SOURCES = [
    {
        "id": "nvd",
        "name": "NIST National Vulnerability Database (NVD)",
        "category": "Vulnerability Feed",
        "url": "https://nvd.nist.gov/",
        "description": "Official U.S. government repository of standards-based vulnerability data (CVE/CVSS).",
        "status": "Live via /api/cve",
    },
    {
        "id": "cisa-kev",
        "name": "CISA Known Exploited Vulnerabilities (KEV)",
        "category": "Threat Intelligence",
        "url": "https://www.cisa.gov/known-exploited-vulnerabilities-catalog",
        "description": "Authoritative catalog of vulnerabilities actively exploited in the wild.",
        "status": "Reference",
    },
    {
        "id": "owasp-top10",
        "name": "OWASP Top 10",
        "category": "Application Security",
        "url": "https://owasp.org/www-project-top-ten/",
        "description": "Standard awareness document for the most critical web application security risks.",
        "status": "Reference",
    },
    {
        "id": "mitre-attack",
        "name": "MITRE ATT&CK",
        "category": "Tactics & Techniques",
        "url": "https://attack.mitre.org/",
        "description": "Knowledge base of adversary tactics and techniques based on real-world observations.",
        "status": "Reference",
    },
]


@router.get("/sources", summary="List cybersecurity reference sources")
async def list_sources():
    return {"sources": SOURCES}
