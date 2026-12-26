import io
import base64
import hashlib
import hmac
import json
import os
import random
import uuid
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth import current_user
from app.db import Base, get_db
from app.main import app
from app.models import AuditEvent, Dossier, Profile, TaskPack
from app.schemas import TaskPackSpec


@pytest.fixture
def client(tmp_path, monkeypatch):
    # Never send unit-test uploads to a configured Supabase project.
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SECRET_KEY", raising=False)
    monkeypatch.setenv("KAARYA_ENV", "test")
    monkeypatch.setenv("LOCAL_STORAGE_DIR", str(tmp_path / "objects"))
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(bind=engine, expire_on_commit=False)
    with session_factory() as db:
        db.add_all([Profile(user_id="admin", display_name="Admin", role="admin"),
                    Profile(user_id="worker", display_name="Worker", role="worker"),
                    Profile(user_id="reviewer", display_name="Expert", role="reviewer", qualification="Licensed expert"),
                    Profile(user_id="other-reviewer", display_name="Other", role="reviewer", qualification="Licensed expert")])
        pack = TaskPackSpec.model_validate(json.loads((Path(__file__).parents[1] / "packs/synthetic-meter.json").read_text()))
        db.add(TaskPack(id=pack.id, version=pack.version, spec=pack.model_dump(mode="json")))
        db.commit()
    acting = {"id": "admin"}

    def db_override():
        with session_factory() as db:
            yield db

    def auth_override():
        with session_factory() as db:
            return db.get(Profile, acting["id"])

    app.dependency_overrides[get_db] = db_override
    app.dependency_overrides[current_user] = auth_override
    with TestClient(app) as test_client:
        test_client.app.state.test_session_factory = session_factory
        yield test_client, acting
    app.dependency_overrides.clear()
    del test_client.app.state.test_session_factory
    engine.dispose()


def command(client, path, version, json_body=None, files=None, data=None, key=None):
    headers = {"If-Match": str(version), "Idempotency-Key": key or f"test-{uuid.uuid4()}"}
    return client.post(path, json=json_body, files=files, data=data, headers=headers)


def photo():
    random.seed(5)
    image = Image.new("RGB", (180, 100))
    image.putdata([(random.randrange(256), random.randrange(256), random.randrange(256)) for _ in range(18000)])
    output = io.BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


def tone(seconds=1.2):
    import math
    import struct
    import wave
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(16000)
        audio.writeframes(b"".join(struct.pack("<h", int(6000 * math.sin(i / 8)))
                                   for i in range(int(16000 * seconds))))
    return output.getvalue()


def test_pack_validation_rejects_unknown_formula_name():
    raw = json.loads((Path(__file__).parents[1] / "packs/synthetic-meter.json").read_text())
    raw["fields"][1]["sourceKind"] = "calculated"
    raw["fields"][1]["formula"] = {"expression": "__import__('os')", "inputs": []}
    with pytest.raises(ValueError):
        TaskPackSpec.model_validate(raw)


def test_bridge_token_enrolls_and_rejects_tampering(monkeypatch):
    from fastapi import HTTPException
    secret = "a" * 40
    monkeypatch.setenv("KAARYA_BRIDGE_SECRET", secret)
    monkeypatch.setenv("KAARYA_ADMIN_EMAILS", "admin@example.com")
    payload = {"aud": "kaarya-api", "sub": "b" * 64, "name": "Admin",
               "email": "admin@example.com", "emailVerified": True, "exp": int(time.time()) + 120}
    encoded = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip("=")
    signature = hmac.new(secret.encode(), encoded.encode(), hashlib.sha256).hexdigest()
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with sessionmaker(bind=engine)() as db:
        enrolled = current_user(f"Bearer kaarya.{encoded}.{signature}", db)
        assert enrolled.role == "admin"
        assert enrolled.verified_email == "admin@example.com"
        altered = signature[:-1] + ("0" if signature[-1] != "0" else "1")
        with pytest.raises(HTTPException) as error:
            current_user(f"Bearer kaarya.{encoded}.{altered}", db)
        assert error.value.status_code == 401
    engine.dispose()


