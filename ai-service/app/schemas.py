from typing import Any, Dict, List, Optional, Union
from pydantic import BaseModel, Field


class DescriptionAnalysisRequest(BaseModel):
    title: Optional[str] = ""
    description: str = Field(..., min_length=3)
    address: Optional[str] = ""


class DuplicateCandidateInput(BaseModel):
    id: Union[str, int]
    complaint_code: str
    title: str
    description: str
    category: str
    latitude: float
    longitude: float
    created_at: str
    image_path: Optional[str] = None
    perceptual_hash: Optional[str] = None


class DuplicateDetectionRequest(BaseModel):
    title: str = ""
    description: str = ""
    category: str = ""
    latitude: float
    longitude: float
    created_at: Optional[str] = None
    image_path: Optional[str] = None
    perceptual_hash: Optional[str] = None
    candidates: List[DuplicateCandidateInput] = []
    max_distance_meters: float = 350.0


class PriorityRequest(BaseModel):
    category: str
    description: str
    reported_severity: str = "MEDIUM"
    address: str = ""
    similar_count: int = 0
    image_confidence: Optional[float] = None
    image_severity_hint: Optional[float] = None


class VerifyRepairRequest(BaseModel):
    before_image_path: str
    after_image_path: str
    category: str = ""
    completion_remarks: str = ""


class HistoricalComplaintItem(BaseModel):
    id: Union[str, int]
    category: str
    department: Optional[str] = None
    status: str
    priority: str
    latitude: float
    longitude: float
    public_area_label: Optional[str] = None
    created_at: str
    resolved_at: Optional[str] = None


class PredictiveAnalyticsRequest(BaseModel):
    complaints: List[HistoricalComplaintItem] = []
