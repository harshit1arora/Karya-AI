# Kaarya AI

Kaarya AI is a Next.js 16 and React 19 prototype for guided practice tasks tailored to a worker’s profession. A worker follows an assigned checklist, records observations and evidence, and submits a report for human review. A reviewer can request a change at a particular step or approve the report. Approval records a review decision. It does not certify equipment safety.

## Architecture

Workers capture notes and photos against an organizer checklist. The deployment configuration determines which workspace validates the evidence and stores the report.

```mermaid
flowchart TD
    worker["Field worker"] --> app["Kaarya AI · Next.js and React<br/>Sign-in and worker profile"]
    app -->|Default| copilot["Mira or Arin · /app/copilot<br/>Voice, text and photos"]
    app -->|Backend URL configured| live["Connected workspace · /app/live<br/>Assigned tasks and offline queue"]

    copilot -.->|Optional| voice["Next.js voice routes<br/>Sarvam or local development speech"]
    copilot --> rules["Organizer checklist<br/>Link evidence, check rules and flag conflicts"]
    rules --> reports["Next.js reports API<br/>Submission and revision history"]
    reports --> blob[("Private Vercel Blob<br/>Reports and evidence")]

    live -->|Signed session token| api["FastAPI<br/>Task state, validation and audit trail"]
    api --> db[("Supabase<br/>Postgres and private evidence storage")]
    api --> dossier["Review dossier<br/>PDF and JSON"]

    reports --> review["Human reviewer<br/>Approve or request changes"]
    dossier --> review
    review -.->|Return to the flagged step| worker

    classDef entry fill:#2e2e38,stroke:#2e2e38,color:#ffffff
    classDef action fill:#ffe600,stroke:#806f00,color:#222222
    classDef data fill:#edf2f7,stroke:#64748b,color:#20232b
    class app,api,reports entry
    class worker,review action
    class blob,db data
```

## Optional connected workspace

Leave `NEXT_PUBLIC_BACKEND_URL` empty for the built-in Copilot and reports. Configuring it redirects task and review pages to `/app/live` and disables the original reports API. Existing reports remain in their original store and are not migrated automatically.

The [FastAPI setup guide](backend/README.md) covers the shared sign-in bridge, database, storage and reviewer setup. The connected workspace queues offline captures per account and checks the assignment version before replay.

## Try a conversation

