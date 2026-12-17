"""FastAPI application entry point and one-time model startup."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.config import settings
from app.inference_gate import InferenceGate, service_secret
from app.routes.detection import router
from app.services.detector import AnimalDetector, ModelLoadError

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(application: FastAPI):
    """Load the YOLO weights once and keep the API observable if loading fails."""
    application.state.detector = None
    detector = AnimalDetector(settings)

    try:
        detector.load()
    except ModelLoadError:
        logger.exception("Animal detection model failed to load")
    else:
        application.state.detector = detector

    yield


app = FastAPI(
    title="PashuSafe AI Animal Detection",
    description=(
        "Image-based detection for supported animal classes. "
        "A detection does not prove that an animal is obstructing a road."
    ),
    version="1.0.0",
    lifespan=lifespan,
)
app.add_middleware(InferenceGate, secret=service_secret(), max_bytes=settings.max_file_size_mb * 1024**2)
app.include_router(router)


@app.get("/ready")
async def ready(request: Request):
    if getattr(request.app.state, "detector", None) is None:
        raise HTTPException(status_code=503, detail="Model unavailable.")
    return {"ready": True}


@app.exception_handler(HTTPException)
async def handle_http_error(_request: Request, error: HTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=error.status_code,
        content={"success": False, "message": error.detail},
        headers=error.headers,
    )


@app.exception_handler(RequestValidationError)
async def handle_request_validation_error(
    _request: Request,
    error: RequestValidationError,
) -> JSONResponse:
    logger.info("Request validation failed")
    return JSONResponse(
        status_code=422,
        content={"success": False, "message": "Request validation failed."},
    )


@app.exception_handler(Exception)
async def handle_unexpected_error(_request: Request, error: Exception) -> JSONResponse:
    logger.error(
        "Unhandled API error",
        exc_info=(type(error), error, error.__traceback__),
    )
    return JSONResponse(
        status_code=500,
        content={"success": False, "message": "Internal server error."},
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host="127.0.0.1",
        port=settings.port,
        reload=True,
    )
