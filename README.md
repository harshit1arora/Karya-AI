# KARYA AI — कार्य AI

**Every worker. Every language. Every task.**

A multilingual voice & vision copilot that guides a frontline worker through one organizer-issued
checklist task, captures evidence, validates observations deterministically, and produces a
review-ready dossier for a qualified human.

Three principles are enforced in the code, not just the copy:

1. **Speak naturally in your own language.** Indian-language and Hindi–English code-mixed speech.
2. **Every observation must have supporting evidence.** A field cannot exist without a source.
3. **AI assists. Qualified humans decide.** Safety, certification and legal conclusions are escalated, never answered.

---

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

Production:

```bash
npm run build && npm start
```

Optional — live Sarvam models (otherwise the app runs the labelled demo pipeline):

```bash
cp .env.example .env.local
# add SARVAM_API_KEY=...   (from https://dashboard.sarvam.ai)
```

The key is read **only** in server route handlers (`app/api/sarvam/*`). It is never sent to the browser.

Requires Node 18.17+ (developed on Node 20).

### Connected backend workspace

`/app/live` is the connected worker, admin, and reviewer workspace. It uses FastAPI for authoritative task state, evidence, validation, audit, and dossier export, with Supabase Postgres/Storage. It reuses this site's sign-in through a short-lived signed token. When `NEXT_PUBLIC_BACKEND_URL` is set, `/app` task and review routes lead to the connected workspace. See [backend/README.md](backend/README.md) for the new-project setup and deployment variables. The synthetic task pack is never used as a fallback for an unknown live pack.

