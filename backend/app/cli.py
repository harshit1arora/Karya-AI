from __future__ import annotations

import argparse
import json
from pathlib import Path

from .db import SessionLocal
from .models import Profile, TaskPack
from .schemas import TaskPackSpec


def main():
    parser = argparse.ArgumentParser(description="KAARYA AI administration")
    commands = parser.add_subparsers(dest="command", required=True)
    profile = commands.add_parser("profile", help="Assign a role to an existing Supabase Auth user")
    profile.add_argument("user_id")
    profile.add_argument("display_name")
    profile.add_argument("role", choices=["worker", "reviewer", "admin"])
    profile.add_argument("--qualification")
    pack_cmd = commands.add_parser("import-pack", help="Import an immutable task pack JSON")
    pack_cmd.add_argument("path", type=Path)
    args = parser.parse_args()
    with SessionLocal() as db:
        if args.command == "profile":
            row = db.get(Profile, args.user_id) or Profile(user_id=args.user_id)
            row.display_name = args.display_name
            row.role = args.role
            row.qualification = args.qualification
            db.add(row)
            db.commit()
            print(f"Provisioned {args.user_id} as {args.role}")
        else:
            pack = TaskPackSpec.model_validate(json.loads(args.path.read_text(encoding="utf-8")))
            if db.get(TaskPack, (pack.id, pack.version)):
                raise SystemExit("Pack version already exists; increment version")
            db.add(TaskPack(id=pack.id, version=pack.version, spec=pack.model_dump(mode="json")))
            db.commit()
            print(f"Imported {pack.id} v{pack.version}")


if __name__ == "__main__":
    main()
