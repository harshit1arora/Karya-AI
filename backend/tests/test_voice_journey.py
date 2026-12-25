"""Worker-to-reviewer journey with Mira and Arin, Sarvam mocked end to end."""
import json

import httpx
import pytest

from app import processing, voice
from tests.test_workflow import client, command, photo, tone  # noqa: F401  (fixture)


def sarvam(monkeypatch, chat_reply, transcripts):
    """Mock Sarvam STT and chat. Returns the list of requests made."""
    seen = []
    queue = list(transcripts)

    def respond(request):
        seen.append(request)
        assert request.headers["api-subscription-key"] == "test-key"
        if request.url.path.endswith("/speech-to-text"):
            return httpx.Response(200, json={"transcript": queue.pop(0)})
        assert request.url.path == "/v2/chat/completions"
        body = json.loads(request.content)
        assert body["model"] == "sarvam-105b-conversations"
        reply = chat_reply(body) if callable(chat_reply) else chat_reply
        return httpx.Response(200, json={"choices": [{"message": {"role": "assistant", "content": reply}}]})

    client_type = httpx.Client
    mocked = lambda **kwargs: client_type(transport=httpx.MockTransport(respond))  # noqa: E731
    monkeypatch.setattr(processing.httpx, "Client", mocked)
    monkeypatch.setattr(voice.httpx, "Client", mocked)
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    return seen


def latest_reply(task):
    return [m for m in task["messages"] if m["role"] == "copilot"][-1]


def test_spoken_journey_from_assignment_to_sign_off(client, monkeypatch):
    api, acting = client
    replies = iter([
        "Maine meter serial M-42 suna. Kripya photo se milakar confirm kijiye.",
        "I heard the meter reading 4521 kWh. Please check it against the display photo.",
        "I heard meter serial M-43. Please confirm it against the plate photo.",
    ])
    seen = sarvam(monkeypatch, lambda body: next(replies),
                  ["meter serial M-42", "meter reading 4521", "meter serial M-43"])

    # Admin assigns the task; the worker's poll sees it.
    task = api.post("/api/v1/tasks", json={"code": "VOICE-1", "title": "Voice journey",
        "packId": "synthetic-meter-check", "packVersion": "1.0.0-synthetic",
        "assigneeId": "worker", "reviewerId": "reviewer"}).json()
    acting["id"] = "worker"
    versions = api.get("/api/v1/tasks/versions").json()
    assert versions == [{"id": task["id"], "version": task["version"], "state": "Assigned",
                         "updatedAt": versions[0]["updatedAt"]}]
    path = f"/api/v1/tasks/{task['id']}"

    def speak(step_id, label, character, lang):
        nonlocal task
        uploaded = command(api, path + "/evidence", task["version"],
                           files={"file": ("note.wav", tone(), "audio/wav")},
                           data={"step_id": step_id, "type": "audio", "label": label})
        assert uploaded.status_code == 200, uploaded.text
        task = uploaded.json()
        audio = task["evidence"][-1]
        assert audio["quality"] in ("good", "unchecked"), audio
        response = command(api, path + "/turns", task["version"],
                           json_body={"evidenceId": audio["id"], "lang": lang, "character": character})
        assert response.status_code == 200, response.text
        task = response.json()
        return latest_reply(task)

    def confirm(field_id):
        nonlocal task
        candidate = api.get(path + f"/fields/{field_id}/candidates").json()[-1]
        confirmed = command(api, path + f"/fields/{field_id}/confirm", task["version"],
                            {"candidateId": candidate["id"]})
        assert confirmed.status_code == 200, confirmed.text
        task = confirmed.json()

    def photograph(step_id, label):
        nonlocal task
        uploaded = command(api, path + "/evidence", task["version"],
                           files={"file": (f"{step_id}.png", photo(), "image/png")},
                           data={"step_id": step_id, "type": "photo", "label": label})
        assert uploaded.status_code == 200, uploaded.text
        task = uploaded.json()

    def complete(step_id):
        nonlocal task
        response = command(api, path + f"/steps/{step_id}/complete", task["version"])
        assert response.status_code == 200, response.text
        task = response.json()

    # Step 1: Mira, in Hinglish, reads the serial back for confirmation.
    photograph("identity", "Meter plate")
    reply = speak("identity", "Spoken serial", "Mira", "hi-IN")
    assert reply["kind"] == "confirmation"
    assert "M-42" in reply["text"]
    assert reply["meta"]["character"] == "Mira"
    assert reply["meta"]["replyService"] == "sarvam-105b-conversations"
    assert task["fields"]["meter_serial"]["state"] == "ai-extracted"   # nothing saved without the worker
    confirm("meter_serial")
    complete("identity")

    # Step 2: Arin in English.
    photograph("reading", "Display")
    reply = speak("reading", "Spoken reading", "Arin", "en-IN")
    assert "4521" in reply["text"] and reply["meta"]["character"] == "Arin"
    confirm("meter_reading")
    complete("reading")

    submitted = command(api, path + "/submit", task["version"])
    assert submitted.status_code == 200, submitted.text
    task = submitted.json()
    assert task["state"] == "Expert Review"

    # Reviewer's poll sees the new version and returns the serial step.
    acting["id"] = "reviewer"
    assert api.get("/api/v1/tasks/versions").json()[0]["version"] == task["version"]
    task = command(api, path + "/review", task["version"],
                   {"decision": "return", "remarks": "Re-read the serial", "stepId": "identity"}).json()
    assert task["state"] == "In Progress"

    # Worker corrects it by voice and resubmits.
    acting["id"] = "worker"
    task = api.get(path).json()
    reply = speak("identity", "Corrected serial", "Mira", "en-IN")
    assert "M-43" in reply["text"]
    # The new reading disagrees with the earlier one, so the worker must pick a source.
    conflict = next(c for c in task["conflicts"] if not c["resolved"])
    chosen = next(v for v in conflict["values"] if v["value"] == "M-43")
    resolved = command(api, path + f"/conflicts/{conflict['id']}/resolve", task["version"],
                       {"candidateId": chosen["candidateId"]})
    assert resolved.status_code == 200, resolved.text
    task = resolved.json()
    complete("identity")
    task = command(api, path + "/submit", task["version"]).json()
    assert task["state"] == "Expert Review"

    acting["id"] = "reviewer"
    signed = command(api, path + "/review", task["version"],
                     {"decision": "sign_off", "remarks": "Evidence matches", "conclusion": "Documented reading"})
    assert signed.status_code == 200, signed.text
    task = signed.json()
    assert task["state"] == "Reviewed"
    dossier = api.get(path + "/dossier.json").json()
    assert dossier["task"]["fields"]["meter_serial"]["value"] == "M-43"
    assert api.get(path + "/dossier.pdf").headers["content-type"] == "application/pdf"
    assert api.get(path + "/audit/verify").json()["valid"] is True
    assert sum(r.url.path.endswith("/speech-to-text") for r in seen) == 3
    assert sum(r.url.path.endswith("/chat/completions") for r in seen) == 3