Sign in, complete the five setup questions and open [Task packs](http://localhost:3000/app/organizer). Choose **Talk to Mira**, **Talk to Arin** or **Open task** for the form. Both characters use the same registered checklist, validation rules and report API. Use fictional practice data only.

1. In **Delivery count check**, enter a sample delivery reference and confirm it with **Next**.
2. Enter the listed quantity and attach a legible photo of a practice slip. The worker transcribes the quantity. The photo check estimates image quality.
3. Record the received count, select the package condition and add a note or say “skip”. If the slip lists 12 and you receive 10, the report shows −2 and flags the difference for expert review. Preserve accurate counts even if they differ.
4. Review evidence and calculations. To correct a field, say “edit items received” or use its edit button. Say “submit report”, then “confirm submission” to send it for review.

Use **Talk** for hands-free turns when the local speech worker is running. Typed answers work without that service. Organizer prompts follow the pack wording and the example uses English commands.

**Save chat and history** stores a text snapshot in workspace-specific IndexedDB. Reopen the dialog to read or delete it. Save again to update the current chat. Chats stay in this browser and can survive logout. They are separate from the evidence attached to submitted reports.

See [Organizer task packs](packs/README.md) for JSON fields, evidence types, calculations and registration. Imported packs support local preview and JSON export. Only registered versions support shared submission. The delivery pack is synthetic pending an organizer-issued pack.

## Local setup

Use Node.js 22 and npm. Run `npm ci`. Copy `.env.example` to `.env.local` without overwriting an existing configuration. Keep secrets out of Git and configure each deployment environment separately.

| Variable | Purpose |
| --- | --- |
| BLOB_READ_WRITE_TOKEN | Private store for accounts, profiles and reports. Required unless using the development directory below. |
| KAARYA_LOCAL_DATA | Optional absolute path to a private directory outside the repository. Development only. Use loopback binding and synthetic data. |
| KARYA_SESSION_SECRET | Required independent session signing key. Generate once per environment with the command below. Rotation invalidates all sessions, including sessions created before the upgrade. |
| GOOGLE_CLIENT_ID | Google web client ID. Configure the site's origin and the exact redirect URL ending in /api/google in Google Cloud. Required for Google login and reviewer access. |
| KARYA_REVIEWER_EMAILS | Comma-separated Google-verified email allowlist. Empty disables review. Email/password registration cannot grant reviewer access. |
| SARVAM_API_KEY | Server-only key for optional Sarvam transcription, companion understanding and voice synthesis. Leave blank to keep the cloud path off. |
| BOLNA_INBOUND_NUMBER | Optional international phone number with a leading plus sign. The dashboard opens the phone dialer. Call results do not sync into the checklist. |

Generate the signing key locally and save it privately.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Run `npm run dev -- --hostname localhost` and visit http://localhost:3000. Use the same login method each time. Google and password sign-ins have separate workspaces even for the same email address. A password account does not verify email ownership.

## How data moves

1. At /setup choose a profession, age band (including Prefer not to say), companion, voice and guidance length. Edit preferences in Profile. Doctor opens the conversation described below. Other roles open My tasks and select Start or Continue. Maintenance technicians retain the eight-step inspection in lib/seed.ts. Other roles use four-step practice handovers from lib/assignments.ts and lib/handover.ts. Each profession has a separate draft on the device. Change back to a previous profession to resume it. Confirm each step before leaving.

   Plumbers count fittings, electricians count boxed switches, site inspectors count markers, field operators count returned cases, and general workers count packages. The practice rule compares a confirmed count to the quantity the worker transcribes from a photographed sheet. An unresolved difference blocks submission. The app does not interpret patient records or make professional decisions. Never use patient information in practice examples.

   Outside Doctor, each portrait has three pre-rendered viewing angles. Tap the dashboard avatar to change the view. These role previews use the WebP assets in public/workers. scripts/portraits.py is the optional offline renderer (NumPy and Pillow).
2. The checklist uses lib/taskpack.ts, lib/step-requirements.ts and store/useAppStore.ts. Local drafts use localStorage and IndexedDB in this browser. These stores are not encrypted by the app. Use a dedicated browser profile. Clearing the offline cache removes unsynced work. Logging out clears the cookies and retains drafts.
3. The maintenance voice workflow uses the authenticated Sarvam proxy when configured. Organizer conversations default to the local speech worker and allow opt-in Sarvam voice. The app stores the recording with its transcript. Denied microphone access or a failed transcription requires retry or typed input. Typed notes are separate from audio. Images are resized and encoded as JPEG. Local sharpness and lighting checks do not identify objects or read meters. The current extractor and conflict rules are deterministic TypeScript.
4. Submission sends a snapshot with inline media to /api/reports. The server checks the pack version, source links, step completion, calculations, measurements and unresolved conflicts. A report request must fit within 3,900,000 bytes including base64 overhead. Keep recordings short. Older drafts with missing files or outdated source IDs may require recapture. There is no offline submission queue.
5. Private Blob records use worker-specific paths. A version and storage ETag protect against stale edits. A worker can resubmit after a change request. The server preserves prior decisions and open questions. Device events are self-reported. Storage holds the latest snapshot and its event history, without independent verification of capture authenticity or immutable archival of past media.
6. The reviewer signs in through Google with a different allowlisted account at /app/review. The reviewer sees practice labels, measurements, evidence, rule issues and escalations. Open questions require a written response for approval. The worker dashboard checks for updates on focus and every minute while visible. Unsynced changes on two devices cannot be merged automatically.

## Verification

Run `npm test`, `npm run typecheck`, `npm audit` and `npm run build`. Run `node tests/smoke.mjs` after the build to check the public pages, login redirects and signed-out API responses on a temporary loopback server. Use `npm start` for the production server. The GitHub workflow runs clean installation, auditing, tests, type checks and a production build on pushes and pull requests.

The Node tests use in-memory report storage, a mocked session and canvas metadata fixtures. The browser evaluation page exercises the rule engine and synthetic images. T7 records an exploratory result without awarding a pass. It does not measure real speech accuracy. Cost estimates use the configured rate card.

For a staging check, use a separate worker and reviewer. Try a blurred gauge photo, a conflicting temperature and a code-mixed observation. Verify source playback, request a corrected photo, resubmit and confirm the review status on a second device. Test access denial for a third account.

## Deployment limits

The API limits request sizes and applies per-instance throttles. Add shared edge quotas before public use. The app relies on Content-Length for bounded requests. The report list reads one record per page and remains linear in the number of reports. Configure data retention, deletion and consent before collecting real field evidence. A production workflow also needs independent verification of user-supplied evidence and an organizer-controlled task assignment service.

Test each new task pack against its required evidence, extraction rules and calculations. The optional FastAPI workspace supports Supabase storage and OCR. OCR availability depends on the installed tools and provider configuration.

## Doctor conversation

Use fictional records only. The Doctor pack in lib/consult.ts is synthetic. Confirm a concern, timeline, observation and question for a qualified reviewer. A photo goes with the next confirmed note. The quality check estimates legibility. The three illustrated tips are UI assets and never enter the report. Compare the first duration in each of the first two entries when both use the same units. Other conflicts need human review.

Drag the 3D portrait or use the arrow keys. Home resets its orientation. Audio in public/studio uses the speech marks in lib/cues.json. Regenerate them together with scripts/voices.ps1 on a machine with the matching voices. Prewritten responses in lib/lines.json constrain speech to documentation. Intent and identifier filters are heuristic. They cannot guarantee redaction or detect every question. Review sources before submitting.

Microphone access requires localhost or HTTPS. On a prepared development machine, set KAARYA_LOCAL_DATA, start the local voice worker on port 4186 and open the authenticated Next app on port 3000. The local speech routes are disabled in production. For the optional Doctor cloud conversation, configure Sarvam and give consent in the app before sending audio. Check every transcript before confirming it.

Mira and Arin use the stylized 3D renderer in lib/portrait.ts with cursor tracking, blinking, lip movement and single-hand gestures. To rebuild the onboarding portraits after changing the renderer, run the following from the repository root.

    npx --no-install tsx scripts/render-companions.cjs

Before production, obtain an approved task pack and clinical governance review, establish consent and retention/deletion controls for device drafts and shared evidence, validate voice redistribution rights, verify reviewer authorization across accounts and test transcription accuracy and refusal behavior on noisy, code-mixed speech. Avoid using this build with real patient data.

## Sarvam for Mira and Arin

In the Next.js project directory put SARVAM_API_KEY in .env.local and restart the development server. Keep it out of client variables, chat logs and version control. Use a key with access to Saaras v4, Sarvam 105B Conversations and Bulbul v3. The health route indicates key presence only.

Sign in, open Task packs and choose Talk to Mira or Talk to Arin. Choose **Use Sarvam** while the mic is off, then **Talk**. In the Doctor workspace use **Use Sarvam voice**. Enabling cloud mode sends audio, typed turns, current task context and replies including report readbacks to Sarvam. Use fictional examples and expect provider usage charges. No local Python speech worker is needed for the cloud path.

- POST /api/sarvam/stt transcribes audio after a pause.
- POST /api/voice/companion checks the authenticated session and registered task, classifies the turn and validates the model output. Short questions may be rephrased using the current checklist wording. Medical documentation uses constrained prompts. Uncertain counts require clarification.
- POST /api/sarvam/tts produces character-specific audio. The client derives mouth movement from playback. Confirmations, corrections and report submission remain controlled by the app.

To check the integration, give a fictional delivery reference, confirm it and say “the slip lists 12 items”. Check the count and attach the required slip. Try “maybe 12 or 13” and verify the field stays open. Stop the microphone before switching modes. Text input remains available without a provider key. Automated provider fixtures do not measure live recognition, voice quality, account entitlements or latency.

## Voice copilot

Run npm run eval:voice for the voice evaluation. The landing page opens profession setup for guests. The voice evaluation uses the synthetic pump inspection. Only verified Google accounts in the reviewer list can review reports.

### Local doctor voice preview (4186)

This loopback harness renders the public home at / and opens the practice setup from the hero. Sign-in, account storage and review submission are fixtures. Use synthetic data. The production Next app still uses the authenticated routes. No real report is sent by this preview.

From the repository root on the prepared Windows workstation, run the following after the Next build.

```powershell
node scripts/preview.cjs
$env:PYTHONPATH=(Get-Location).Path+";"+(Resolve-Path ../piper-new).Path
python -B scripts/preview.py
```

The harness expects local Piper models under ../speech-models with the ../voices.json catalog, Hindi Vosk under ../hindi-engine, and Whisper base in the local cache. No model downloads occur during use. Voice audio is synthesized in memory. The camera, microphone and spoken responses require browser permission or activation. Choose Doctor and a character, then enable hands-free listening once. Prefer headphones to reduce echo. English uses three registers of the [NavGurukul Indian English Piper model](https://huggingface.co/navgurukul-ai/Indian_English_piper) (GPL-2.0, revision 2013262297e72874c1ea3bd80bfd7a772fd9e18a), stored as hindi_accent.onnx and hindi_accent.json in ../speech-models/indian. Lessac and Ryan are fallbacks. Hindi uses Priyamvada, Rohan or Pratham. Review model licenses before redistribution.

The Vosk shortcut uses free dictation on confident Hindi durations and selected commands. Other turns fall back to multilingual Whisper. Always check the transcript and confirm the value. Neither recognizer verifies clinical facts.

### Regional doctor conversation

See [Techathon readiness](TECHATHON-READINESS.md) for the current language list, evidence and remaining gaps. The regional decoder requires restarting the local Python voice worker after updating scripts/local_voice.py. For the existing Small checkpoint on this workstation, set $env:KARYA_WHISPER=(Resolve-Path ../whisper-small/small.pt).Path before starting it. The picker accepts explicit language hints. Auto detection can be unreliable on short clips. Typing during a pending turn ends hands-free capture and takes priority over the delayed transcript. An edited transcript becomes a typed note. The original unconfirmed recording is not attached as proof of edited words.

See [Organizer task packs](packs/README.md) for checklist configuration and local testing.