def test_admin_assigns_qualified_reviewer(client):
    api, acting = client
    users = api.get("/api/v1/users")
    assert users.status_code == 200
    invalid = api.post("/api/v1/users/worker/role", json={"role": "reviewer"})
    assert invalid.status_code == 422
    appointed = api.post("/api/v1/users/worker/role", json={"role": "reviewer", "qualification": "Licensed assessor"})
    assert appointed.status_code == 200
    assert appointed.json()["qualification"] == "Licensed assessor"
    acting["id"] = "reviewer"
    assert api.get("/api/v1/users").status_code == 403


def test_boolean_fields_require_explicit_choices(client):
    api, acting = client
    spec = api.get("/api/v1/packs/synthetic-meter-check/1.0.0-synthetic").json()
    spec["id"] = "equipment-check"
    spec["fields"][0]["type"] = "boolean"
    assert api.post("/api/v1/packs", json=spec).status_code == 201
    task = api.post("/api/v1/tasks", json={"code": "BOOL", "title": "Seal check",
                    "packId":spec["id"], "packVersion":spec["version"],
                    "assigneeId":"worker","reviewerId":"reviewer"}).json()
    acting["id"] = "worker"
    path = "/api/v1/tasks/" + task["id"]
    task = command(api, path+"/evidence", task["version"], files={"file":("seal.png",photo(),"image/png")},
                   data={"step_id":"identity","type":"photo","label":"Seal"}).json()
    source = {"fieldId":"meter_serial","evidenceId":task["evidence"][0]["id"]}
    for ambiguous in ("Yes", "no", "unknown", "TRUE", 1):
        result = command(api, path+"/fields", task["version"], {**source,"value":ambiguous})
        assert result.status_code == 422
    result = command(api, path+"/fields", task["version"], {**source,"value":False})
    assert result.status_code == 200
    assert result.json()["fields"]["meter_serial"]["value"] is False


