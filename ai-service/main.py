import os
import tempfile
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.schemas import (
    DescriptionAnalysisRequest,
    DuplicateDetectionRequest,
    PredictiveAnalyticsRequest,
    PriorityRequest,
    VerifyRepairRequest,
)
from app.services.duplicate_detector import detect_duplicates
from app.services.image_classifier import SUPPORTED_CATEGORIES, classify_image_file
from app.services.nlp_analyzer import analyse_description
from app.services.predictive_analytics import compute_predictive_analytics
from app.services.priority_engine import recommend_priority
from app.services.repair_verifier import verify_repair

app = FastAPI(
    title="CivicFix AI Service",
    description="Computer vision, NLP, duplicate detection, priority scoring, verification, and predictive analytics.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "civicfix-ai-service",
        "supported_categories": SUPPORTED_CATEGORIES,
    }


@app.post("/ai/classify-image")
async def api_classify_image(
    file: Optional[UploadFile] = File(default=None),
    image_path: Optional[str] = Form(default=None),
):
    if file is not None:
        suffix = Path(file.filename or "upload.jpg").suffix or ".jpg"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            content = await file.read()
            tmp.write(content)
            tmp_path = tmp.name
        try:
            return classify_image_file(tmp_path)
        finally:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
    elif image_path:
        return classify_image_file(image_path)
    else:
        raise HTTPException(status_code=400, detail="Provide either an uploaded file or image_path.")


@app.post("/ai/analyse-description")
def api_analyse_description(req: DescriptionAnalysisRequest):
    return analyse_description(req.description, req.title or "", req.address or "")


@app.post("/ai/detect-duplicates")
def api_detect_duplicates(req: DuplicateDetectionRequest):
    return detect_duplicates(req)


@app.post("/ai/recommend-priority")
def api_recommend_priority(req: PriorityRequest):
    return recommend_priority(req)


@app.post("/ai/verify-repair")
def api_verify_repair(req: VerifyRepairRequest):
    return verify_repair(req)


@app.post("/ai/predictive-analytics")
def api_predictive_analytics(req: PredictiveAnalyticsRequest):
    return compute_predictive_analytics(req)
