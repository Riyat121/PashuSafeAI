"""HTTP tests use a fake detector and never load model weights or contact Atlas."""

from io import BytesIO

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

import app.main as main_module
from app.main import app
from app.services.detector import ModelLoadError


def create_png_bytes() -> bytes:
    image = Image.new("RGB", (32, 24), color=(100, 140, 180))
    output = BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


class StubDetector:
    def __init__(self, _settings):
        self.loaded = False

    def load(self) -> None:
        self.loaded = True

    def detect(self, image: np.ndarray) -> dict:
        return {
            "success": True,
            "animalDetected": True,
            "animalCount": 1,
            "animalCountsByType": {"cow": 1},
            "detections": [
                {
                    "animalType": "cow",
                    "confidence": 0.94,
                    "boundingBox": [2, 3, 25, 20],
                }
            ],
            "processingTimeMs": 12.5,
            "imageWidth": int(image.shape[1]),
            "imageHeight": int(image.shape[0]),
            "modelName": "yolo26n",
        }


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(main_module, "AnimalDetector", StubDetector)
    with TestClient(app) as test_client:
        yield test_client


def test_health_endpoint_reports_loaded_model(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["success"] is True
    assert response.json()["modelLoaded"] is True
    assert response.json()["supportedAnimalClasses"] == [
        "cow",
        "dog",
        "horse",
        "sheep",
    ]


def test_invalid_image_is_rejected(client):
    response = client.post(
        "/api/v1/detect",
        files={"file": ("broken.jpg", b"not an image", "image/jpeg")},
    )
    assert response.status_code == 400
    assert response.json()["success"] is False


def test_unsupported_image_format_is_rejected(client):
    output = BytesIO()
    Image.new("RGB", (8, 8)).save(output, format="GIF")
    response = client.post(
        "/api/v1/detect",
        files={"file": ("image.png", output.getvalue(), "image/png")},
    )
    assert response.status_code == 415


def test_missing_file_is_rejected(client):
    response = client.post("/api/v1/detect")
    assert response.status_code == 400
    assert response.json()["message"] == "A file field is required."


def test_oversized_upload_is_rejected(client, monkeypatch):
    monkeypatch.setattr("app.routes.detection.settings.max_file_size_mb", 0)
    response = client.post(
        "/api/v1/detect",
        files={"file": ("large.png", create_png_bytes(), "image/png")},
    )
    assert response.status_code == 413


def test_excessive_decoded_dimensions_are_rejected(client, monkeypatch):
    monkeypatch.setattr("app.routes.detection.settings.max_image_dimension", 16)
    response = client.post(
        "/api/v1/detect",
        files={"file": ("large-dimensions.png", create_png_bytes(), "image/png")},
    )
    assert response.status_code == 413


def test_detection_response_uses_public_json_field_names(client):
    response = client.post(
        "/api/v1/detect",
        files={"file": ("road.png", create_png_bytes(), "image/png")},
    )
    payload = response.json()

    assert response.status_code == 200
    assert payload["animalDetected"] is True
    assert payload["animalCount"] == 1
    assert payload["animalCountsByType"] == {"cow": 1}
    assert payload["detections"][0] == {
        "animalType": "cow",
        "confidence": 0.94,
        "boundingBox": [2, 3, 25, 20],
    }
    assert payload["imageWidth"] == 32
    assert payload["imageHeight"] == 24
    assert payload["modelName"] == "yolo26n"


def test_inference_failure_does_not_expose_internal_details(client, monkeypatch):
    def fail_inference(_self, _image):
        raise RuntimeError("internal implementation detail")

    monkeypatch.setattr(StubDetector, "detect", fail_inference)
    response = client.post(
        "/api/v1/detect",
        files={"file": ("road.png", create_png_bytes(), "image/png")},
    )

    assert response.status_code == 500
    assert "internal implementation detail" not in response.text


def test_model_load_failure_is_reported_by_health_and_detection(monkeypatch):
    class BrokenDetector:
        def __init__(self, _settings):
            pass

        def load(self):
            raise ModelLoadError("private startup details")

    monkeypatch.setattr(main_module, "AnimalDetector", BrokenDetector)
    with TestClient(app) as test_client:
        health = test_client.get("/health")
        unavailable = test_client.post(
            "/api/v1/detect",
            files={"file": ("road.png", create_png_bytes(), "image/png")},
        )

    assert health.status_code == 200
    assert health.json()["modelLoaded"] is False
    assert unavailable.status_code == 503
    assert "private startup details" not in unavailable.text


def test_annotated_endpoint_returns_a_jpeg(client):
    response = client.post(
        "/api/v1/detect/annotated",
        files={"file": ("road.png", create_png_bytes(), "image/png")},
    )
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/jpeg"
    assert response.content.startswith(b"\xff\xd8")
