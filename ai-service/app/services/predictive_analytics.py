from collections import Counter, defaultdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import numpy as np
from sklearn.cluster import DBSCAN
from sklearn.linear_model import LinearRegression

from app.schemas import HistoricalComplaintItem, PredictiveAnalyticsRequest


def _parse_dt(ts: Optional[str]) -> Optional[datetime]:
    if not ts:
        return None
    try:
        cleaned = ts.replace("Z", "+00:00")
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return None


def _cluster_hotspots(items: List[HistoricalComplaintItem], target_category: Optional[str] = None) -> List[Dict[str, Any]]:
    filtered = [
        c for c in items
        if target_category is None or c.category.lower() == target_category.lower()
    ]
    if len(filtered) < 2:
        return []

    coords = np.radians([[c.latitude, c.longitude] for c in filtered])
    # ~400m epsilon on Earth radius 6371km
    eps_rad = 0.4 / 6371.0
    clustering = DBSCAN(eps=eps_rad, min_samples=2, metric="haversine").fit(coords)

    clusters: Dict[int, List[HistoricalComplaintItem]] = defaultdict(list)
    for label, item in zip(clustering.labels_, filtered):
        if label != -1:
            clusters[int(label)].append(item)

    hotspots = []
    for cid, group in clusters.items():
        lat = float(np.mean([g.latitude for g in group]))
        lng = float(np.mean([g.longitude for g in group]))
        area_counts = Counter(g.public_area_label or "Community Zone" for g in group)
        cat_counts = Counter(g.category for g in group)
        hotspots.append(
            {
                "cluster_id": cid,
                "area_label": area_counts.most_common(1)[0][0],
                "center_lat": round(lat, 6),
                "center_lng": round(lng, 6),
                "complaint_count": len(group),
                "dominant_category": cat_counts.most_common(1)[0][0],
            }
        )
    hotspots.sort(key=lambda h: h["complaint_count"], reverse=True)
    return hotspots[:8]


def compute_predictive_analytics(req: PredictiveAnalyticsRequest) -> Dict[str, Any]:
    items = req.complaints
    total = len(items)

    if total == 0:
        return {
            "mode": "DESCRIPTIVE_EMPTY",
            "sufficient_for_ml": False,
            "total_analyzed": 0,
            "avg_resolution_hours": None,
            "hotspots": [],
            "category_hotspots": {
                "potholes": [],
                "garbage": [],
                "water_leakage": [],
                "drainage": [],
            },
            "department_unresolved": [],
            "volume_trend": {"direction": "INSUFFICIENT_DATA", "slope_per_period": 0.0, "forecast_next_period": None},
            "increasing_areas": [],
            "note": "No historical complaint records available yet.",
        }

    # Resolution times
    res_hours: List[float] = []
    dept_unresolved: Counter = Counter()
    area_counts: Counter = Counter()
    monthly_counts: Counter = Counter()
    area_recent: Counter = Counter()
    area_older: Counter = Counter()

    now = datetime.now(timezone.utc)
    for item in items:
        created = _parse_dt(item.created_at)
        resolved = _parse_dt(item.resolved_at)
        if created and resolved and resolved >= created:
            res_hours.append((resolved - created).total_seconds() / 3600.0)

        if item.status not in ("RESOLVED", "REJECTED", "MERGED"):
            dept_unresolved[item.department or "Unassigned"] += 1

        area = item.public_area_label or "General Ward"
        area_counts[area] += 1
        if created:
            monthly_counts[created.strftime("%Y-%m")] += 1
            age_days = (now - created).total_seconds() / 86400.0
            if age_days <= 14:
                area_recent[area] += 1
            else:
                area_older[area] += 1

    avg_resolution_hours = round(float(np.mean(res_hours)), 2) if res_hours else None

    # Hotspots using DBSCAN spatial clustering
    overall_hotspots = _cluster_hotspots(items)
    category_hotspots = {
        "potholes": _cluster_hotspots(items, "Potholes"),
        "garbage": _cluster_hotspots(items, "Garbage Accumulation"),
        "water_leakage": _cluster_hotspots(items, "Water Leakage"),
        "drainage": _cluster_hotspots(items, "Blocked Drainage"),
    }

    increasing_areas = []
    for area, recent_cnt in area_recent.items():
        older_cnt = area_older.get(area, 0)
        if recent_cnt > older_cnt or (recent_cnt >= 2 and older_cnt == 0):
            increasing_areas.append(
                {
                    "area": area,
                    "recent_14d": recent_cnt,
                    "prior_period": older_cnt,
                    "delta": recent_cnt - older_cnt,
                }
            )
    increasing_areas.sort(key=lambda x: x["delta"], reverse=True)

    # Trend model only when we have at least 10 complaints across >= 2 time buckets
    sorted_months = sorted(monthly_counts.items())
    sufficient_for_ml = total >= 10 and len(sorted_months) >= 2

    if sufficient_for_ml:
        x = np.arange(len(sorted_months)).reshape(-1, 1)
        y = np.array([cnt for _, cnt in sorted_months], dtype=float)
        reg = LinearRegression().fit(x, y)
        slope = float(reg.coef_[0])
        next_pred = max(0.0, float(reg.predict([[len(sorted_months)]])[0]))
        direction = "INCREASING" if slope > 0.25 else ("DECREASING" if slope < -0.25 else "STABLE")
        volume_trend = {
            "direction": direction,
            "slope_per_period": round(slope, 3),
            "forecast_next_period": round(next_pred, 1),
            "periods": [{"period": p, "count": c} for p, c in sorted_months],
        }
        mode = "PREDICTIVE_ML"
        note = "Spatial clustering (DBSCAN) and linear trend forecasting executed on historical records."
    else:
        volume_trend = {
            "direction": "DESCRIPTIVE_ONLY",
            "slope_per_period": 0.0,
            "forecast_next_period": None,
            "periods": [{"period": p, "count": c} for p, c in sorted_months],
        }
        mode = "DESCRIPTIVE_ONLY"
        note = (
            f"Showing descriptive analytics ({total} records). At least 10 records across 2+ time periods "
            "are required before enabling predictive volume forecasting."
        )

    return {
        "mode": mode,
        "sufficient_for_ml": sufficient_for_ml,
        "total_analyzed": total,
        "avg_resolution_hours": avg_resolution_hours,
        "hotspots": overall_hotspots,
        "category_hotspots": category_hotspots,
        "department_unresolved": [
            {"department": dept, "unresolved_count": cnt}
            for dept, cnt in dept_unresolved.most_common()
        ],
        "volume_trend": volume_trend,
        "increasing_areas": increasing_areas[:6],
        "top_areas": [{"area": a, "count": c} for a, c in area_counts.most_common(6)],
        "note": note,
    }
