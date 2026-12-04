import os
from pathlib import Path
from typing import Any, Dict, List

import cv2
import numpy as np

SUPPORTED_CATEGORIES = [
    "Potholes",
    "Road Damage",
    "Garbage Accumulation",
    "Water Leakage",
    "Blocked Drainage",
    "Broken Streetlights",
    "Damaged Footpaths",
    "Other Infrastructure Damage",
]

BASE_DIR = Path(__file__).resolve().parent.parent.parent
TORCH_CACHE_DIR = BASE_DIR / "models_cache"
TORCH_CACHE_DIR.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("TORCH_HOME", str(TORCH_CACHE_DIR))

_CNN_MODEL = None
_CNN_PREPROCESS = None
_CNN_CATEGORIES = None
_CNN_CHECKED = False


def _try_load_cached_cnn():
    """Load MobileNetV3_Small only if cached weights already exist locally."""
    global _CNN_MODEL, _CNN_PREPROCESS, _CNN_CATEGORIES, _CNN_CHECKED
    if _CNN_CHECKED:
        return _CNN_MODEL is not None
    _CNN_CHECKED = True

    try:
        from torchvision.models import MobileNet_V3_Small_Weights, mobilenet_v3_small

        weights = MobileNet_V3_Small_Weights.DEFAULT
        cache_checkpoints = TORCH_CACHE_DIR / "hub" / "checkpoints"
        has_local_weights = cache_checkpoints.exists() and any(cache_checkpoints.glob("*.pth"))
        allow_download = os.environ.get("CIVICFIX_DOWNLOAD_WEIGHTS", "0") == "1"

        if not has_local_weights and not allow_download:
            return False

        model = mobilenet_v3_small(weights=weights)
        model.eval()
        _CNN_MODEL = model
        _CNN_PREPROCESS = weights.transforms()
        _CNN_CATEGORIES = weights.meta.get("categories", [])
        return True
    except Exception:
        _CNN_MODEL = None
        return False


def compute_dhash(img_bgr: np.ndarray, hash_size: int = 8) -> str:
    """Compute a 64-bit difference hash for duplicate image comparison."""
    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
    resized = cv2.resize(gray, (hash_size + 1, hash_size), interpolation=cv2.INTER_AREA)
    diff = resized[:, 1:] > resized[:, :-1]
    bits = "".join("1" if val else "0" for val in diff.flatten())
    return f"{int(bits, 2):016x}"


def _run_cnn_inference(img_bgr: np.ndarray) -> List[Dict[str, Any]]:
    if not _try_load_cached_cnn():
        return []
    try:
        import torch
        from PIL import Image

        rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
        pil_img = Image.fromarray(rgb)
        tensor = _CNN_PREPROCESS(pil_img).unsqueeze(0)
        with torch.no_grad():
            logits = _CNN_MODEL(tensor)
            probs = torch.nn.functional.softmax(logits[0], dim=0)
            top_probs, top_idxs = torch.topk(probs, k=5)

        detections = []
        for prob, idx in zip(top_probs.tolist(), top_idxs.tolist()):
            label = _CNN_CATEGORIES[idx] if _CNN_CATEGORIES and idx < len(_CNN_CATEGORIES) else f"class_{idx}"
            detections.append({"label": label, "confidence": round(float(prob), 4)})
        return detections
    except Exception:
        return []


