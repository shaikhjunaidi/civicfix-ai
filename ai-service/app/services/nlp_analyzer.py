import re
from typing import Any, Dict, List

CATEGORY_KEYWORDS = {
    "Potholes": ["pothole", "crater", "pit", "hole in road", "deep hole", "tire damage"],
    "Road Damage": ["road", "asphalt", "crack", "pavement", "highway", "lane", "sinkhole", "collapsed road"],
    "Garbage Accumulation": ["garbage", "trash", "waste", "dump", "litter", "bin", "rubbish", "smell", "stink"],
    "Water Leakage": ["water", "leak", "pipe", "burst", "pipeline", "hydrant", "flooding", "clean water", "gushing"],
    "Blocked Drainage": ["drain", "drainage", "sewer", "gutter", "clogged", "blocked", "overflow", "stagnant", "manhole"],
    "Broken Streetlights": ["streetlight", "street light", "lamp", "dark", "bulb", "pole", "flickering", "night", "wiring"],
    "Damaged Footpaths": ["footpath", "sidewalk", "walkway", "curb", "pedestrian", "paving", "tiles broken"],
    "Other Infrastructure Damage": ["bench", "railing", "bus stop", "shelter", "signboard", "park", "wall", "fence"],
}

CATEGORY_TO_DEPARTMENT = {
    "Potholes": "Roads & Highways Maintenance",
    "Road Damage": "Roads & Highways Maintenance",
    "Garbage Accumulation": "Solid Waste & Sanitation",
    "Water Leakage": "Water Supply & Pipelines",
    "Blocked Drainage": "Stormwater & Drainage",
    "Broken Streetlights": "Public Street Lighting",
    "Damaged Footpaths": "Civic Facilities & Footpaths",
    "Other Infrastructure Damage": "Civic Facilities & Footpaths",
}

URGENCY_HIGH = [
    "urgent", "emergency", "danger", "dangerous", "accident", "injury", "burst",
    "gushing", "flood", "flooded", "school", "hospital", "highway", "exposed wire",
    "electrocution", "collapse", "severe", "major", "blocking traffic", "days", "weeks",
]
URGENCY_MEDIUM = ["broken", "blocked", "leaking", "dark", "damaged", "overflowing", "stuck", "unsafe"]

STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "there", "near", "have",
    "been", "very", "here", "into", "onto", "around", "about", "please", "need",
    "area", "issue", "problem", "reported", "since", "morning", "evening",
}


def _extract_location_references(text: str, address: str = "") -> List[str]:
    refs: List[str] = []
    patterns = [
        r"\b(?:near|opposite|beside|behind|in front of|at|on)\s+([A-Za-z0-9\s\-]{3,45}?)(?=[.,;\n]|$)",
        r"\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\s+(?:Road|Street|St|Avenue|Ave|Lane|Ln|Marg|Nagar|Colony|Vihar|Enclave|Layout|Cross|Main|Phase|Sector|Block|Ward|Chowk|Peth|Bazar|Bridge|Market|Park|School|Hospital))\b",
    ]
    combined = f"{text}. {address}".strip()
    for pattern in patterns:
        for match in re.findall(pattern, combined, flags=re.IGNORECASE):
            cleaned = match.strip(" .,-")
            if len(cleaned) >= 3 and cleaned.lower() not in [r.lower() for r in refs]:
                refs.append(cleaned)
    return refs[:6]


def analyse_description(description: str, title: str = "", address: str = "") -> Dict[str, Any]:
    combined = f"{title} {description}".strip()
    lowered = combined.lower()

    cat_scores: Dict[str, int] = {}
    matched_keywords: List[str] = []

    for cat, kws in CATEGORY_KEYWORDS.items():
        score = 0
        for kw in kws:
            if kw in lowered:
                score += 2 if " " in kw else 1
                if kw not in matched_keywords:
                    matched_keywords.append(kw)
        cat_scores[cat] = score

    best_category = max(cat_scores.items(), key=lambda x: x[1])[0]
    if cat_scores[best_category] == 0:
        best_category = "Other Infrastructure Damage"

    urgency_hits = [w for w in URGENCY_HIGH if w in lowered]
    medium_hits = [w for w in URGENCY_MEDIUM if w in lowered]

    if len(urgency_hits) >= 2 or any(w in lowered for w in ["burst", "exposed wire", "hospital", "collapse", "gushing"]):
        urgency_level = "HIGH"
    elif urgency_hits or len(medium_hits) >= 2:
        urgency_level = "MEDIUM"
    else:
        urgency_level = "LOW"

    tokens = re.findall(r"[a-zA-Z]{4,}", lowered)
    for tok in tokens:
        if tok not in STOPWORDS and tok not in matched_keywords:
            matched_keywords.append(tok)
        if len(matched_keywords) >= 8:
            break

    location_refs = _extract_location_references(combined, address)
    suggested_department = CATEGORY_TO_DEPARTMENT.get(best_category, "Civic Facilities & Footpaths")

    sentences = [s.strip() for s in re.split(r"[.!?]+", description.strip()) if s.strip()]
    main_issue = sentences[0] if sentences else (title or description[:120])

    loc_clause = f" near {location_refs[0]}" if location_refs else ""
    urgency_clause = (
        f" Urgency cues detected: {', '.join(urgency_hits[:3])}."
        if urgency_hits
        else ""
    )
    structured_summary = (
        f"{best_category} reported{loc_clause}. Core issue: {main_issue[:160]}."
        f" Recommended routing: {suggested_department}.{urgency_clause}"
    )

    confidence = round(min(0.93, 0.45 + 0.11 * min(4, cat_scores[best_category])), 4)

    return {
        "problem_type": best_category,
        "main_issue": main_issue[:200],
        "location_references": location_refs,
        "urgency_indicators": urgency_hits + medium_hits[:3],
        "urgency_level": urgency_level,
        "keywords": matched_keywords[:8],
        "suggested_department": suggested_department,
        "structured_summary": structured_summary,
        "confidence": confidence,
        "model_name": "CivicFix-NLP-Keyword-Entity-Extractor",
        "is_fallback": False,
    }