@pytest.mark.parametrize("bad_reply", [
    "Your meter reading 4521 kWh is correct and safe.",       # a decision the companion may not make
    "I heard 4521 kWh, but it should really be 4600 kWh.",     # a number nobody said
    "Please confirm the reading against the display.",         # dropped the value it must read back
])
def test_ungrounded_model_reply_falls_back_to_template(client, monkeypatch, bad_reply):
    api, acting = client
    sarvam(monkeypatch, bad_reply, [])
    task = api.post("/api/v1/tasks", json={"code": "GROUND", "title": "Grounding",
        "packId": "synthetic-meter-check", "packVersion": "1.0.0-synthetic",
        "assigneeId": "worker", "reviewerId": "reviewer"}).json()
    acting["id"] = "worker"
    path = f"/api/v1/tasks/{task['id']}"
    task = command(api, path + "/turns", task["version"],
                   json_body={"text": "meter serial M-42", "lang": "en-IN", "character": "Arin"}).json()
    reply = latest_reply(task)
    assert reply["meta"]["replyService"] == "template"
    assert reply["text"] == "I heard meter serial M-42. Please confirm it against the original evidence."


def test_authority_question_never_reaches_the_model(client, monkeypatch):
    api, acting = client
    seen = sarvam(monkeypatch, "Yes, it is fine.", [])
    task = api.post("/api/v1/tasks", json={"code": "BOUND", "title": "Boundary",
        "packId": "synthetic-meter-check", "packVersion": "1.0.0-synthetic",
        "assigneeId": "worker", "reviewerId": "reviewer"}).json()
    acting["id"] = "worker"
    task = command(api, f"/api/v1/tasks/{task['id']}/turns", task["version"],
                   json_body={"text": "Is this meter safe to leave?", "lang": "hi-IN", "character": "Mira"}).json()
    reply = latest_reply(task)
    assert reply["kind"] == "escalation" and "विशेषज्ञ" in reply["text"]
    assert task["escalations"][0]["status"] == "open"
    assert seen == []


def test_model_outage_keeps_the_turn_working(client, monkeypatch):
    api, acting = client
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")

    def down(request):
        return httpx.Response(503, json={"error": "unavailable"})
    client_type = httpx.Client
    monkeypatch.setattr(voice.httpx, "Client", lambda **kwargs: client_type(transport=httpx.MockTransport(down)))
    task = api.post("/api/v1/tasks", json={"code": "DOWN", "title": "Outage",
        "packId": "synthetic-meter-check", "packVersion": "1.0.0-synthetic",
        "assigneeId": "worker", "reviewerId": "reviewer"}).json()
    acting["id"] = "worker"
    task = command(api, f"/api/v1/tasks/{task['id']}/turns", task["version"],
                   json_body={"text": "I don't know the number", "lang": "en-IN"}).json()
    reply = latest_reply(task)
    assert reply["kind"] == "prompt" and reply["meta"]["replyService"] == "template"
    assert "meter serial" in reply["text"]
