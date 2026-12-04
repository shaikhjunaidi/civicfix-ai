from pathlib import Path
from typing import Any, Dict

import cv2
import numpy as np

from app.schemas import VerifyRepairRequest

COMPLETION_POSITIVE_TERMS = [
    "repaired", "filled", "patched", "cleared", "cleaned", "replaced", "restored",
    "fixed", "resurfaced", "unblocked", "sealed", "completed", "working", "tested",
]


def _compute_ssim_approx(gray_a: np.ndarray, gray_b: np.ndarray) -> float:
    """Compute global structural similarity index (SSIM) using Gaussian local statistics."""
    a = gray_a.astype(np.float64)
    b = gray_b.astype(np.float64)
    c1 = (0.01 * 255) ** 2
    c2 = (0.03 * 255) ** 2

    mu_a = cv2.GaussianBlur(a, (11, 11), 1.5)
    mu_b = cv2.GaussianBlur(b, (11, 11), 1.5)

    mu_a_sq = mu_a ** 2
    mu_b_sq = mu_b ** 2
    mu_ab = mu_a * mu_b

    sigma_a_sq = cv2.GaussianBlur(a ** 2, (11, 11), 1.5) - mu_a_sq
    sigma_b_sq = cv2.GaussianBlur(b ** 2, (11, 11), 1.5) - mu_b_sq
    sigma_ab = cv2.GaussianBlur(a * b, (11, 11), 1.5) - mu_ab

    numerator = (2 * mu_ab + c1) * (2 * sigma_ab + c2)
    denominator = (mu_a_sq + mu_b_sq + c1) * (sigma_a_sq + sigma_b_sq + c2)
    ssim_map = numerator / np.maximum(denominator, 1e-8)
    return float(np.clip(np.mean(ssim_map), 0.0, 1.0))


def verify_repair(req: VerifyRepairRequest) -> Dict[str, Any]:
    before_path = Path(req.before_image_path)
    after_path = Path(req.after_image_path)

    if not before_path.exists() or not after_path.exists():
        return {
            "recommendation": "FURTHER_INSPECTION_REQUIRED",
            "similarity_score": 0.0,
            "metrics": {"error": "One or both image files could not be located on disk."},
            "explanation": "Missing before/after photographic evidence. Verification officer must inspect manually.",
            "model_name": "OpenCV-Structural-Diff-Verifier",
            "requires_human_decision": True,
        }

    img_before = cv2.imread(str(before_path))
    img_after = cv2.imread(str(after_path))
    if img_before is None or img_after is None:
        return {
            "recommendation": "FURTHER_INSPECTION_REQUIRED",
            "similarity_score": 0.0,
            "metrics": {"error": "Unable to decode image file."},
            "explanation": "Corrupted or unreadable image data. Verification officer must inspect manually.",
            "model_name": "OpenCV-Structural-Diff-Verifier",
            "requires_human_decision": True,
        }

    size = (360, 270)
    b_res = cv2.resize(img_before, size, interpolation=cv2.INTER_AREA)
    a_res = cv2.resize(img_after, size, interpolation=cv2.INTER_AREA)

    b_gray = cv2.cvtColor(b_res, cv2.COLOR_BGR2GRAY)
    a_gray = cv2.cvtColor(a_res, cv2.COLOR_BGR2GRAY)

    ssim_score = _compute_ssim_approx(b_gray, a_gray)

    # Pixel intensity difference
    abs_diff = cv2.absdiff(b_gray, a_gray)
    changed_pixel_ratio = float(np.mean(abs_diff > 24))
    mean_intensity_delta = float(np.mean(abs_diff) / 255.0)

    # Edge density comparison (broken surfaces/potholes/garbage often have higher jagged edge noise)
    b_edges = float(np.mean(cv2.Canny(b_gray, 60, 160) > 0))
    a_edges = float(np.mean(cv2.Canny(a_gray, 60, 160) > 0))
    edge_reduction = round(b_edges - a_edges, 4)

    # Color histogram similarity (same scene vs completely unrelated photo)
    b_hsv = cv2.cvtColor(b_res, cv2.COLOR_BGR2HSV)
    a_hsv = cv2.cvtColor(a_res, cv2.COLOR_BGR2HSV)
    h1 = cv2.calcHist([b_hsv], [0, 1], None, [24, 16], [0, 180, 0, 256])
    h2 = cv2.calcHist([a_hsv], [0, 1], None, [24, 16], [0, 180, 0, 256])
    cv2.normalize(h1, h1)
    cv2.normalize(h2, h2)
    scene_hist_corr = max(0.0, min(1.0, (float(cv2.compareHist(h1, h2, cv2.HISTCMP_CORREL)) + 1.0) / 2.0))

    # Check if images are virtually identical (worker uploaded the same original image!)
    is_identical_upload = changed_pixel_ratio < 0.025 and ssim_score > 0.96

    remarks_lower = req.completion_remarks.lower()
    remarks_hits = [t for t in COMPLETION_POSITIVE_TERMS if t in remarks_lower]
    remarks_quality = min(1.0, len(remarks_hits) / 2.0)

    if is_identical_upload:
        recommendation = "FURTHER_INSPECTION_REQUIRED"
        explanation = (
            "Before and after photographs appear nearly identical (>96% structural similarity, <2.5% pixel change). "
            "Confirm that an actual post-repair photograph was uploaded."
        )
    elif changed_pixel_ratio >= 0.14 and scene_hist_corr >= 0.40 and (edge_reduction > -0.04 or remarks_quality >= 0.5):
        recommendation = "LIKELY_RESOLVED"
        explanation = (
            f"Meaningful surface change detected ({round(changed_pixel_ratio * 100, 1)}% area modified) while retaining "
            f"scene continuity (histogram correlation {round(scene_hist_corr, 2)}). Completion remarks support repair."
        )
    elif changed_pixel_ratio >= 0.07 or remarks_quality >= 0.5:
        recommendation = "POSSIBLY_RESOLVED"
        explanation = (
            f"Moderate visual change detected ({round(changed_pixel_ratio * 100, 1)}% area modified, SSIM {round(ssim_score, 2)}). "
            "Recommend officer visual review of the repair zone."
        )
    else:
        recommendation = "FURTHER_INSPECTION_REQUIRED"
        explanation = (
            "Insufficient or ambiguous visual difference between before and after photos. "
            "Verification officer should inspect carefully or request new evidence."
        )

    return {
        "recommendation": recommendation,
        "similarity_score": round(ssim_score, 4),
        "metrics": {
            "ssim_score": round(ssim_score, 4),
            "changed_pixel_ratio": round(changed_pixel_ratio, 4),
            "mean_intensity_delta": round(mean_intensity_delta, 4),
            "before_edge_density": round(b_edges, 4),
            "after_edge_density": round(a_edges, 4),
            "edge_reduction": edge_reduction,
            "scene_histogram_correlation": round(scene_hist_corr, 4),
            "possible_duplicate_photo_warning": is_identical_upload,
            "remarks_evidence_terms": remarks_hits,
        },
        "explanation": explanation,
        "model_name": "OpenCV-SSIM-Edge-Histogram-Verifier",
        "requires_human_decision": True,
    }