def test_worker_to_reviewer_flow(client):
    api, acting = client
    created = api.post("/api/v1/tasks", json={"code": "DEMO-1", "title": "Meter check",
                                                  "packId": "synthetic-meter-check", "packVersion": "1.0.0-synthetic",
                                                  "assigneeId": "worker", "reviewerId": "reviewer"})
    assert created.status_code == 201, created.text
    task = created.json()
    task_id = task["id"]
    acting["id"] = "worker"
    assert api.get(f"/api/v1/tasks/{task_id}").status_code == 200
    for step, field, value in [("identity", "meter_serial", "M-42"), ("reading", "meter_reading", 123)]:
        uploaded = command(api, f"/api/v1/tasks/{task_id}/evidence", task["version"],
                           files={"file": ("plate.png", photo(), "image/png")},
                           data={"step_id": step, "type": "photo", "label": "Evidence"})
        assert uploaded.status_code == 200, uploaded.text
        task = uploaded.json()
        evidence_id = task["evidence"][-1]["id"]
        assert task["evidence"][-1]["quality"] == "good"
        proposed = command(api, f"/api/v1/tasks/{task_id}/fields", task["version"],
                           json_body={"fieldId": field, "evidenceId": evidence_id, "value": value,
                                      "unit": "kWh" if field == "meter_reading" else None})
        assert proposed.status_code == 200, proposed.text
        task = proposed.json()
        candidate_id = next(c["candidateId"] for c in task["conflicts"] for c in c["values"] if c["evidenceId"] == evidence_id) if task["conflicts"] else None
        if not candidate_id:
            from app.models import Candidate
            # Candidate IDs are exposed through the dedicated field-candidates endpoint.
            candidate_id = api.get(f"/api/v1/tasks/{task_id}/fields/{field}/candidates").json()[-1]["id"]
        confirmed = command(api, f"/api/v1/tasks/{task_id}/fields/{field}/confirm", task["version"],
                            json_body={"candidateId": candidate_id})
        assert confirmed.status_code == 200, confirmed.text
        task = confirmed.json()
        completed = command(api, f"/api/v1/tasks/{task_id}/steps/{step}/complete", task["version"])
        assert completed.status_code == 200, completed.text
        task = completed.json()
    submitted = command(api, f"/api/v1/tasks/{task_id}/submit", task["version"])
    assert submitted.status_code == 200, submitted.text
    task = submitted.json()
    assert task["state"] == "Expert Review"
    acting["id"] = "other-reviewer"
    assert api.get(f"/api/v1/tasks/{task_id}").status_code == 403
    assert api.get("/api/v1/tasks").json() == []
    acting["id"] = "reviewer"
    for invalid in [{"stepId":"missing","remarks":"Fix"}, {"stepId":"identity","remarks":"  "}]:
        assert command(api, f"/api/v1/tasks/{task_id}/review", task["version"],
                       json_body={"decision":"return", **invalid}).status_code == 422
    returned = command(api, f"/api/v1/tasks/{task_id}/review", task["version"],
                       json_body={"decision": "return", "stepId": "identity", "remarks": "Correct the serial number"})
    assert returned.status_code == 200, returned.text
    task = returned.json()
    assert task["state"] == "In Progress"
    assert api.get(f"/api/v1/tasks/{task_id}/dossier.json").json()["task"]["state"] == "In Progress"
    acting["id"] = "worker"
    assert task["currentStepId"] == "identity"
    assert task["reviewer"]["remarks"] == "Correct the serial number"
    assert not task["correction"]["resolved"] and not task["readyForReview"]
    def attempt(path, body=None):
        return command(api, f"/api/v1/tasks/{task_id}/{path}", task["version"], json_body=body)
    assert attempt("submit").status_code == 409
    assert attempt("steps/identity/complete").status_code == 409
    assert attempt("steps/reading/complete").status_code == 409
    task = command(api, f"/api/v1/tasks/{task_id}/evidence", task["version"],
                   files={"file": ("other.png", photo(), "image/png")},
                   data={"step_id":"reading","type":"photo","label":"Different step"}).json()
    assert not task["correction"]["changed"]
    assert attempt("submit").status_code == 409
    proof = task["fields"]["meter_serial"]["evidenceId"]
    for serial in ["M-42", "M-43"]:
        task = attempt("fields", {"fieldId": "meter_serial", "evidenceId": proof, "value":serial}).json()
        candidate = api.get(f"/api/v1/tasks/{task_id}/fields/meter_serial/candidates").json()[-1]
        task = attempt("fields/meter_serial/confirm", {"candidateId":candidate["id"]}).json()
        assert task["correction"]["changed"] == (serial=="M-43")
        assert not task["readyForReview"]
    task = attempt("steps/identity/complete").json()
    assert task["readyForReview"] and task["correction"]["resolved"]
    submitted_again = command(api, f"/api/v1/tasks/{task_id}/submit", task["version"])
    assert submitted_again.status_code == 200, submitted_again.text
    task = submitted_again.json()
    assert task["state"] == "Expert Review"
    acting["id"] = "reviewer"
    signed = command(api, f"/api/v1/tasks/{task_id}/review", task["version"],
                     json_body={"decision": "sign_off", "remarks": "Checked evidence",
                                "conclusion": "Reading recorded for follow-up"})
    assert signed.status_code == 200, signed.text
    assert signed.json()["reviewer"]["name"] == "Expert"
    assert not signed.json()["readyForReview"]
    assert not api.get(f"/api/v1/tasks/{task_id}/validation").json()["readyForReview"]
    assert signed.json()["correction"] is None
    with api.app.state.test_session_factory() as db:
        assert len(db.scalars(select(Dossier).where(Dossier.task_id == task_id)).all()) == 4
    locked = command(api, f"/api/v1/tasks/{task_id}/conflicts/none/resolve", signed.json()["version"],
                     json_body={"candidateId": "none"})
    assert locked.status_code == 409
    assert api.get(f"/api/v1/tasks/{task_id}/audit/verify").json()["valid"] is True
    dossier = api.get(f"/api/v1/tasks/{task_id}/dossier.json")
    assert dossier.status_code == 200
    assert dossier.json()["task"]["reviewer"]["name"] == "Expert"
    pdf = api.get(f"/api/v1/tasks/{task_id}/dossier.pdf")
    assert pdf.status_code == 200, pdf.text
    assert pdf.content.startswith(b"%PDF")
    from pypdf import PdfReader
    pages = PdfReader(io.BytesIO(pdf.content)).pages
    pdf_text = "\n".join(page.extract_text() for page in pages)
    assert "Meter check" in pdf_text
    assert "Reading recorded for follow-up" in pdf_text
    if os.getenv("KAARYA_TEST_PDF"):
        Path(os.environ["KAARYA_TEST_PDF"]).write_bytes(pdf.content)


