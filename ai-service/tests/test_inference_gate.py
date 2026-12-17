import asyncio

import pytest
from fastapi.testclient import TestClient

from app.inference_gate import InferenceGate, service_secret


def test_production_requires_secret(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.delenv("AI_SERVICE_SECRET", raising=False)
    with pytest.raises(RuntimeError):
        service_secret()


def test_reject_before_parsing():
    async def never(*args):
        pytest.fail("Request reached inference")

    secret = "x" * 40
    client = TestClient(InferenceGate(never, secret=secret, max_bytes=32))
    for route in ["/api/v1/detect", "/api/v1/detect/annotated"]:
        assert client.post(route).status_code == 401
        assert client.post(route, headers={"X-AI-Secret": "bad"}).status_code == 401
        assert client.post(route, headers={"X-AI-Secret": secret}, content=b"x" * 70000).status_code == 413


def test_slot_released_on_exception():
    async def exercise():
        async def fail(*args):
            raise ValueError("test")
        gate = InferenceGate(fail, secret="", max_bytes=32)
        scope = {"type": "http", "method": "POST", "headers": []}
        with pytest.raises(ValueError):
            await gate(scope, None, None)
        assert not gate.busy
        messages = []
        async def send(msg):
            messages.append(msg)
        gate.busy = True
        await gate(scope, None, send)
        assert messages[0]["status"] == 503
    asyncio.run(exercise())
