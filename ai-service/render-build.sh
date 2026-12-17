#!/usr/bin/env bash
set -euo pipefail
python -m pip install --no-cache-dir --no-deps --index-url https://download.pytorch.org/whl/cpu torch==2.14.0+cpu torchvision==0.29.0+cpu
python -m pip install --no-cache-dir -r requirements-render.txt
python -m pip check
python -c "import torch, cv2; assert torch.version.cuda is None"
python download_weights.py
