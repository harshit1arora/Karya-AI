from __future__ import annotations

import os
import base64
import binascii
import hashlib
import hmac
import json
import re
import time

import httpx
from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from .db import get_db
from .models import Profile


def _bridge_identity(authorization: str) -> dict | None:
    token = authorization.removeprefix("Bearer ")
    if not token.startswith("kaarya."):
        return None
    if len(token) > 4096:
        raise HTTPException(401, "Invalid session")
    secret = os.getenv("KAARYA_BRIDGE_SECRET", "")
    if len(secret) < 32:
        raise HTTPException(503, "Bridge authentication is not configured")
    try:
        prefix, encoded, signature = token.split(".")
        if prefix != "kaarya" or not re.fullmatch(r"[a-f0-9]{64}", signature):
            raise ValueError("Invalid format")
        expected = hmac.new(secret.encode(), encoded.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, expected):
            raise ValueError("Invalid signature")
        payload = json.loads(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))
        now = int(time.time())
        if (payload.get("aud") != "kaarya-api" or not isinstance(payload.get("exp"), int) or
                payload["exp"] <= now or payload["exp"] > now + 300 or
                not isinstance(payload.get("sub"), str) or not re.fullmatch(r"[a-f0-9]{64}", payload["sub"])):
            raise ValueError("Invalid claims")
        return payload
    except (ValueError, TypeError, KeyError, binascii.Error):
        raise HTTPException(401, "Invalid session") from None


def current_user(authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> Profile:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Sign in required")
    bridge = _bridge_identity(authorization)
    if bridge is not None:
        user_id = bridge["sub"]
        profile = db.get(Profile, user_id)
        email = bridge.get("email") if bridge.get("emailVerified") is True else None
        admins = {value.strip().casefold() for value in os.getenv("KAARYA_ADMIN_EMAILS", "").split(",") if value.strip()}
        if profile:
            if isinstance(email, str) and email.casefold() in admins and profile.role == "worker":
                profile.role = "admin"
                profile.verified_email = email
                db.commit()
            return profile
        role = "admin" if isinstance(email, str) and email.casefold() in admins else "worker"
        profile = Profile(user_id=user_id, display_name=str(bridge.get("name") or "Worker")[:160], role=role,
                          verified_email=email)
        db.add(profile)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            profile = db.get(Profile, user_id)
        if not profile:
            raise HTTPException(503, "Could not enroll account")
        return profile
    if not os.getenv("SUPABASE_URL") or not os.getenv("SUPABASE_PUBLISHABLE_KEY"):
        raise HTTPException(503, "Supabase Auth is not configured")
    with httpx.Client(timeout=10) as client:
        try:
            response = client.get(
                f"{os.environ['SUPABASE_URL'].rstrip('/')}/auth/v1/user",
                headers={"apikey": os.environ["SUPABASE_PUBLISHABLE_KEY"], "Authorization": authorization},
            )
        except httpx.HTTPError:
            raise HTTPException(503, "Authentication service unavailable") from None
    if response.status_code != 200:
        raise HTTPException(401, "Invalid session")
    user_id = response.json().get("id")
    profile = db.get(Profile, user_id)
    if not profile:
        raise HTTPException(403, "Account has no assigned project role")
    return profile


def require_role(*roles: str):
    def check(user: Profile = Depends(current_user)) -> Profile:
        if user.role not in roles:
            raise HTTPException(403, "Role is not allowed")
        return user
    return check