def _extract_cv_features(img_bgr: np.ndarray) -> Dict[str, float]:
    resized = cv2.resize(img_bgr, (320, 240), interpolation=cv2.INTER_AREA)
    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(resized, cv2.COLOR_BGR2HSV)

    edges = cv2.Canny(gray, 60, 160)
    edge_density = float(np.mean(edges > 0))
    laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    mean_brightness = float(np.mean(gray) / 255.0)
    dark_ratio = float(np.mean(gray < 55))

    h_chan, s_chan, v_chan = cv2.split(hsv)
    asphalt_gray_ratio = float(np.mean((s_chan < 48) & (v_chan > 45) & (v_chan < 165)))
    water_blue_ratio = float(np.mean((h_chan >= 85) & (h_chan <= 130) & (s_chan >= 35) & (v_chan >= 50)))
    muddy_drain_ratio = float(np.mean((h_chan >= 12) & (h_chan <= 42) & (s_chan >= 35) & (v_chan < 130)))
    clutter_color_std = float(np.std(h_chan) / 90.0)
    high_sat_ratio = float(np.mean(s_chan > 110))

    center_crop = gray[60:200, 70:250]
    outer_mean = float(np.mean(gray))
    center_dark_contrast = max(0.0, (outer_mean - float(np.mean(center_crop))) / 255.0)

    lower_edges = float(np.mean(edges[120:, :] > 0))
    upper_brightness = float(np.mean(gray[:90, :]) / 255.0)

    return {
        "edge_density": round(edge_density, 4),
        "texture_variance": round(min(1.0, laplacian_var / 1500.0), 4),
        "mean_brightness": round(mean_brightness, 4),
        "dark_ratio": round(dark_ratio, 4),
        "asphalt_gray_ratio": round(asphalt_gray_ratio, 4),
        "water_blue_ratio": round(water_blue_ratio, 4),
        "muddy_drain_ratio": round(muddy_drain_ratio, 4),
        "clutter_color_std": round(min(1.0, clutter_color_std), 4),
        "high_sat_ratio": round(high_sat_ratio, 4),
        "center_dark_contrast": round(center_dark_contrast, 4),
        "lower_edge_density": round(lower_edges, 4),
        "upper_brightness": round(upper_brightness, 4),
    }


def _score_categories(features: Dict[str, float], cnn_detections: List[Dict[str, Any]]) -> Dict[str, float]:
    scores = {
        "Potholes": 0.18 + 0.38 * features["asphalt_gray_ratio"] + 0.35 * features["center_dark_contrast"] + 0.20 * features["lower_edge_density"],
        "Road Damage": 0.16 + 0.34 * features["asphalt_gray_ratio"] + 0.32 * features["edge_density"] + 0.18 * features["texture_variance"],
        "Garbage Accumulation": 0.14 + 0.36 * features["high_sat_ratio"] + 0.30 * features["clutter_color_std"] + 0.22 * features["edge_density"],
        "Water Leakage": 0.12 + 0.55 * features["water_blue_ratio"] + 0.18 * features["asphalt_gray_ratio"] + 0.12 * (1.0 - features["edge_density"]),
        "Blocked Drainage": 0.14 + 0.48 * features["muddy_drain_ratio"] + 0.24 * features["dark_ratio"] + 0.16 * features["edge_density"],
        "Broken Streetlights": 0.10 + 0.52 * features["dark_ratio"] + 0.25 * (1.0 - features["mean_brightness"]) + 0.15 * (1.0 - features["upper_brightness"]),
        "Damaged Footpaths": 0.15 + 0.28 * features["lower_edge_density"] + 0.26 * features["texture_variance"] + 0.15 * features["asphalt_gray_ratio"],
        "Other Infrastructure Damage": 0.20 + 0.20 * features["edge_density"] + 0.15 * features["texture_variance"],
    }

    label_boosts = {
        "ashcan": ("Garbage Accumulation", 0.35),
        "trash": ("Garbage Accumulation", 0.35),
        "garbage": ("Garbage Accumulation", 0.35),
        "plastic bag": ("Garbage Accumulation", 0.28),
        "manhole": ("Blocked Drainage", 0.32),
        "drain": ("Blocked Drainage", 0.32),
        "sewer": ("Blocked Drainage", 0.32),
        "fountain": ("Water Leakage", 0.25),
        "lakeside": ("Water Leakage", 0.20),
        "lampshade": ("Broken Streetlights", 0.28),
        "spotlight": ("Broken Streetlights", 0.28),
        "street sign": ("Road Damage", 0.20),
        "traffic light": ("Broken Streetlights", 0.22),
        "patio": ("Damaged Footpaths", 0.22),
        "tile roof": ("Damaged Footpaths", 0.14),
    }

    for det in cnn_detections:
        lbl = det["label"].lower()
        conf = det["confidence"]
        for keyword, (cat, boost) in label_boosts.items():
            if keyword in lbl:
                scores[cat] += boost * max(0.3, conf)

    return scores