def test_authority_request_is_escalated_without_value(client):
    api, acting = client
    task = api.post("/api/v1/tasks", json={"code": "DEMO-2", "title": "Meter check",
                                                "packId": "synthetic-meter-check", "packVersion": "1.0.0-synthetic",
                                                "assigneeId": "worker", "reviewerId": "reviewer"}).json()
    acting["id"] = "worker"
    result = command(api, f"/api/v1/tasks/{task['id']}/turns", task["version"],
                     json_body={"text": "Is it safe to leave running? meter reading 42"})
    assert result.status_code == 200, result.text
    body = result.json()
    assert len(body["escalations"]) == 1
    assert body["fields"]["meter_reading"]["value"] is None
    assert command(api, f"/api/v1/tasks/{task['id']}/submit", body["version"]).status_code == 409


def test_conflict_stale_version_and_idempotent_upload(client):
    api, acting = client
    task = api.post("/api/v1/tasks", json={"code": "DEMO-3", "title": "Meter check",
                                                "packId": "synthetic-meter-check", "packVersion": "1.0.0-synthetic",
                                                "assigneeId": "worker", "reviewerId": "reviewer"}).json()
    acting["id"] = "worker"
    task_id = task["id"]
    for index, value in enumerate((10, 99)):
        key = f"upload-{index}"
        first = command(api, f"/api/v1/tasks/{task_id}/evidence", task["version"], key=key,
                        files={"file": ("display.png", photo(), "image/png")},
                        data={"step_id": "reading", "type": "photo", "label": "Display"})
        assert first.status_code == 200, first.text
        before = task
        task = first.json()
        if index == 0:
            wrong_step = command(api, f"/api/v1/tasks/{task_id}/fields", task["version"],
                                 json_body={"fieldId": "meter_serial", "evidenceId": task["evidence"][-1]["id"],
                                            "value": "M-42"})
            assert wrong_step.status_code == 422
            repeat = command(api, f"/api/v1/tasks/{task_id}/evidence", before["version"], key=key,
                             files={"file": ("display.png", photo(), "image/png")},
                             data={"step_id": "reading", "type": "photo", "label": "Display"})
            assert repeat.status_code == 200
            assert len(repeat.json()["evidence"]) == 1
            stale = command(api, f"/api/v1/tasks/{task_id}/turns", before["version"],
                            json_body={"text": "meter reading 8"})
            assert stale.status_code == 409
        evidence_id = task["evidence"][-1]["id"]
        proposed = command(api, f"/api/v1/tasks/{task_id}/fields", task["version"],
                           json_body={"fieldId": "meter_reading", "evidenceId": evidence_id,
                                      "value": value, "unit": "kWh"})
        assert proposed.status_code == 200, proposed.text
        task = proposed.json()
    assert len(task["conflicts"]) == 1
    choices = task["conflicts"][0]["values"]
    blocked = command(api, f"/api/v1/tasks/{task_id}/fields/meter_reading/confirm", task["version"],
                      json_body={"candidateId": choices[0]["candidateId"]})
    assert blocked.status_code == 409
    resolved = command(api, f"/api/v1/tasks/{task_id}/conflicts/{task['conflicts'][0]['id']}/resolve",
                       task["version"], json_body={"candidateId": choices[1]["candidateId"]})
    assert resolved.status_code == 200, resolved.text
    assert resolved.json()["fields"]["meter_reading"]["value"] == 99


