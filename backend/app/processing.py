from __future__ import annotations

import io
import json
import os
import re
import subprocess

import cv2
import httpx
import numpy as np
from PIL import Image

from .schemas import TaskPackSpec


def image_quality(content: bytes) -> dict:
    image = Image.open(io.BytesIO(content)).convert("L")
    image.thumbnail((1200, 1200))
    gray = np.asarray(image)
    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    luminance = float(gray.mean())
    contrast = float(gray.std())
    verdict = "blurred" if sharpness < 45 else "dark" if luminance < 45 else "glare" if luminance > 240 else "good"
    return {"sharpness": round(sharpness, 2), "luminance": round(luminance, 2),
            "contrast": round(contrast, 2), "verdict": verdict,
            "reason": "Measured server-side image quality"}


def audio_quality(content: bytes) -> dict:
    try:
        decoded = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", "16000", "-f", "s16le", "pipe:1"],
            input=content, capture_output=True, timeout=12, check=True,
        ).stdout
        samples = np.frombuffer(decoded, dtype=np.int16).astype(np.float32)
        duration = len(samples) / 16000
        rms = float(np.sqrt(np.mean(samples ** 2))) if len(samples) else 0.0
        verdict = "unreadable" if duration < 0.5 or duration > 30 or rms < 80 else "good"
        return {"durationSeconds": round(duration, 2), "signalRms": round(rms, 2),
                "verdict": verdict, "reason": "Audio duration and signal-level precheck; transcript still requires confirmation"}
    except FileNotFoundError:
        return {"verdict": "unchecked", "reason": "ffmpeg unavailable on this development machine"}
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
        return {"verdict": "unreadable", "reason": "Audio could not be decoded"}


def local_ocr(content: bytes) -> str:
    try:
        import pytesseract
        image = Image.open(io.BytesIO(content))
        return pytesseract.image_to_string(image, config="--psm 11").strip()
    except (ImportError, OSError, RuntimeError):
        return ""


def vision_submit(content: bytes, mime: str, pack: TaskPackSpec, step_id: str, evidence_id: str) -> str | None:
    key = os.getenv("SARVAM_API_KEY")
    fields = [f for f in pack.fields if f.stepId == step_id and f.sourceKind != "calculated"]
    if not key or not fields:
        return None
    schema = {"type": "object", "properties": {
        f.id: {"type": "number" if f.type == "number" else "boolean" if f.type == "boolean" else "string",
               "description": f"{f.label}. {f.help or ''} {('Unit: ' + f.unit) if f.unit else ''}"}
        for f in fields}}
    with httpx.Client(timeout=45) as client:
        response = client.post(
            "https://api.sarvam.ai/doc-ai/v1/job/extract",
            headers={"api-subscription-key": key, "Idempotency-Key": evidence_id},
            files={"file": ("evidence.png" if mime.startswith("image/") else "evidence.pdf", content, mime)},
            data={"schema": json.dumps(schema), "language": "indic", "output_format": "json", "mode": "basic"},
        )
        response.raise_for_status()
        return response.json()["job_id"]


def vision_poll(job_id: str) -> tuple[str, dict | None]:
    key = os.environ["SARVAM_API_KEY"]
    with httpx.Client(timeout=30) as client:
        response = client.get(f"https://api.sarvam.ai/doc-ai/v1/job/{job_id}/status",
                              headers={"api-subscription-key": key})
        response.raise_for_status()
        status = response.json()["status"]
        if status not in ("completed", "partially_completed"):
            return status, None
        result = client.get(f"https://api.sarvam.ai/doc-ai/v1/job/{job_id}/results",
                            headers={"api-subscription-key": key})
        result.raise_for_status()
        return status, result.json()


def transcribe(content: bytes, mime: str, lang: str) -> tuple[str, str]:
    key = os.getenv("SARVAM_API_KEY")
    if not key:
        return "", "unavailable"
    with httpx.Client(timeout=45) as client:
        response = client.post(
            "https://api.sarvam.ai/speech-to-text",
            headers={"api-subscription-key": key},
            files={"file": ("recording.webm", content, mime)},
            data={"model": "saaras:v4", "mode": "codemix", "language_code": lang},
        )
        response.raise_for_status()
        return str(response.json().get("transcript") or ""), "sarvam-stt"


ENGLISH_NUMBERS = {"zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
                   "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
                   "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60,
                   "seventy": 70, "eighty": 80, "ninety": 90}


def _number(raw: str) -> float | None:
    try:
        return float(raw)
    except ValueError:
        words = raw.lower().replace("-", " ").split()
        if words and all(w in ENGLISH_NUMBERS for w in words):
            return float(sum(ENGLISH_NUMBERS[w] for w in words))
        return None


def extract_fields(text: str, pack: TaskPackSpec, step_id: str) -> list[dict]:
    found = []
    for field in pack.fields:
        if field.stepId != step_id or field.sourceKind == "calculated":
            continue
        labels = [field.label, field.id.replace("_", " "), *field.aliases]
        if field.type == "number":
            for label in labels:
                pattern = re.escape(label).replace(r"\ ", r"\s+") + r"\s*(?:is|=|:|at|was|है)?\s*(-?\d+(?:\.\d+)?|(?:" + "|".join(ENGLISH_NUMBERS) + r")(?:[- ](?:" + "|".join(ENGLISH_NUMBERS) + r"))?)"
                match = re.search(pattern, text, re.IGNORECASE)
                if match:
                    value = _number(match.group(1))
                    if value is not None:
                        found.append({"fieldId": field.id, "value": value, "unit": field.unit,
                                      "confidence": None, "matchedText": match.group(0), "rule": "label-number"})
                        break
        elif field.type in ("text", "enum"):
            for label in labels:
                match = re.search(re.escape(label) + r"\s*(?:is|=|:)?\s*([^,.;\n]+)", text, re.IGNORECASE)
                if match:
                    found.append({"fieldId": field.id, "value": match.group(1).strip(), "unit": field.unit,
                                  "confidence": None, "matchedText": match.group(0), "rule": "label-text"})
                    break
    return found
