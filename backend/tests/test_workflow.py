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
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth import current_user
from app.db import Base, get_db
from app.main import app
from app.models import Profile, TaskPack
from app.schemas import TaskPackSpec


@pytest.fixture
def client(tmp_path, monkeypatch):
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
        yield test_client, acting
    app.dependency_overrides.clear()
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
    signed = command(api, f"/api/v1/tasks/{task_id}/review", task["version"],
                     json_body={"decision": "sign_off", "remarks": "Checked evidence",
                                "conclusion": "Reading recorded for follow-up"})
    assert signed.status_code == 200, signed.text
    assert signed.json()["reviewer"]["name"] == "Expert"
    assert api.get(f"/api/v1/tasks/{task_id}/audit/verify").json()["valid"] is True
    dossier = api.get(f"/api/v1/tasks/{task_id}/dossier.json")
    assert dossier.status_code == 200
    assert dossier.json()["task"]["reviewer"]["name"] == "Expert"
    pdf = api.get(f"/api/v1/tasks/{task_id}/dossier.pdf")
    assert pdf.status_code == 200, pdf.text
    assert pdf.content.startswith(b"%PDF")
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
