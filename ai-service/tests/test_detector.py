"""Fast unit tests for class filtering and JSON-safe detector output."""

import json

import numpy as np

from app.config import Settings
from app.services.detector import AnimalDetector


class FakeTensor:
    def __init__(self, values):
        self.values = values

    def detach(self):
        return self

    def cpu(self):
        return self

    def tolist(self):
        return self.values


class FakeBoxes:
    def __init__(self, coordinates, confidences, classes):
        self.xyxy = FakeTensor(coordinates)
        self.conf = FakeTensor(confidences)
        self.cls = FakeTensor(classes)

    def __len__(self):
        return len(self.xyxy.values)


class FakeModel:
    names = {
        0: "person",
        1: "dog",
        2: "truck",
        3: "cow",
        4: "goat",
    }

    def __init__(self, boxes):
        self.boxes = boxes
        self.call_options = None

    def predict(self, **options):
        self.call_options = options
        return [type("FakeResult", (), {"boxes": self.boxes})()]


def make_detector(boxes) -> tuple[AnimalDetector, FakeModel]:
    detector = AnimalDetector(Settings())
    model = FakeModel(boxes)
    detector.model = model
    return detector, model


def test_filters_unrelated_objects_and_formats_bounding_boxes():
    boxes = FakeBoxes(
        coordinates=[
            [10.2, 11.6, 40.2, 50.1],
            [-4.0, 2.0, 110.0, 90.0],
            [1.0, 2.0, 3.0, 4.0],
            [1.0, 2.0, 3.0, 4.0],
        ],
        confidences=[0.99, 0.91, 0.88, 0.80],
        classes=[0, 1, 2, 3],
    )
    detector, model = make_detector(boxes)
    result = detector.detect(np.zeros((80, 100, 3), dtype=np.uint8))

    assert result["animalDetected"] is True
    assert result["animalCount"] == 2
    assert result["animalCountsByType"] == {"dog": 1, "cow": 1}
    assert result["detections"][0]["animalType"] == "dog"
    assert result["detections"][0]["boundingBox"] == [0, 2, 99, 79]
    assert result["detections"][1]["boundingBox"] == [1, 2, 3, 4]
    assert model.call_options["device"] == "cpu"
    assert model.call_options["imgsz"] == 640
    json.dumps(result)


def test_empty_model_result_has_no_animal_detections():
    detector, _model = make_detector(FakeBoxes([], [], []))
    result = detector.detect(np.zeros((12, 16, 3), dtype=np.uint8))

    assert result["animalDetected"] is False
    assert result["animalCount"] == 0
    assert result["animalCountsByType"] == {}
    assert result["detections"] == []
    assert result["imageWidth"] == 16
    assert result["imageHeight"] == 12


def test_detector_only_accepts_supported_names_from_model_metadata():
    boxes = FakeBoxes(
        coordinates=[[1, 1, 8, 8], [2, 2, 9, 9]],
        confidences=[0.85, 0.92],
        classes=[0, 1],
    )
    detector, model = make_detector(boxes)
    model.names = ["dog", "buffalo"]

    result = detector.detect(np.zeros((10, 10, 3), dtype=np.uint8))

    assert [item["animalType"] for item in result["detections"]] == ["dog"]
