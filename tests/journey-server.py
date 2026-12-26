"""Start this disposable Next fixture first, then run journey-browser.py in a second terminal.
Run from the repository root with the existing Node dependencies. Stop with Ctrl+C.
The identity provider substitute exists only inside the temporary app copy.
"""
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix="kaarya-journey-", ignore_cleanup_errors=True) as work:
    app = Path(work)
    for folder in ("app", "components", "lib", "packs", "store", "public"):
        shutil.copytree(root / folder, app / folder)
    for file in ("next-env.d.ts", "tsconfig.json", "package.json", "package-lock.json",
                 "proxy.ts", "next.config.mjs", "postcss.config.mjs", "tailwind.config.ts"):
        if (root / file).is_file():
            shutil.copy2(root / file, app / file)
    dependencies = root / "node_modules"
    if os.name == "nt":
        subprocess.run(["powershell", "-NoProfile", "-Command",
                        "New-Item -ItemType Junction -Path node_modules -Target $env:QA_MODULES"],
                       env={**os.environ, "QA_MODULES": str(dependencies)}, cwd=app, check=True)
    else:
        (app / "node_modules").symlink_to(dependencies, target_is_directory=True)

    route = app / "app/api/google/route.ts"
    source = route.read_text(encoding="utf8")
    assert 'from "google-auth-library"' in source
    route.write_text(source.replace('from "google-auth-library"', 'from "../../../test-provider"'),
                     encoding="utf8")
    (app / "test-provider.ts").write_text("""
export class OAuth2Client {
  async verifyIdToken({idToken, audience}: {idToken:string; audience:string}) {
    if (audience !== "test-only" || idToken !== "fixture-reviewer") throw Error("Invalid fixture");
    return { getPayload: () => ({
      sub: "test-reviewer", name: "Sample reviewer", email_verified: true,
      email: "qa-reviewer@example.invalid"
    }) };
  }
}
""", encoding="utf8")
    env = {k:v for k,v in os.environ.items() if not k.startswith(
        ("KAARYA_", "KARYA_", "NEXT_PUBLIC_", "GOOGLE_", "SARVAM_", "BLOB_", "SUPABASE_"))}
    env.update(KAARYA_LOCAL_DATA=str(app / "qa-data"), KARYA_SESSION_SECRET=secrets.token_hex(32),
               GOOGLE_CLIENT_ID="test-only", KARYA_REVIEWER_EMAILS="qa-reviewer@example.invalid",
               NEXT_PUBLIC_BACKEND_URL="", NEXT_TELEMETRY_DISABLED="1")
    subprocess.run(["node", "node_modules/next/dist/bin/next", "dev", "--webpack",
                    "-H", "127.0.0.1", "-p", "3191"], env=env, cwd=app, check=True)
