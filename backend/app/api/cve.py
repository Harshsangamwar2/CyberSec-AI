import json
import re
import urllib.error
import urllib.parse
import urllib.request
from fastapi import APIRouter, Query

router = APIRouter(tags=["CVE"])

NVD_API_BASE = "https://services.nvd.nist.gov/rest/json/cves/2.0"
CVE_ID_RE = re.compile(r"^CVE-\d{4}-\d{4,}$", re.IGNORECASE)


def _extract_severity(metrics: dict) -> tuple[str, float | None]:
    for key in ("cvssMetricV31", "cvssMetricV30", "cvssMetricV2"):
        entries = metrics.get(key) or []
        if entries:
            cvss = entries[0].get("cvssData") or {}
            severity = cvss.get("baseSeverity") or entries[0].get("baseSeverity") or "UNKNOWN"
            score = cvss.get("baseScore")
            return str(severity).upper(), score if isinstance(score, (int, float)) else None
    return "UNKNOWN", None


@router.get("/cve", summary="Search CVEs via NVD API")
async def search_cves(q: str = Query(..., min_length=2, description="CVE ID or keyword")):
    query = q.strip()
    if CVE_ID_RE.match(query):
        params = urllib.parse.urlencode({"cveId": query.upper()})
    else:
        params = urllib.parse.urlencode({"keywordSearch": query, "resultsPerPage": 10})

    url = f"{NVD_API_BASE}?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": "Cybersec/0.1"})

    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, ValueError, OSError):
        return {
            "results": [],
            "message": "Could not reach the public NVD API right now. Check your internet connection or try again shortly.",
        }

    results = []
    for item in data.get("vulnerabilities") or []:
        cve = item.get("cve") or {}
        cve_id = cve.get("id", "UNKNOWN")
        descriptions = cve.get("descriptions") or []
        desc = next(
            (d.get("value", "") for d in descriptions if d.get("lang") == "en"),
            descriptions[0].get("value", "") if descriptions else "No description available.",
        )
        severity, score = _extract_severity(cve.get("metrics") or {})
        results.append(
            {
                "id": cve_id,
                "description": desc,
                "severity": severity,
                "score": score,
                "published": cve.get("published"),
                "url": f"https://nvd.nist.gov/vuln/detail/{cve_id}",
            }
        )

    return {"results": results, "message": None if results else f"No CVEs returned for '{query}'."}