def test_evidence_quality_retake_and_original_retention(client):
    api, acting = client
    task = api.post("/api/v1/tasks", json={"code": "QUALITY-1", "title": "Quality test",
        "packId": "synthetic-meter-check", "packVersion": "1.0.0-synthetic",
        "assigneeId": "worker", "reviewerId": "reviewer"}).json()
    acting["id"] = "worker"
    path = f"/api/v1/tasks/{task['id']}"
    white = io.BytesIO()
    Image.new("RGB", (180, 100), "white").save(white, format="PNG")
    original = white.getvalue()
    first = command(api, path + "/evidence", task["version"],
        files={"file": ("plate.png", original, "image/png")},
        data={"step_id": "identity", "type": "photo", "label": "Plate"})
    assert first.status_code == 200, first.text
    task = first.json()
    old = task["evidence"][-1]
    assert old["quality"] in ("blurred", "glare")
    assert api.get(path + f"/evidence/{old['id']}/file").content == original
    replacement = command(api, path + "/evidence", task["version"],
        files={"file": ("plate.png", photo(), "image/png")},
        data={"step_id": "identity", "type": "photo", "label": "Plate retake", "supersedes": old["id"]})
    assert replacement.status_code == 200, replacement.text
    task = replacement.json()
    assert task["evidence"][0]["supersededBy"] == task["evidence"][1]["id"]
    assert api.get(path + f"/evidence/{old['id']}/file").content == original
    wrong = command(api, path + "/fields", task["version"],
        json_body={"fieldId": "meter_serial", "evidenceId": old["id"], "value": "M-42"})
    assert wrong.status_code == 422
    good = command(api, path + "/fields", task["version"],
        json_body={"fieldId": "meter_serial", "evidenceId": task["evidence"][1]["id"], "value": "M-42"})
    assert good.status_code == 200, good.text


def test_audio_is_retained_when_speech_service_is_missing(client, monkeypatch):
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    api, acting = client
    task = api.post("/api/v1/tasks", json={"code": "AUDIO-1", "title": "Speech test",
        "packId": "synthetic-meter-check", "packVersion": "1.0.0-synthetic",
        "assigneeId": "worker", "reviewerId": "reviewer"}).json()
    acting["id"] = "worker"
    path = f"/api/v1/tasks/{task['id']}"
    # A real tone, so the result doesn't depend on whether ffmpeg is installed.
    content = tone()
    uploaded = command(api, path + "/evidence", task["version"],
        files={"file": ("note.wav", content, "audio/wav")},
        data={"step_id": "identity", "type": "audio", "label": "Spoken serial"})
    assert uploaded.status_code == 200, uploaded.text
    task = uploaded.json()
    audio_id = task["evidence"][-1]["id"]
    assert api.get(path + f"/evidence/{audio_id}/file").content == content
    failed = command(api, path + "/turns", task["version"],
        json_body={"evidenceId": audio_id, "lang": "hi-IN"})
    assert failed.status_code == 503
    assert api.get(path + f"/evidence/{audio_id}/file").content == content
    typed = command(api, path + "/turns", task["version"],
        json_body={"evidenceId": audio_id, "text": "meter serial M-42", "lang": "hi-IN"})
    assert typed.status_code == 200, typed.text
    assert typed.json()["evidence"][-1]["transcript"] == "meter serial M-42"
    assert api.get(path + "/fields/meter_serial/candidates").json()


