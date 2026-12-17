"""Run on an authorized, egress-restricted edge host. Never takes URLs from the API."""
import ipaddress
import os
import re
import time
from urllib.parse import urlsplit

import requests


def configuration(env):
    camera = env["CCTV_ADAPTER_ID"]
    key = env["CCTV_ADAPTER_SECRET"]
    origin = env["CCTV_WEB_ORIGIN"]
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,36}", camera) or len(key) < 32:
        raise ValueError
    if not re.fullmatch(r"https://[a-z0-9.-]+|http://127\.0\.0\.1:[0-9]{2,5}", origin):
        raise ValueError
    source = env["CCTV_RTSP_URL"]
    parsed = urlsplit(source)
    if parsed.scheme != "rtsp" or parsed.fragment or any(c.isspace() for c in source):
        raise ValueError
    host = ipaddress.IPv4Address(parsed.hostname)
    private = ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
    if not any(host in ipaddress.ip_network(net) for net in private):
        raise ValueError
    if f"{host}:{parsed.port or 554}" != env["CCTV_ALLOWED_ENDPOINT"]:
        raise ValueError
    if env.get("CCTV_EGRESS_RESTRICTED") != "yes":
        raise ValueError
    interval = float(env.get("CCTV_INTERVAL_SECONDS", "1.75"))
    if not 1.5 <= interval <= 5:
        raise ValueError
    return source, origin + "/api/v1/cctv/adapter/" + camera + "/frame", key, interval


def main():
    source, target, key, interval = configuration(os.environ)
    # Native video libraries may log a full RTSP URI. Discard diagnostic streams.
    stdout = os.dup(1)
    with os.fdopen(stdout, "w", buffering=1) as status, open(os.devnull, "w") as sink:
        os.dup2(sink.fileno(), 1)
        os.dup2(sink.fileno(), 2)
        os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "rtsp_transport;tcp|protocol_whitelist;rtsp,tcp,rtp"
        import cv2
        client = requests.Session()
        client.trust_env = False
        while True:
            # Reopen after outages. No buffering of an old video sequence during upload.
            capture = cv2.VideoCapture(source, cv2.CAP_FFMPEG, [
                cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 5000, cv2.CAP_PROP_READ_TIMEOUT_MSEC, 5000])
            try:
                ok, image = capture.read()
            finally:
                capture.release()
            if not ok:
                status.write("Feed unavailable. Retrying.\n")
                time.sleep(5)
                continue
            height, width = image.shape[:2]
            scale = min(960 / width, 720 / height, 1)
            frame = cv2.resize(image, (round(width * scale), round(height * scale)))
            ok, jpg = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 78])
            if ok and len(jpg) <= 524288:
                try:
                    response = client.post(target, headers={"X-CCTV-Key": key},
                        files={"file": ("frame.jpg", jpg.tobytes(), "image/jpeg")},
                        timeout=(5, 35), allow_redirects=False)
                    status.write("Frame accepted.\n" if response.status_code == 200 else "Frame rejected.\n")
                    if response.status_code in (401, 403):
                        return
                except requests.RequestException:
                    status.write("Link unavailable. Retrying.\n")
            time.sleep(interval)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        raise SystemExit("Check the approved adapter configuration and camera network.") from None
