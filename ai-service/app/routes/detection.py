"""Health, JSON detection, and annotated-image endpoints."""

import logging

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from fastapi.responses import Response
from starlette.concurrency import run_in_threadpool

from app.config import SUPPORTED_ANIMAL_CLASSES, settings
from app.schemas.detection import DetectionResponse, HealthResponse
from app.services.detector import InferenceError
from app.utils.image_utils import (
    ImageValidationError,
    annotate_image,
    decode_image,
    encode_jpeg,
)

logger = logging.getLogger(__name__)
router = APIRouter()


async def _read_and_decode(file: UploadFile | None):
    """Read a bounded upload and validate/decode its actual image content."""
    if file is None:
        raise HTTPException(status_code=400, detail="A file field is required.")

    max_bytes = settings.max_file_size_mb * 1024 * 1024
    try:
        contents = await file.read(max_bytes + 1)
    finally:
        await file.close()

    if len(contents) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"Image upload exceeds the {settings.max_file_size_mb} MB limit.",
        )

    try:
        return await run_in_threadpool(
            decode_image,
            contents,
            settings.max_image_dimension,
            settings.max_image_pixels,
        )
    except ImageValidationError as error:
        raise HTTPException(status_code=error.status_code, detail=error.message) from error


def _get_detector(request: Request):
    detector = getattr(request.app.state, "detector", None)
    if detector is None:
        raise HTTPException(
            status_code=503,
            detail="The detection model is not available. Check the service logs.",
        )
    return detector


async def _run_detection(detector, image):
    try:
        return await run_in_threadpool(detector.detect, image)
    except InferenceError as error:
        logger.exception("Animal detection inference failed")
        raise HTTPException(
            status_code=500,
            detail="Animal detection failed.",
        ) from error
    except Exception as error:
        logger.exception("Unexpected animal detection error")
        raise HTTPException(
            status_code=500,
            detail="Animal detection failed.",
        ) from error


@router.get("/health", response_model=HealthResponse)
async def health_check(request: Request) -> HealthResponse:
    """Report service readiness without exposing model-loading details."""
    detector = getattr(request.app.state, "detector", None)
    return HealthResponse(
        success=True,
        service_name="PashuSafe AI Animal Detection Service",
        model_name=settings.model_path.stem,
        model_loaded=detector is not None,
        device=settings.device,
        supported_animal_classes=list(SUPPORTED_ANIMAL_CLASSES),
    )


@router.post("/api/v1/detect", response_model=DetectionResponse)
async def detect_animals(
    request: Request,
    file: UploadFile | None = File(default=None),
) -> DetectionResponse:
    """Run YOLO on one uploaded image and return supported animal detections."""
    image = await _read_and_decode(file)
    result = await _run_detection(_get_detector(request), image)
    return DetectionResponse(**result)


@router.post("/api/v1/detect/annotated")
async def detect_and_annotate(
    request: Request,
    file: UploadFile | None = File(default=None),
) -> Response:
    """Run YOLO and return an in-memory JPEG containing supported detections."""
    image = await _read_and_decode(file)
    result = await _run_detection(_get_detector(request), image)

    try:
        annotated = await run_in_threadpool(
            annotate_image,
            image,
            result["detections"],
        )
        jpeg_bytes = await run_in_threadpool(encode_jpeg, annotated)
    except Exception as error:
        logger.exception("Could not encode the annotated image")
        raise HTTPException(
            status_code=500,
            detail="Could not create the annotated image.",
        ) from error

    return Response(
        content=jpeg_bytes,
        media_type="image/jpeg",
        headers={"Content-Disposition": 'inline; filename="annotated.jpg"'},
    )