def classify_image_file(image_path: str) -> Dict[str, Any]:
    path = Path(image_path)
    if not path.exists():
        return {
            "predicted_category": "Other Infrastructure Damage",
            "confidence": 0.25,
            "detected_objects": [],
            "suggested_title": "Infrastructure issue requiring review",
            "analysis_status": "FILE_NOT_FOUND_FALLBACK",
            "model_name": "OpenCV-CV-Fallback",
            "is_fallback": True,
            "supported_categories": SUPPORTED_CATEGORIES,
            "citizen_can_override": True,
            "perceptual_hash": None,
            "visual_severity_hint": 0.5,
            "note": "Image file was not accessible; default fallback category assigned.",
        }

    img_bgr = cv2.imread(str(path))
    if img_bgr is None:
        return {
            "predicted_category": "Other Infrastructure Damage",
            "confidence": 0.25,
            "detected_objects": [],
            "suggested_title": "Uploaded media requires manual verification",
            "analysis_status": "UNREADABLE_IMAGE_FALLBACK",
            "model_name": "OpenCV-CV-Fallback",
            "is_fallback": True,
            "supported_categories": SUPPORTED_CATEGORIES,
            "citizen_can_override": True,
            "perceptual_hash": None,
            "visual_severity_hint": 0.5,
            "note": "Could not decode image buffer; citizen should verify category manually.",
        }

    dhash = compute_dhash(img_bgr)
    features = _extract_cv_features(img_bgr)
    cnn_detections = _run_cnn_inference(img_bgr)
    scores = _score_categories(features, cnn_detections)

    ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)
    best_cat, best_raw = ranked[0]
    total_raw = sum(scores.values()) or 1.0
    confidence = round(min(0.92, max(0.32, (best_raw / total_raw) * 3.1)), 4)

    title_templates = {
        "Potholes": "Surface pothole hazard detected on roadway",
        "Road Damage": "Pavement / road surface deterioration reported",
        "Garbage Accumulation": "Uncollected waste / garbage accumulation observed",
        "Water Leakage": "Water pipeline or surface leakage detected",
        "Blocked Drainage": "Drainage blockage / stagnant water buildup",
        "Broken Streetlights": "Street lighting outage or fixture damage",
        "Damaged Footpaths": "Pedestrian footpath / sidewalk damage",
        "Other Infrastructure Damage": "Public infrastructure defect requiring inspection",
    }

    visual_severity_hint = round(
        min(
            1.0,
            0.35 * features["edge_density"]
            + 0.30 * features["center_dark_contrast"]
            + 0.20 * features["water_blue_ratio"]
            + 0.15 * features["dark_ratio"],
        ),
        4,
    )

    used_cnn = len(cnn_detections) > 0
    model_name = (
        "MobileNetV3-Small-ImageNet + OpenCV-CV-Analyzer"
        if used_cnn
        else "OpenCV-CV-Feature-Classifier (Offline Fallback)"
    )

    return {
        "predicted_category": best_cat,
        "confidence": confidence,
        "top_candidates": [
            {"category": cat, "score": round(val / total_raw, 4)} for cat, val in ranked[:3]
        ],
        "detected_objects": cnn_detections,
        "suggested_title": title_templates.get(best_cat, "Civic infrastructure issue"),
        "analysis_status": "COMPLETED" if used_cnn else "COMPLETED_CV_FALLBACK",
        "model_name": model_name,
        "is_fallback": not used_cnn,
        "supported_categories": SUPPORTED_CATEGORIES,
        "citizen_can_override": True,
        "perceptual_hash": dhash,
        "visual_severity_hint": visual_severity_hint,
        "visual_features": features,
        "note": (
            "Classification combines ImageNet MobileNetV3 object cues and OpenCV visual features. Please confirm or adjust category."
            if used_cnn
            else "Pretrained CNN weights are not cached locally; OpenCV visual feature heuristics used. Citizen may adjust category."
        ),
    }
