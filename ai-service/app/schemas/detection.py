"""Public JSON schemas for detection and service health responses."""

from pydantic import BaseModel, ConfigDict, Field


class DetectionItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    animal_type: str = Field(alias="animalType")
    confidence: float = Field(ge=0.0, le=1.0)
    bounding_box: tuple[int, int, int, int] = Field(alias="boundingBox")


class DetectionResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    success: bool
    animal_detected: bool = Field(alias="animalDetected")
    animal_count: int = Field(alias="animalCount", ge=0)
    animal_counts_by_type: dict[str, int] = Field(alias="animalCountsByType")
    detections: list[DetectionItem]
    processing_time_ms: float = Field(alias="processingTimeMs", ge=0.0)
    image_width: int = Field(alias="imageWidth", gt=0)
    image_height: int = Field(alias="imageHeight", gt=0)
    model_name: str = Field(alias="modelName")


class HealthResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    success: bool
    service_name: str = Field(alias="serviceName")
    model_name: str = Field(alias="modelName")
    model_loaded: bool = Field(alias="modelLoaded")
    device: str
    supported_animal_classes: list[str] = Field(alias="supportedAnimalClasses")
