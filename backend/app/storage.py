from __future__ import annotations

import os
from pathlib import Path
from urllib.parse import quote

import httpx


def configured() -> bool:
    return bool(os.getenv("SUPABASE_URL") and os.getenv("SUPABASE_SECRET_KEY"))


def _local_allowed() -> bool:
    return os.getenv("KAARYA_ENV", "development") != "production"


def _headers() -> dict[str, str]:
    key = os.environ["SUPABASE_SECRET_KEY"].strip()
    # New sb_secret_* keys are API keys, not JWTs, so they go on apikey alone.
    # A legacy service_role key is a JWT and Storage reads its role from Bearer.
    if key.startswith("eyJ"):
        return {"apikey": key, "Authorization": f"Bearer {key}"}
    return {"apikey": key}


def _url(path: str) -> str:
    bucket = quote(os.getenv("SUPABASE_STORAGE_BUCKET", "task-evidence"), safe="")
    return f"{os.environ['SUPABASE_URL'].rstrip('/')}/storage/v1/object/{path.format(bucket=bucket)}"


def put(key: str, content: bytes, mime: str) -> None:
    if not configured():
        if not _local_allowed():
            raise RuntimeError("Supabase Storage must be configured in production")
        root = Path(os.getenv("LOCAL_STORAGE_DIR", ".data"))
        target = root / key
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        return
    with httpx.Client(timeout=45) as client:
        response = client.post(
            _url("{bucket}/" + quote(key, safe="/")),
            headers={**_headers(), "Content-Type": mime, "x-upsert": "false"},
            content=content,
        )
        response.raise_for_status()


def get(key: str) -> bytes:
    if not configured():
        if not _local_allowed():
            raise RuntimeError("Supabase Storage must be configured in production")
        return (Path(os.getenv("LOCAL_STORAGE_DIR", ".data")) / key).read_bytes()
    with httpx.Client(timeout=45) as client:
        response = client.get(_url("{bucket}/" + quote(key, safe="/")), headers=_headers())
        response.raise_for_status()
        return response.content


def signed_download(key: str) -> str | None:
    if not configured():
        return None
    with httpx.Client(timeout=15) as client:
        response = client.post(
            f"{os.environ['SUPABASE_URL'].rstrip('/')}/storage/v1/object/sign/"
            f"{quote(os.getenv('SUPABASE_STORAGE_BUCKET', 'task-evidence'), safe='')}/{quote(key, safe='/')}",
            headers={**_headers(), "Content-Type": "application/json"},
            json={"expiresIn": 600},
        )
        response.raise_for_status()
        path = response.json().get("signedURL") or response.json().get("signedUrl")
        return f"{os.environ['SUPABASE_URL'].rstrip('/')}/storage/v1{path}" if path else None
