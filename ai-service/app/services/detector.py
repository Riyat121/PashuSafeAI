"""YOLO model loading, inference, and supported-class filtering."""

import logging
import threading
from time import perf_counter
from typing import Any

import numpy as np
from ultralytics import YOLO

from app.config import SUPPORTED_ANIMAL_CLASSES, Settings

logger = logging.getLogger(__name__)


class ModelLoadError(RuntimeError):
    """Raised when the configured pretrained model cannot be loaded."""


class InferenceError(RuntimeError):
    """Raised when the model cannot process an image."""


class AnimalDetector:
    """Load one YOLO model and safely reuse it across API requests."""

    def __init__(self, config: Settings):
        self.config = config
        self.model: YOLO | None = None
        self._inference_lock = threading.Lock()

    @property
    def model_name(self) -> str:
        return self.config.model_path.stem

    def load(self) -> None:
        """Load weights once; fail startup readiness cleanly when unavailable."""
        if not self.config.model_path.is_file():
            raise ModelLoadError(
                f"Model weights were not found at {self.config.model_path}"
            )

        try:
            self.model = YOLO(str(self.config.model_path))
            logger.info("Loaded model %s on configured device %s", self.model_name, self.config.device)
        except Exception as error:
            raise ModelLoadError("Could not load the configured YOLO model") from error

    @staticmethod
    def _class_name(names: Any, class_id: int) -> str | None:
        """Read a model class label from either supported Ultralytics names shape."""
        if isinstance(names, dict):
            name = names.get(class_id)
        elif isinstance(names, (list, tuple)) and 0 <= class_id < len(names):
            name = names[class_id]
        else:
            name = None

        return str(name).strip().lower() if name is not None else None

    def detect(self, image: np.ndarray) -> dict[str, Any]:
        """Run CPU/GPU inference and convert all outputs to ordinary Python values."""
        if self.model is None:
            raise InferenceError("The YOLO model has not been loaded")

        started_at = perf_counter()
        try:
            # Ultralytics models are shared; a lock avoids overlapping mutable inference state.
            with self._inference_lock:
                result = self.model.predict(
                    source=image,
                    imgsz=self.config.image_size,
                    conf=self.config.confidence_threshold,
                    device=self.config.device,
                    verbose=False,
                )[0]

            height, width = image.shape[:2]
            detections: list[dict[str, Any]] = []
            counts: dict[str, int] = {}
            boxes = result.boxes

            if boxes is not None and len(boxes):
                coordinates = boxes.xyxy.detach().cpu().tolist()
                confidences = boxes.conf.detach().cpu().tolist()
                class_ids = boxes.cls.detach().cpu().tolist()

                for box, confidence, raw_class_id in zip(
                    coordinates,
                    confidences,
                    class_ids,
                    strict=True,
                ):
                    animal_type = self._class_name(
                        self.model.names,
                        int(raw_class_id),
                    )
                    if animal_type not in SUPPORTED_ANIMAL_CLASSES:
                        continue

                    x1 = max(0, min(width - 1, int(round(float(box[0])))))
                    y1 = max(0, min(height - 1, int(round(float(box[1])))))
                    x2 = max(0, min(width - 1, int(round(float(box[2])))))
                    y2 = max(0, min(height - 1, int(round(float(box[3])))))
                    detections.append(
                        {
                            "animalType": animal_type,
                            "confidence": float(confidence),
                            "boundingBox": [x1, y1, x2, y2],
                        }
                    )
                    counts[animal_type] = counts.get(animal_type, 0) + 1

            return {
                "success": True,
                "animalDetected": bool(detections),
                "animalCount": len(detections),
                "animalCountsByType": counts,
                "detections": detections,
                "processingTimeMs": round((perf_counter() - started_at) * 1000, 2),
                "imageWidth": int(width),
                "imageHeight": int(height),
                "modelName": self.model_name,
            }
        except Exception as error:
            raise InferenceError("YOLO inference failed") from error