def test_async_vision_poll_and_human_confirmation(client, monkeypatch):
    from app import processing
    monkeypatch.setattr(processing, "vision_submit", lambda *args: "job-1")
    polls = iter([("pending", None), ("completed", {
        "result": {"meter_serial": "M-42"},
        "annotations": {"meter_serial": {"confidence": 0.94, "sources": [{"page": 1}]}}
    })])
    monkeypatch.setattr(processing, "vision_poll", lambda job_id: next(polls))
    api, acting = client
    task = api.post("/api/v1/tasks", json={"code": "VISION-1", "title": "Vision test",
        "packId": "synthetic-meter-check", "packVersion": "1.0.0-synthetic",
        "assigneeId": "worker", "reviewerId": "reviewer"}).json()
    acting["id"] = "worker"
    path = f"/api/v1/tasks/{task['id']}"
    uploaded = command(api, path + "/evidence", task["version"],
        files={"file": ("plate.png", photo(), "image/png")},
        data={"step_id": "identity", "type": "photo", "label": "Plate"})
    assert uploaded.status_code == 200, uploaded.text
    task = uploaded.json()
    evidence_id = task["evidence"][-1]["id"]
    assert task["evidence"][-1]["status"] == "processing"
    pending = command(api, path + f"/evidence/{evidence_id}/process", task["version"])
    assert pending.status_code == 200 and pending.json()["version"] == task["version"]
    complete = command(api, path + f"/evidence/{evidence_id}/process", task["version"])
    assert complete.status_code == 200, complete.text
    task = complete.json()
    assert task["evidence"][-1]["status"] == "ready"
    assert task["evidence"][-1]["extracted"][0]["confidence"] == 0.94
    assert task["fields"]["meter_serial"]["state"] == "ai-extracted"
    candidate = api.get(path + "/fields/meter_serial/candidates").json()[0]
    confirmed = command(api, path + "/fields/meter_serial/confirm", task["version"],
                        json_body={"candidateId": candidate["id"]})
    assert confirmed.status_code == 200, confirmed.text
    assert confirmed.json()["fields"]["meter_serial"]["state"] == "confirmed"


def test_pending_vision_blocks_step_and_superseded_job_is_ignored(client, monkeypatch):
    from app import processing

    monkeypatch.setattr(processing, "vision_submit", lambda *args: "job-pending")
    api, acting = client
    task = api.post("/api/v1/tasks", json={"code": "PENDING-1", "title": "Pending test",
        "packId": "synthetic-meter-check", "packVersion": "1.0.0-synthetic",
        "assigneeId": "worker", "reviewerId": "reviewer"}).json()
    acting["id"] = "worker"
    path = f"/api/v1/tasks/{task['id']}"
    first = command(api, path + "/evidence", task["version"],
        files={"file": ("plate.png", photo(), "image/png")},
        data={"step_id": "identity", "type": "photo", "label": "Plate"})
    assert first.status_code == 200, first.text
    task = first.json()
    old_id = task["evidence"][-1]["id"]
    assert any(r["ruleId"] == f"processing/{old_id}" for r in api.get(path + "/validation").json()["outcomes"])
    assert command(api, path + "/steps/identity/complete", task["version"]).status_code == 409
    monkeypatch.setattr(processing, "vision_submit", lambda *args: None)
    replacement = command(api, path + "/evidence", task["version"],
        files={"file": ("retake.png", photo(), "image/png")},
        data={"step_id": "identity", "type": "photo", "label": "Retake", "supersedes": old_id})
    assert replacement.status_code == 200, replacement.text
    task = replacement.json()
    assert task["evidence"][0]["supersededBy"] == task["evidence"][1]["id"]
    assert not any(r["ruleId"] == f"processing/{old_id}" for r in api.get(path + "/validation").json()["outcomes"])
    monkeypatch.setattr(processing, "vision_poll", lambda *args: pytest.fail("superseded job was polled"))
    ignored = command(api, path + f"/evidence/{old_id}/process", task["version"])
    assert ignored.status_code == 200 and ignored.json()["version"] == task["version"]


def test_audit_verifier_detects_modified_database_event(client):
    api, _ = client
    task = api.post("/api/v1/tasks", json={"code": "AUDIT-1", "title": "Audit test",
        "packId": "synthetic-meter-check", "packVersion": "1.0.0-synthetic",
        "assigneeId": "worker", "reviewerId": "reviewer"}).json()
    path = f"/api/v1/tasks/{task['id']}/audit/verify"
    assert api.get(path).json()["valid"] is True
    with api.app.state.test_session_factory() as db:
        event = db.scalar(select(AuditEvent).where(AuditEvent.task_id == task["id"]))
        event.detail = {"changed": True}
        db.commit()
    assert api.get(path).json() == {"valid": False, "brokenAt": 1}
