"""One in-flight request per worker, including multipart parsing and annotation."""

import hmac
import os

from starlette.datastructures import Headers
from starlette.responses import JSONResponse


class InferenceGate:
    def __init__(self, app, *, secret, max_bytes):
        self.app = app
        self.secret = secret.encode()
        self.max_bytes = max_bytes
        self.busy = False

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.app(scope, receive, send)

        async def reject(status, message):
            response = JSONResponse({"success": False, "message": message}, status)
            await response(scope, receive, send)

        headers = Headers(scope=scope)
        if self.secret:
            supplied = headers.get("x-ai-secret", "").encode()
            if not hmac.compare_digest(supplied, self.secret):
                return await reject(401, "Service authentication required.")
            # Uvicorn enforces the declared length. Reject chunked uploads here.
            if "transfer-encoding" in headers or "content-length" not in headers:
                return await reject(411, "Content-Length required.")
            try:
                length = int(headers["content-length"])
            except ValueError:
                return await reject(400, "Invalid upload length.")
            if not 0 <= length <= self.max_bytes + 65536:
                return await reject(413, "Upload too large.")

        # A single event loop checks and acquires this slot without an await.
        if self.busy:
            return await reject(503, "Inference busy. Retry later.")
        self.busy = True
        try:
            await self.app(scope, receive, send)
        finally:
            self.busy = False


def service_secret():
    secret = os.getenv("AI_SERVICE_SECRET", "")
    if secret or os.getenv("APP_ENV") == "production" or os.getenv("RENDER") == "true":
        if len(secret) < 32 or not secret.isascii() or not secret.isprintable() or secret.strip() != secret:
            raise RuntimeError("Configure a strong AI_SERVICE_SECRET.")
    return secret
