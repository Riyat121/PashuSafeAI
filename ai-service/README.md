# PashuSafe AI Animal Detection Service

This FastAPI microservice accepts still images, runs the pretrained Ultralytics
YOLO26 nano object detector, and returns detections only for the model's
`cow`, `dog`, `horse`, and `sheep` classes. It does not claim that seeing an
animal means the animal is blocking a road. Video, webcam access, MongoDB,
Node.js integration, and custom training are out of scope for this module.

## Requirements and Python compatibility

- Windows 10/11, 64-bit Python 3.11 or newer (Python 3.12 is supported).
- A normal CPU-capable laptop; a GPU is not required.
- Internet access for package installation and the first model download.

The packages were checked against Python 3.12 before installation. Use the
project-local virtual environment below; do not install these packages into
global Python.

## Create and activate the environment

Open PowerShell in the repository root and run:

```powershell
Set-Location .\ai-service
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python --version
```

If PowerShell blocks activation for this terminal, use the venv executable
directly instead of changing the machine-wide execution policy:

```powershell
.\.venv\Scripts\python.exe --version
```

## Install dependencies

Install the CPU-only PyTorch wheels first. Ultralytics depends on PyTorch; using
the official CPU wheel index avoids installing a GPU-specific build on a
CPU-only development laptop.

```powershell
python -m pip install --upgrade pip
python -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements.txt
```

The requirements include FastAPI, Uvicorn, Ultralytics, OpenCV, NumPy, Pillow,
multipart form parsing, Pydantic, dotenv, pytest, and httpx. Ultralytics itself
depends on the standard OpenCV Python package.

## Download the official pretrained model

The application expects the official **`yolo26n.pt`** nano checkpoint at
`ai-service/models/yolo26n.pt`. From the `ai-service` directory:

```powershell
New-Item -ItemType Directory -Force .\models | Out-Null
Invoke-WebRequest `
  -Uri "https://github.com/ultralytics/assets/releases/download/v8.4.0/yolo26n.pt" `
  -OutFile .\models\yolo26n.pt
Get-FileHash .\models\yolo26n.pt -Algorithm SHA256
```

The official asset's SHA-256 is
`9b09cc8bf347f0fc8a5f7657480587f25db09b34bf33b0652110fb03a8ad4fef`.
Downloaded weight files are ignored by Git; reviewers should fetch their own
copy from the official release.

Copy the settings example if you want to override the defaults:

```powershell
Copy-Item .env.example .env
```

`MODEL_PATH` may be absolute or relative to `ai-service`. Initial settings are:

| Variable | Default | Purpose |
| --- | --- | --- |
| `MODEL_PATH` | `models/yolo26n.pt` | Local pretrained weights |
| `CONFIDENCE_THRESHOLD` | `0.50` | Minimum model confidence |
| `IMAGE_SIZE` | `640` | Inference image size |
| `DEVICE` | `cpu` | Ultralytics inference device |
| `PORT` | `8000` | Documented local service port |
| `MAX_FILE_SIZE_MB` | `10` | Maximum uploaded file size |
| `MAX_IMAGE_DIMENSION` | `10000` | Maximum width or height |
| `MAX_IMAGE_PIXELS` | `40000000` | Maximum decoded pixel count |

## Run the service

From `ai-service/`, with the virtual environment active and model downloaded:

```powershell
python -m app.main
```

This runs Uvicorn using the `PORT` value from `.env` (default `8000`). You can
also run Uvicorn directly with an explicit port:

```powershell
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

If model loading fails, the process logs the reason, the health endpoint
reports `modelLoaded: false`, and detection endpoints return 503. We load
weights once in FastAPI's lifespan, not once per request.

Open interactive Swagger documentation at
[http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

## API usage

### Health

```http
GET http://127.0.0.1:8000/health
```

The response includes the service/model name, `modelLoaded`, device, and
supported animal classes.

### JSON detections

In Postman, choose `POST`, enter
`http://127.0.0.1:8000/api/v1/detect`, then select **Body → form-data**. Add a
key named `file`, change its type to **File**, and choose a JPG/JPEG/PNG image.
The response has detections, class counts, image dimensions, model name, and
inference time. An image without a supported animal returns HTTP 200 with
`animalDetected: false`, `animalCount: 0`, and empty detections/counts.

