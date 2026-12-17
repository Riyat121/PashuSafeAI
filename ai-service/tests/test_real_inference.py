"""Optional real-weight checks; they never substitute mocked unit tests."""

import os
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.services.detector import AnimalDetector
from app.utils.image_utils import decode_image

SAMPLES = Path(__file__).parent / "samples"
REAL_TESTS_ENABLED = os.getenv("RUN_REAL_MODEL_TESTS") == "1"
MODEL_AVAILABLE = REAL_TESTS_ENABLED and settings.model_path.is_file()
SAMPLE_CASES = {
    "cattle.jpg": "cattle",
    "multiple_animals.jpg": "multiple",
}

pytestmark = pytest.mark.skipif(
    not MODEL_AVAILABLE,
    reason="Set RUN_REAL_MODEL_TESTS=1 and download the real model to run inference.",
)


@pytest.fixture(scope="module")
def detector():
    model = AnimalDetector(settings)
    model.load()
    return model


@pytest.mark.parametrize(("filename", "case"), SAMPLE_CASES.items())
def test_real_model_samples(detector, filename, case):
    if not (SAMPLES / filename).is_file():
        pytest.skip("Download the licensed cattle samples described in the README.")

    image_bytes = (SAMPLES / filename).read_bytes()
    image = decode_image(
        image_bytes,
        settings.max_image_dimension,
        settings.max_image_pixels,
    )
    result = detector.detect(image)

    # Print measured results for a manual run without claiming accuracy metrics.
    print(
        f"{filename}: detections={result['animalCount']}, "
        f"types={result['animalCountsByType']}, "
        f"processingTimeMs={result['processingTimeMs']}"
    )

    if case == "cattle":
        assert result["animalCountsByType"].get("cow", 0) > 0
    else:
        assert result["animalCount"] >= 2


def test_real_model_on_generated_image_without_animals(detector):
    # This synthetic image is generated locally and has no external image license.
    image = np.full((480, 640, 3), 127, dtype=np.uint8)
    result = detector.detect(image)
    print(
        "generated no-animal image: "
        f"detections={result['animalCount']}, "
        f"processingTimeMs={result['processingTimeMs']}"
    )

    assert result["animalDetected"] is False


def test_real_model_through_http_endpoints():
    if not (SAMPLES / "cattle.jpg").is_file():
        pytest.skip("Download the licensed cattle sample described in the README.")

    with TestClient(app) as client:
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["modelLoaded"] is True

        image_bytes = (SAMPLES / "cattle.jpg").read_bytes()
        response = client.post(
            "/api/v1/detect",
            files={"file": ("cattle.jpg", image_bytes, "image/jpeg")},
        )
        assert response.status_code == 200
        payload = response.json()
        print(
            "real HTTP detection: "
            f"detections={payload['animalCount']}, "
            f"types={payload['animalCountsByType']}, "
            f"processingTimeMs={payload['processingTimeMs']}"
        )
        assert payload["animalCountsByType"].get("cow", 0) > 0

        annotated = client.post(
            "/api/v1/detect/annotated",
            files={"file": ("cattle.jpg", image_bytes, "image/jpeg")},
        )
        assert annotated.status_code == 200
        assert annotated.headers["content-type"] == "image/jpeg"
        assert annotated.content.startswith(b"\xff\xd8")
