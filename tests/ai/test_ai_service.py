import os
import sys
import tempfile
import unittest
from pathlib import Path

import cv2
import numpy as np
from fastapi.testclient import TestClient

AI_DIR = Path(__file__).resolve().parents[2] / "ai-service"
sys.path.insert(0, str(AI_DIR))

from main import app  # noqa: E402


class TestCivicFixAIService(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.tmp_dir = tempfile.TemporaryDirectory()

        # Create realistic synthetic test images for pothole (dark center on gray road) and clean repaired road
        before_img = np.full((240, 320, 3), 120, dtype=np.uint8)
        cv2.circle(before_img, (160, 140), 55, (28, 28, 30), -1)
        cv2.line(before_img, (60, 140), (260, 150), (45, 45, 45), 3)
        cls.before_path = str(Path(cls.tmp_dir.name) / "before_pothole.jpg")
        cv2.imwrite(cls.before_path, before_img)

        after_img = np.full((240, 320, 3), 128, dtype=np.uint8)
        cv2.rectangle(after_img, (100, 85), (220, 195), (112, 114, 116), -1)
        cls.after_path = str(Path(cls.tmp_dir.name) / "after_repaired.jpg")
        cv2.imwrite(cls.after_path, after_img)

    @classmethod
    def tearDownClass(cls):
        cls.tmp_dir.cleanup()

    def test_health(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["status"], "ok")
        self.assertIn("Potholes", data["supported_categories"])

    def test_classify_image_upload(self):
        with open(self.before_path, "rb") as f:
            res = self.client.post("/ai/classify-image", files={"file": ("pothole.jpg", f, "image/jpeg")})
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn(data["predicted_category"], data["supported_categories"])
        self.assertTrue(0.0 <= data["confidence"] <= 1.0)
        self.assertTrue(data["citizen_can_override"])
        self.assertIsNotNone(data["perceptual_hash"])

    def test_analyse_description(self):
        res = self.client.post(
            "/ai/analyse-description",
            json={
                "title": "Main pipe burst",
                "description": "Urgent water pipeline burst near City Hospital Main Road flooding traffic since morning.",
                "address": "Main Road near City Hospital",
            },
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["problem_type"], "Water Leakage")
        self.assertEqual(data["suggested_department"], "Water Supply & Pipelines")
        self.assertEqual(data["urgency_level"], "HIGH")
        self.assertTrue(len(data["keywords"]) > 0)

    def test_detect_duplicates(self):
        res = self.client.post(
            "/ai/detect-duplicates",
            json={
                "title": "Deep pothole near Central Market",
                "description": "Large pothole on Main Street blocking cars near Central Market",
                "category": "Potholes",
                "latitude": 28.6315,
                "longitude": 77.2167,
                "candidates": [
                    {
                        "id": "cand1",
                        "complaint_code": "CFX-2026-0001",
                        "title": "Huge pothole at Central Market road",
                        "description": "Deep crater pothole on Main Street near Central Market causing traffic slowdown",
                        "category": "Potholes",
                        "latitude": 28.6317,
                        "longitude": 77.2168,
                        "created_at": "2026-12-04T10:00:00Z",
                    },
                    {
                        "id": "cand2",
                        "complaint_code": "CFX-2026-0002",
                        "title": "Broken lamp far away",
                        "description": "Streetlight out in North Sector",
                        "category": "Broken Streetlights",
                        "latitude": 28.7500,
                        "longitude": 77.3500,
                        "created_at": "2026-12-04T10:00:00Z",
                    },
                ],
            },
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertFalse(data["auto_rejected"])
        self.assertEqual(len(data["matches"]), 1)
        self.assertEqual(data["matches"][0]["complaint_code"], "CFX-2026-0001")

    def test_recommend_priority(self):
        res = self.client.post(
            "/ai/recommend-priority",
            json={
                "category": "Water Leakage",
                "description": "Major burst pipeline gushing water near General Hospital main road",
                "reported_severity": "CRITICAL",
                "address": "General Hospital Road",
                "similar_count": 2,
                "image_severity_hint": 0.8,
            },
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["recommended_priority"], "CRITICAL")
        self.assertIn("not an official emergency assessment", data["disclaimer"])

    def test_verify_repair_different_and_identical(self):
        res_diff = self.client.post(
            "/ai/verify-repair",
            json={
                "before_image_path": self.before_path,
                "after_image_path": self.after_path,
                "category": "Potholes",
                "completion_remarks": "Pothole patched and resurfaced with hot mix asphalt.",
            },
        )
        self.assertEqual(res_diff.status_code, 200)
        self.assertIn(
            res_diff.json()["recommendation"],
            ["LIKELY_RESOLVED", "POSSIBLY_RESOLVED", "FURTHER_INSPECTION_REQUIRED"],
        )
        self.assertTrue(res_diff.json()["requires_human_decision"])

        res_same = self.client.post(
            "/ai/verify-repair",
            json={
                "before_image_path": self.before_path,
                "after_image_path": self.before_path,
                "category": "Potholes",
                "completion_remarks": "Done",
            },
        )
        self.assertEqual(res_same.status_code, 200)
        self.assertEqual(res_same.json()["recommendation"], "FURTHER_INSPECTION_REQUIRED")
        self.assertTrue(res_same.json()["metrics"]["possible_duplicate_photo_warning"])

    def test_predictive_analytics_descriptive_vs_ml(self):
        few_items = [
            {
                "id": f"c{i}",
                "category": "Potholes",
                "department": "Roads & Highways Maintenance",
                "status": "SUBMITTED",
                "priority": "HIGH",
                "latitude": 28.63 + i * 0.0001,
                "longitude": 77.21 + i * 0.0001,
                "public_area_label": "Connaught Place, New Delhi",
                "created_at": "2026-12-01T10:00:00Z",
            }
            for i in range(4)
        ]
        res_small = self.client.post("/ai/predictive-analytics", json={"complaints": few_items})
        self.assertEqual(res_small.status_code, 200)
        self.assertFalse(res_small.json()["sufficient_for_ml"])
        self.assertEqual(res_small.json()["mode"], "DESCRIPTIVE_ONLY")


if __name__ == "__main__":
    unittest.main()
