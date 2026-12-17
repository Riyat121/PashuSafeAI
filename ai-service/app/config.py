"""Environment-backed settings for the detection service."""

import os
from pathlib import Path

from dotenv import load_dotenv
from pydantic import BaseModel, ConfigDict, Field, field_validator

SERVICE_DIR = Path(__file__).resolve().parents[1]

# Read only the AI service's own .env file, never the Node server's environment file.
load_dotenv(SERVICE_DIR / ".env")


class Settings(BaseModel):
    """Validated settings shared by the API, image utilities, and detector."""

    model_config = ConfigDict(extra="ignore")

    model_path: Path = Field(default=SERVICE_DIR / "models" / "yolo26n.pt")
    confidence_threshold: float = Field(default=0.50, ge=0.0, le=1.0)
    image_size: int = Field(default=640, gt=0)
    device: str = "cpu"
    port: int = Field(default=8000, ge=1, le=65535)
    max_file_size_mb: int = Field(default=10, gt=0)
    max_image_dimension: int = Field(default=10000, gt=0)
    max_image_pixels: int = Field(default=40000000, gt=0)

    @field_validator("model_path", mode="before")
    @classmethod
    def resolve_model_path(cls, value: str | Path) -> Path:
        path = Path(value)
        if path.is_absolute():
            return path
        return SERVICE_DIR / path

    @classmethod
    def from_environment(cls) -> "Settings":
        """Create settings from the documented environment variable names."""
        return cls(
            model_path=os.getenv("MODEL_PATH", "models/yolo26n.pt"),
            confidence_threshold=os.getenv("CONFIDENCE_THRESHOLD", "0.50"),
            image_size=os.getenv("IMAGE_SIZE", "640"),
            device=os.getenv("DEVICE", "cpu"),
            port=os.getenv("PORT", "8000"),
            max_file_size_mb=os.getenv("MAX_FILE_SIZE_MB", "10"),
            max_image_dimension=os.getenv("MAX_IMAGE_DIMENSION", "10000"),
            max_image_pixels=os.getenv("MAX_IMAGE_PIXELS", "40000000"),
        )


settings = Settings.from_environment()
SUPPORTED_ANIMAL_CLASSES = ("cow", "dog", "horse", "sheep")
