"""In-memory image validation, decoding, annotation, and JPEG encoding."""

from io import BytesIO

import cv2
import numpy as np
from PIL import Image, UnidentifiedImageError


class ImageValidationError(ValueError):
    """An uploaded image is unsupported, corrupt, or too large to decode safely."""

    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def decode_image(
    image_bytes: bytes,
    max_dimension: int,
    max_pixels: int,
) -> np.ndarray:
    """Check the true image format and dimensions before OpenCV decodes the bytes."""
    if not image_bytes:
        raise ImageValidationError(400, "The uploaded file is empty.")

    try:
        with Image.open(BytesIO(image_bytes)) as image:
            if image.format not in {"JPEG", "PNG"}:
                raise ImageValidationError(
                    415,
                    "Unsupported image format. Upload a JPG, JPEG, or PNG image.",
                )

            width, height = image.size
            if (
                width > max_dimension
                or height > max_dimension
                or width * height > max_pixels
            ):
                raise ImageValidationError(
                    413,
                    "Image dimensions exceed the configured safety limit.",
                )

            image.verify()
    except ImageValidationError:
        raise
    except Image.DecompressionBombError as error:
        raise ImageValidationError(
            413,
            "Image dimensions exceed the configured safety limit.",
        ) from error
    except (UnidentifiedImageError, OSError, ValueError) as error:
        raise ImageValidationError(400, "The uploaded image is invalid or corrupted.") from error

    encoded = np.frombuffer(image_bytes, dtype=np.uint8)
    try:
        decoded = cv2.imdecode(
            encoded,
            cv2.IMREAD_COLOR | cv2.IMREAD_IGNORE_ORIENTATION,
        )
    except cv2.error as error:
        raise ImageValidationError(400, "The uploaded image is invalid or corrupted.") from error
    if decoded is None:
        raise ImageValidationError(400, "The uploaded image is invalid or corrupted.")

    decoded_height, decoded_width = decoded.shape[:2]
    if (
        decoded_width > max_dimension
        or decoded_height > max_dimension
        or decoded_width * decoded_height > max_pixels
    ):
        raise ImageValidationError(
            413,
            "Image dimensions exceed the configured safety limit.",
        )

    return decoded


def annotate_image(
    image: np.ndarray,
    detections: list[dict],
) -> np.ndarray:
    """Draw only supported detections with a high-contrast label."""
    annotated = image.copy()
    font = cv2.FONT_HERSHEY_SIMPLEX
    scale = 0.65
    thickness = 2

    for detection in detections:
        x1, y1, x2, y2 = detection["boundingBox"]
        label = f'{detection["animalType"]} {detection["confidence"]:.0%}'
        cv2.rectangle(annotated, (x1, y1), (x2, y2), (40, 220, 40), 2)

        (text_width, text_height), baseline = cv2.getTextSize(
            label,
            font,
            scale,
            thickness,
        )
        label_top = max(0, y1 - text_height - baseline - 8)
        cv2.rectangle(
            annotated,
            (x1, label_top),
            (min(annotated.shape[1] - 1, x1 + text_width + 8), y1),
            (40, 220, 40),
            thickness=cv2.FILLED,
        )
        cv2.putText(
            annotated,
            label,
            (x1 + 4, max(text_height, y1 - baseline - 4)),
            font,
            scale,
            (0, 0, 0),
            thickness,
            cv2.LINE_AA,
        )

    return annotated


def encode_jpeg(image: np.ndarray) -> bytes:
    """Encode an image in memory so uploaded footage is never saved to disk."""
    success, encoded = cv2.imencode(
        ".jpg",
        image,
        [cv2.IMWRITE_JPEG_QUALITY, 90],
    )
    if not success:
        raise ValueError("OpenCV could not encode the annotated image")
    return encoded.tobytes()