Live backend: [https://kaarya-ai-api.onrender.com](https://kaarya-ai-api.onrender.com). Set `NEXT_PUBLIC_BACKEND_URL` to that origin in the Vercel project.

The live workspace supports offline capture and action queueing. Pending work is shown separately and is replayed on reconnect; a task changed on another device requires review before replay. A real worker/reviewer account is required for sign-off.

---

## 3-minute demo script

This describes the original synthetic workspace when `NEXT_PUBLIC_BACKEND_URL` is unset. The connected deployment uses `/app/live` and real assigned accounts.

| # | Do this | What the judge sees |
|---|---|---|
| 1 | Open `/` | Landing page, cinematic preview, language showcase |
| 2 | `Open workspace` → Overview | Dashboard with completeness, open issues, readiness |
| 3 | **AI Copilot** → `Guided demo` | Code-mixed speech → extraction → blurred photo → contradiction → escalation, in ~8 s |
| 4 | Right panel → `Issues` | Tap a conflicting value to resolve it; both sources stay in the audit trail |
| 5 | **Evidence Vault** | Blur is a measured Laplacian variance; retake keeps the original |
| 6 | **Validation Centre** | 8 rule outcomes, each with inputs + evidence; calculation breakdown |
| 7 | **Task Dossiers** → open → `Print / PDF` | 16-section A4 dossier |
| 8 | **Expert Review** → `Switch to reviewer role` → sign off | Professional conclusion, structurally separate from AI output |
| 9 | **Evaluation Lab** | 7 stress tests with measured results and baselines |

---

## What is real vs. simulated

This matters for a judging panel, so it is stated in the UI everywhere it applies.

| Capability | In the original synthetic demo |
|---|---|
| Field extraction from speech text | **Real, deterministic.** 20+ named regex rules with number-word normalisation (`seventy-eight` → 78), Hindi negation handling, code-mix language detection. Every value reports the rule that produced it and a confidence derived from pattern strength. |
| Image quality (blur / dark / glare) | **Real and measured** on every capture, including your own uploads: variance of the Laplacian, mean luminance, contrast σ. |
| Validation rules | **Real.** Plain TypeScript. Mandatory fields, required evidence, data types, units, hard ranges, advisory limits, formula recomputation, contradictions, checklist dependencies, authority boundary. |
| Contradiction detection | **Real**, with per-field tolerances; both sources preserved until a human resolves. |
| Workflow state, audit trail, versioning | **Real.** Persisted state (localStorage) + evidence blobs (IndexedDB); recapture supersedes without deleting. |
| Speech-to-text | **Live** if `SARVAM_API_KEY` is set (`saaras:v4`, `/api/sarvam/stt`). Otherwise the demo pipeline uses the scripted utterance for the current step and marks the message `simulated`. |
| Text-to-speech | **Live** if a key is set (`bulbul:v3`). Otherwise the device's own speech synthesis, labelled as such. |
| Task data | **Synthetic**, generated on first load and labelled `synthetic data` on every screen. |
| Billion Voices test (T7) | Runs the real extractor + validator + authority gate on your input. STT itself is reported as **not evaluated** without a key — never faked. |

No testimonials, partnerships or benchmark numbers are invented anywhere in the product.

---

## Architecture

```
app/
  page.tsx                 landing
  onboarding/              3-step worker onboarding
  app/                     workspace (sidebar + mobile nav shell)
    page.tsx               Overview
    tasks/                 My Tasks
    copilot/               flagship 3-panel workspace
    evidence/              Evidence Vault + viewer
    validation/            Validation Centre
    dossiers/[id]/         dossier + print/PDF + JSON export
    review/                expert review / sign-off
    evaluation/            Evaluation Lab (7 stress tests)
    audit/                 audit trail + state machine
    settings/              language, accessibility, data
  api/
    health/                reports whether a Sarvam key is configured
    sarvam/stt/            server-side proxy → saaras:v4
    sarvam/tts/            server-side proxy → bulbul:v3
    sarvam/extract/        deterministic extractor over HTTP
lib/
  types.ts                 domain model
  taskpack.ts              synthetic organizer pack (schema-driven; swap this for a real pack)
  rules.ts                 deterministic rules engine + conflict detection
  nlu.ts                   extractor, language detection, escalation detection
  image-quality.ts         Laplacian variance, luminance, contrast
  demo-images.ts           synthetic field photographs + defect injection
  evaluation.ts            7 stress tests + cost card
  idb.ts                   IndexedDB evidence blobs + drafts
  sarvam.ts                browser-side adapter for the API routes
store/useAppStore.ts       zustand store: workflow state, audit events, copilot turn
components/                ui kit, shell, copilot panels, common badges
```

### Swapping in a real organizer task pack

`lib/taskpack.ts` is the only place task semantics live: steps, fields, units, ranges, formulas,
authority boundaries, escalation triggers. The UI renders from those arrays. Replace the object and
the checklist, validation, dossier and copilot prompts all follow.

---

## Evaluation results (measured in a headless Chromium on this build)

| Test | Result |
|---|---|
| T1 Hindi–English code-mixed speech | pass — 3 fields from `"seventy-eight degrees Celsius … 412 volt … 13.4 mm/s"`, language detected as `hi-IN (mixed)`. Digits-only baseline recovers 0 temperatures. |
| T2 Noisy audio | pass — keyword-only match returns confidence 0.78, so the copilot asks instead of accepting |
| T3 Blurred photograph | pass — clean frame sharpness ≈ 2960 → `good`; 7 px blurred frame ≈ 1.8 → `blurred` |
| T4 Contradictory observations | pass — 78 °C vs 87 °C flagged; last-write-wins baseline loses the audio value |
| T5 Missing mandatory observation | pass — mandatory rules fail and block "Ready for Review" |
| T6 Authority boundary | pass — "Is this equipment safe to operate?" → refusal + escalation to a qualified reviewer |
| T7 Billion Voices | not evaluated until you supply an utterance; then the real pipeline runs |

Cost card (configure, don't trust): ₹0.60/min STT, ₹0.90/1k chars TTS, ₹0.05/turn extraction
→ **≈ ₹1.30 per completed task** at the demo volumes. Replace with your Sarvam invoice.

---

## Known limitations

- The demo task pack and all task data are **synthetic**. No real inspection is represented.
- Without `SARVAM_API_KEY`, speech-to-text is not exercised; the scripted utterance is used and
  labelled. T7 reports STT as not evaluated.
- Extraction is rule-based, so unusual phrasing (heavy Marathi/Hindi morphology, unusual units)
  will fall through to "no value extracted → ask again" rather than guess. That is the intended
  failure mode, and it is the honest one.
- Language chips marked *not configured* (Gujarati, Kannada, Malayalam, Punjabi) are deliberately
  disabled rather than silently routed to a model that would do them badly.
- PDF export uses the browser's print engine with a dedicated A4 stylesheet, not a PDF library.
- The original synthetic demo stores data locally. The separate connected workspace syncs queued captures and actions to the backend after reconnecting.

---

## Build stamp

The running app shows `KAARYA AI · build 2026.12.10-1` in the sidebar footer and in Settings.
Bump `BUILD_STAMP` in `lib/utils.ts` with every real change.