### Annotated image

Use the same multipart form in Postman with
`POST http://127.0.0.1:8000/api/v1/detect/annotated`. The response body is a
JPEG with boxes and readable class/confidence labels. The service processes
images in memory and does not keep uploaded or annotated footage.

## Tests

From `ai-service/`, run the isolated mocked tests:

```powershell
python -m pytest -v
```

They use a fake detector and cover health, missing/invalid/unsupported/oversize
uploads, response formatting, class filtering, JSON-safe boxes, empty results,
and JPEG annotation. They do not download weights or make a model accuracy
claim.

Real inference tests are separate. The tests generate a plain no-animal image
locally. Download the cited licensed cattle photo and the small official
COCO8 sample archive to provide a single-cow and a two-horse image:

```powershell
New-Item -ItemType Directory -Force .\tests\samples | Out-Null
Invoke-WebRequest `
  -Uri "https://upload.wikimedia.org/wikipedia/commons/8/8c/Cow_%28Fleckvieh_breed%29_Oeschinensee_Slaunger_2009-07-07.jpg" `
  -OutFile .\tests\samples\cattle.jpg
Invoke-WebRequest `
  -Uri "https://github.com/ultralytics/assets/releases/download/v0.0.0/coco8.zip" `
  -OutFile .\tests\samples\coco8.zip
Expand-Archive .\tests\samples\coco8.zip -DestinationPath .\tests\samples\coco8 -Force
Copy-Item `
  .\tests\samples\coco8\coco8\images\val\000000000049.jpg `
  .\tests\samples\multiple_animals.jpg
$env:RUN_REAL_MODEL_TESTS = "1"
python -m pytest -v -s tests\test_real_inference.py
Remove-Item Env:RUN_REAL_MODEL_TESTS
```

The real tests print actual detections and per-image processing times for the
local computer. The single-cow sample is by Kim Hansen (Slaunger), licensed
CC BY-SA 3.0; see the [image page](https://commons.wikimedia.org/wiki/File:Cow_(Fleckvieh_breed)_Oeschinensee_Slaunger_2009-07-07.jpg)
for attribution and full terms. The two-horse image is COCO8 validation image
`000000000049.jpg`; COCO images are licensed CC BY 4.0. See the
[COCO8 documentation](https://docs.ultralytics.com/datasets/detect/coco8/)
and [COCO terms](https://cocodataset.org/#termsofuse). Sample files are
ignored by Git and are not included in the project. No accuracy or latency
figures are assumed by the application.

## Supported classes and limitations

The service reads the class-name map from `model.names` at runtime and filters
to `cow`, `dog`, `horse`, and `sheep`. Other detections, including people,
vehicles, buildings, and unsupported animals, are discarded. In particular,
the COCO-pretrained model does not provide separate supported `buffalo` or
`goat` classes; it may label visually similar animals as a different COCO
class or not detect them. Lighting, distance, occlusion, image quality, and
the training data affect results. A detected animal is not proof of road
obstruction, location, risk, or an active incident.

The pretrained detector is based on the COCO classes. COCO is licensed CC BY
4.0; see the [COCO dataset documentation](https://docs.ultralytics.com/datasets/detect/coco/)
and [COCO terms](https://cocodataset.org/#termsofuse).

## Model licensing and attribution

Ultralytics publishes the package/model under AGPL-3.0 terms with an
Enterprise licensing option. Review the current
[Ultralytics license terms](https://www.ultralytics.com/license) before
redistribution, hosted use, commercial use, or a closed-source deployment.
This project does not grant rights to the model weights or sample imagery.
Attribute Ultralytics and comply with the applicable license.

## Later Node.js communication

In a future module, the Express backend can send an image to this service over
HTTP as multipart form-data and consume the JSON detections. This module is
standalone: it does not call Node.js, MongoDB, or the frontend.
