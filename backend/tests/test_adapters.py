import json

import httpx

from app import processing, storage


def test_supabase_storage_requests_and_signed_url(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_test")
    monkeypatch.setenv("SUPABASE_STORAGE_BUCKET", "task-evidence")
    seen = []

    def respond(request):
        seen.append(request)
        assert request.headers["apikey"] == "sb_secret_test"
        assert "authorization" not in request.headers
        if "/sign/" in request.url.path:
            assert json.loads(request.content) == {"expiresIn": 600}
            return httpx.Response(200, json={"signedURL": "/object/sign/task-evidence/task%201/image.png?token=abc"})
        if request.method == "GET":
            return httpx.Response(200, content=b"image-bytes")
        assert request.headers["content-type"] == "image/png"
        assert request.content == b"image-bytes"
        return httpx.Response(200, json={"Key": "stored"})

    client_type = httpx.Client
    monkeypatch.setattr(storage.httpx, "Client", lambda **kwargs: client_type(transport=httpx.MockTransport(respond)))
    storage.put("task 1/image.png", b"image-bytes", "image/png")
    assert storage.get("task 1/image.png") == b"image-bytes"
    assert storage.signed_download("task 1/image.png") == (
        "https://example.supabase.co/storage/v1/object/sign/task-evidence/task%201/image.png?token=abc"
    )
    assert len(seen) == 3


def test_sarvam_adapter_submit_poll_and_transcribe(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    seen = []

    def respond(request):
        seen.append(request)
        assert request.headers["api-subscription-key"] == "test-key"
        if request.url.path.endswith("/extract"):
            assert request.headers["idempotency-key"] == "evidence-1"
            assert b"meter_serial" in request.content
            return httpx.Response(200, json={"job_id": "job-1"})
        if request.url.path.endswith("/status"):
            return httpx.Response(200, json={"status": "completed"})
        if request.url.path.endswith("/results"):
            return httpx.Response(200, json={"result": {"meter_serial": "M-42"}})
        assert request.url.path.endswith("/speech-to-text")
        assert b"saaras:v4" in request.content
        return httpx.Response(200, json={"transcript": "meter serial M-42"})

    client_type = httpx.Client
    monkeypatch.setattr(processing.httpx, "Client", lambda **kwargs: client_type(transport=httpx.MockTransport(respond)))
    from pathlib import Path
    from app.schemas import TaskPackSpec
    pack = TaskPackSpec.model_validate_json((Path(__file__).parents[1] / "packs/synthetic-meter.json").read_text())
    assert processing.vision_submit(b"png-bytes", "image/png", pack, "identity", "evidence-1") == "job-1"
    assert processing.vision_poll("job-1") == ("completed", {"result": {"meter_serial": "M-42"}})
    assert processing.transcribe(b"audio-bytes", "audio/webm", "hi-IN") == ("meter serial M-42", "sarvam-stt")
    assert len(seen) == 4
