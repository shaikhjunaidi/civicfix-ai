from typing import Any, Dict
from app.schemas import PriorityRequest

CATEGORY_BASE_SCORES = {
    "Water Leakage": 34,
    "Blocked Drainage": 30,
    "Broken Streetlights": 24,
    "Potholes": 26,
    "Road Damage": 27,
    "Garbage Accumulation": 21,
    "Damaged Footpaths": 14,
    "Other Infrastructure Damage": 16,
}

SEVERITY_SCORES = {
    "CRITICAL": 24,
    "HIGH": 18,
    "MEDIUM": 11,
    "LOW": 5,
}

CRITICAL_LOCATION_TERMS = {
    "hospital": 14,
    "school": 14,
    "clinic": 11,
    "highway": 12,
    "main road": 10,
    "intersection": 10,
    "bridge": 11,
    "junction": 9,
    "market": 8,
    "bus stop": 8,
}

URGENCY_TERMS = {
    "burst": 14,
    "gushing": 13,
    "flood": 12,
    "flooding": 12,
    "exposed wire": 15,
    "live wire": 15,
    "collapse": 14,
    "accident": 12,
    "injury": 14,
    "urgent": 8,
    "dangerous": 9,
    "blocking traffic": 10,
    "sewer overflow": 11,
}


def recommend_priority(req: PriorityRequest) -> Dict[str, Any]:
    cat_score = CATEGORY_BASE_SCORES.get(req.category, 16)
    sev_key = req.reported_severity.upper()
    sev_score = SEVERITY_SCORES.get(sev_key, 11)

    combined_text = f"{req.description} {req.address}".lower()

    desc_urgency_score = 0
    matched_urgency = []
    for term, weight in URGENCY_TERMS.items():
        if term in combined_text:
            desc_urgency_score += weight
            matched_urgency.append(term)
    desc_urgency_score = min(22, desc_urgency_score)

    location_score = 0
    matched_locations = []
    for term, weight in CRITICAL_LOCATION_TERMS.items():
        if term in combined_text:
            location_score += weight
            matched_locations.append(term)
    location_score = min(14, location_score)

    image_evidence_score = 0
    if req.image_severity_hint is not None:
        image_evidence_score = round(min(10.0, max(0.0, req.image_severity_hint * 10.0)), 2)
    elif req.image_confidence is not None:
        image_evidence_score = round(min(8.0, req.image_confidence * 8.0), 2)

    cluster_score = min(12, max(0, req.similar_count) * 4)

    total_score = round(
        min(100.0, cat_score + sev_score + desc_urgency_score + location_score + image_evidence_score + cluster_score),
        2,
    )

    if total_score >= 74:
        priority = "CRITICAL"
    elif total_score >= 54:
        priority = "HIGH"
    elif total_score >= 34:
        priority = "MEDIUM"
    else:
        priority = "LOW"

    return {
        "recommended_priority": priority,
        "score": total_score,
        "max_score": 100,
        "factor_breakdown": [
            {"factor": "Complaint Category Risk", "points": cat_score, "max": 34, "detail": req.category},
            {"factor": "Reported Severity", "points": sev_score, "max": 24, "detail": sev_key},
            {
                "factor": "Description Urgency Signals",
                "points": desc_urgency_score,
                "max": 22,
                "detail": ", ".join(matched_urgency) if matched_urgency else "No high-urgency terms detected",
            },
            {
                "factor": "Location Context Sensitivity",
                "points": location_score,
                "max": 14,
                "detail": ", ".join(matched_locations) if matched_locations else "Standard residential/local zone",
            },
            {
                "factor": "Visual Image Evidence",
                "points": image_evidence_score,
                "max": 10,
                "detail": "Derived from uploaded photo severity cues",
            },
            {
                "factor": "Nearby Similar Reports",
                "points": cluster_score,
                "max": 12,
                "detail": f"{req.similar_count} similar report(s) nearby",
            },
        ],
        "model_name": "CivicFix-Transparent-Weighted-Priority-Scorer",
        "disclaimer": (
            "AI-generated priority recommendation based on transparent scoring factors. "
            "It is not an official emergency assessment and may be overridden by an administrator."
        ),
    }
