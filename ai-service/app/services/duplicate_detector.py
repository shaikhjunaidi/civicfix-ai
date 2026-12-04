import math
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import cv2
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.schemas import DuplicateDetectionRequest


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance in meters using the Haversine formula."""
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * (math.sin(d_lambda / 2.0) ** 2)
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return r * c


def _parse_iso(ts: Optional[str]) -> datetime:
    if not ts:
        return datetime.now(timezone.utc)
    try:
        cleaned = ts.replace("Z", "+00:00")
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return datetime.now(timezone.utc)


def _hash_similarity(h1: Optional[str], h2: Optional[str]) -> Optional[float]:
    if not h1 or not h2 or len(h1) != len(h2):
        return None
    try:
        b1 = bin(int(h1, 16))[2:].zfill(len(h1) * 4)
        b2 = bin(int(h2, 16))[2:].zfill(len(h2) * 4)
        diff = sum(c1 != c2 for c1, c2 in zip(b1, b2))
        return round(1.0 - (diff / float(len(b1))), 4)
    except Exception:
        return None


def _histogram_similarity(path1: Optional[str], path2: Optional[str]) -> Optional[float]:
    if not path1 or not path2:
        return None
    p1, p2 = Path(path1), Path(path2)
    if not p1.exists() or not p2.exists():
        return None
    img1 = cv2.imread(str(p1))
    img2 = cv2.imread(str(p2))
    if img1 is None or img2 is None:
        return None
    hsv1 = cv2.cvtColor(cv2.resize(img1, (160, 120)), cv2.COLOR_BGR2HSV)
    hsv2 = cv2.cvtColor(cv2.resize(img2, (160, 120)), cv2.COLOR_BGR2HSV)
    hist1 = cv2.calcHist([hsv1], [0, 1], None, [24, 16], [0, 180, 0, 256])
    hist2 = cv2.calcHist([hsv2], [0, 1], None, [24, 16], [0, 180, 0, 256])
    cv2.normalize(hist1, hist1)
    cv2.normalize(hist2, hist2)
    corr = cv2.compareHist(hist1, hist2, cv2.HISTCMP_CORREL)
    return round(max(0.0, min(1.0, (float(corr) + 1.0) / 2.0)), 4)


def detect_duplicates(req: DuplicateDetectionRequest) -> Dict[str, Any]:
    if not req.candidates:
        return {
            "matches": [],
            "checked_candidates": 0,
            "model_name": "Haversine + Scikit-Learn-TFIDF + Optional-CV-Similarity",
            "auto_rejected": False,
        }

    source_text = f"{req.title} {req.description}".strip() or req.category
    corpus = [source_text] + [f"{c.title} {c.description}".strip() or c.category for c in req.candidates]

    try:
        vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
        matrix = vectorizer.fit_transform(corpus)
        text_sims = cosine_similarity(matrix[0:1], matrix[1:])[0]
    except Exception:
        text_sims = np.zeros(len(req.candidates))

    source_dt = _parse_iso(req.created_at)
    matches: List[Dict[str, Any]] = []

    for idx, cand in enumerate(req.candidates):
        dist_m = haversine_meters(req.latitude, req.longitude, cand.latitude, cand.longitude)
        if dist_m > req.max_distance_meters:
            continue

        geo_score = max(0.0, 1.0 - (dist_m / req.max_distance_meters))
        cat_match = 1.0 if cand.category.strip().lower() == req.category.strip().lower() else 0.2
        txt_sim = float(text_sims[idx])

        cand_dt = _parse_iso(cand.created_at)
        days_apart = abs((source_dt - cand_dt).total_seconds()) / 86400.0
        time_score = max(0.0, 1.0 - (days_apart / 30.0))

        img_sim = _hash_similarity(req.perceptual_hash, cand.perceptual_hash)
        if img_sim is None:
            img_sim = _histogram_similarity(req.image_path, cand.image_path)

        if img_sim is not None:
            overall = 0.35 * geo_score + 0.25 * cat_match + 0.22 * txt_sim + 0.08 * time_score + 0.10 * img_sim
        else:
            overall = 0.38 * geo_score + 0.27 * cat_match + 0.25 * txt_sim + 0.10 * time_score

        if overall >= 0.42:
            matches.append(
                {
                    "candidate_id": str(cand.id),
                    "complaint_code": cand.complaint_code,
                    "title": cand.title,
                    "category": cand.category,
                    "geo_distance_meters": round(dist_m, 2),
                    "text_similarity": round(txt_sim, 4),
                    "image_similarity": img_sim,
                    "time_proximity_score": round(time_score, 4),
                    "overall_score": round(min(0.99, overall), 4),
                }
            )

    matches.sort(key=lambda m: m["overall_score"], reverse=True)
    return {
        "matches": matches[:5],
        "checked_candidates": len(req.candidates),
        "model_name": "Haversine + Scikit-Learn-TFIDF + Optional-CV-Similarity",
        "auto_rejected": False,
        "note": "Potential duplicates are surfaced for administrator review and never auto-rejected.",
    }
