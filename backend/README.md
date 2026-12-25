# KAARYA AI backend

FastAPI owns task state, evidence, validation, reviewer decisions, audit records, and dossiers. The signed-in Vercel frontend uses `/app/live`; when `NEXT_PUBLIC_BACKEND_URL` is set, its `/app` task and review routes lead there. The existing Vercel account session issues a five-minute, signed API token through `/api/backend-token`, so workers do not create a second account.

## New project setup

1. Create a Supabase project for Postgres and private Storage. Copy the **session pooler** Postgres URI into `DATABASE_URL` and change its scheme to `postgresql+psycopg://`. Use the database password from Supabase. Copy the project URL and secret API key into `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. The backend migration creates the private `task-evidence` bucket and enables RLS on its tables. No Supabase Auth setup is needed for the Vercel integration.
2. Generate a random secret of at least 32 characters for `KAARYA_BRIDGE_SECRET`. Put the **same** value in Vercel and Render environment variables. Do not put it in a `NEXT_PUBLIC_*` variable. Set `KAARYA_ADMIN_EMAILS` on Render to the verified Google email of the first admin. That admin should sign in through Google and open `/app/live` once to enroll.
3. Deploy `render.yaml` from this repository as a Render Blueprint. Set the secret variables above, `FRONTEND_ORIGIN` to the exact origin of the Vercel app (for example `https://karya-ai-waymakers.vercel.app`, no trailing slash; the API rejects browser calls from any other origin), and `SARVAM_API_KEY` for transcription and Mira and Arin's replies. Render runs `alembic upgrade head` on startup. Its `/health` endpoint must return `status: ok` before connecting Vercel.
4. Set `NEXT_PUBLIC_BACKEND_URL` on the existing Vercel project to the Render API origin, without a trailing slash. Set its `KAARYA_BRIDGE_SECRET` to the matching value and redeploy the frontend. Keep the existing Vercel account/Blob variables.
5. Sign in to the Vercel app and open `/app/live`. Each team member should do this once. The admin can then assign a qualified reviewer role, import a task pack JSON, and assign tasks to enrolled workers. `packs/synthetic-meter.json` is a labelled sample; replace its checklist and thresholds when the organizer supplies the real pack.

The API verifies the signed token and reads roles from its own `profiles` table. New accounts start as workers, except verified Google emails in `KAARYA_ADMIN_EMAILS`. Only an admin can appoint a reviewer, and that action requires a qualification. All task writes require `Idempotency-Key` and numeric `If-Match` headers. Stale writes return `409`.

## Local development

Copy `backend/.env.example` and the frontend `.env.example` into local environment files; load the backend variables into the shell. Install `backend/requirements.txt`, run `alembic upgrade head`, then `uvicorn app.main:app --reload --port 8000` from `backend/`. Run `npm run dev` from the frontend. The local frontend still requires its existing account storage configuration to sign in. `GET /docs` describes the API.

`python -m pytest -q` runs isolated API tests. The Docker image includes ffmpeg, Tesseract, and WeasyPrint's native libraries. Local Windows development uses a simpler ReportLab PDF fallback when WeasyPrint's native libraries are unavailable.

Evidence uploads are capped at 16 MiB and stored before transcription or extraction. Sarvam Saaras v4 transcribes short recordings and Document AI extracts schema-based image/document candidates when configured. Tesseract is an image fallback. Every extracted value requires worker confirmation; authority-sensitive questions create an escalation. The audit hash chain is tamper-evident within the event sequence, not a defense against an administrator rewriting the whole database. Real task thresholds and reviewer policy must come from the organizer.

## Mira and Arin in the workspace

A worker's spoken or typed note goes to `POST /api/v1/tasks/{id}/turns` with the worker's language (`hi-IN`, `en-IN`, `ta-IN`, `te-IN`) and the chosen companion (`Mira` or `Arin`). The backend transcribes audio with Sarvam Saaras v4, extracts candidate values with the pack's labels, and decides what happens next: escalate an out-of-authority question, ask the worker to confirm what it heard, or ask again. Only then does Sarvam 105B Conversations word the reply in the worker's language. The reply is rejected and a fixed template is used instead when it is too long, mentions a number that isn't in the step or the extracted values, leaves out a value awaiting confirmation, or uses decision words such as safe, approved or correct. Escalations never reach the model. Every reply records which path produced it in `meta.replyService`.

The page at `/app/live` speaks each new reply, and the instruction of each new step, through the existing authenticated `/api/sarvam/tts` route with the companion's voice and lip-sync. The worker can mute it or replay it. Worker and reviewer screens poll `GET /api/v1/tasks/versions` every 15 seconds while visible, and on focus, and refetch only the tasks whose version changed.

`tests/test_voice_journey.py` covers the spoken worker-to-reviewer journey with Sarvam mocked, the grounding fallback, the escalation path and a model outage.
