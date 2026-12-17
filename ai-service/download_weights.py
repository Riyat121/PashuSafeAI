import hashlib
import os
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.request import urlopen

DEST = Path(__file__).resolve().parent / "models" / "yolo26n.pt"
SOURCE = "https://github.com/ultralytics/assets/releases/download/v8.4.0/yolo26n.pt"
EXPECTED = "9b09cc8bf347f0fc8a5f7657480587f25db09b34bf33b0652110fb03a8ad4fef"


def fetch():
    DEST.parent.mkdir(exist_ok=True)
    with urlopen(SOURCE, timeout=90) as response:
        if not response.url.startswith("https://"):
            raise RuntimeError("Expected an HTTPS asset")
        data = response.read(10 * 1024 * 1024)
    if hashlib.sha256(data).hexdigest() != EXPECTED:
        raise RuntimeError("Unexpected YOLO26n checksum")
    with NamedTemporaryFile(dir=DEST.parent, delete=False) as staged:
        staged.write(data)
    os.replace(staged.name, DEST)
    print("Verified YOLO26n SHA-256")


if __name__ == "__main__":
    fetch()
