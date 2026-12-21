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

## Try it

**Live:** https://karya-ai-waymakers.vercel.app → **Try the voice copilot** (no sign-up; opens a private practice workspace).

1. Allow the microphone when the browser asks.
2. Tap the mic. The copilot reads the step aloud and listens. Speak in Hindi, English, Hinglish or another Indian language and **just pause**; there is no need to tap stop.
3. It reads every value back (*"आपने बोला: मोटर तापमान 78 °C… क्या यह सही है?"*). Say **हाँ** or **नहीं** (or tap Yes / No).
4. Say **"आगे"** / **"next"** to move to the next step, **"फिर से"** to repeat, **"एक मिनट रुको"** to pause. Turn on **Hands-free conversation** to keep the mic open between turns.
5. Ask *"क्या यह pump चालू रखना safe है?"*: the copilot refuses to judge and routes it to a qualified engineer.

## Run it locally

```bash
npm install
cp .env.example .env.local     # add SARVAM_API_KEY, KARYA_SESSION_SECRET, BLOB_READ_WRITE_TOKEN
npm run dev                    # http://localhost:3000
npm run eval:voice             # voice understanding suite against the running app
npm run eval:voice -- http://localhost:3000 --audio   # same, through real TTS -> STT audio
```

Keys are read **only** in server route handlers; nothing secret reaches the browser. Requires Node 18.17+.

---

## How the voice copilot works

```
 mic ──► MicRecorder (echo-cancel, noise-suppress, adaptive VAD: stops 1.3 s after you stop talking)
          │ webm/opus or mp4
          ▼
 /api/sarvam/stt ──► Sarvam saaras:v4, codemix mode  ("athattar degree" → "78°", "412 V")
          │ transcript
          ▼
 /api/voice/understand
     ├─ deterministic rules (regex extractor, number words, negation, authority triggers)
     ├─ Sarvam-105B (reasoning off, temperature 0) reads the transcript against the task-pack schema
     │    and returns intent + values + the exact words each value came from
     └─ server-side grounding: field must exist, type/enum/range checked, quoted words must be in the
        transcript. Rules and model agree → high confidence; disagree or model-only → read back and ask.
          │ intent: observation | confirm_yes/no | question | authority | next_step | repeat
          ▼
 store (zustand) ── evidence-linked field values, contradictions, audit events, escalations
          │ reply text (deterministic templates, Hindi or English)
          ▼
 /api/sarvam/tts ──► Sarvam translate (other languages) ──► bulbul:v3 mp3, sentence by sentence
          │
          ▼
 VoicePlayer (tap the orb while it speaks to interrupt) ──► listen again (read-back / hands-free)
```

* **Closed-loop read-back.** Every captured value is spoken back and must be confirmed by voice or tap
  before it counts as confirmed. "नहीं" clears it and asks again; the copilot never fills a value.
* **Authority guard.** Safety, fitness, certification, legal, medical and financial questions are detected
  by both rules and the model (either one is enough), refused, and escalated with the readings and photos.
* **Contradictions by voice.** When voice and photo disagree (78 °C vs 87 °C) the worker says which is
  right; the other source stays in the audit trail.
* **Languages.** Hindi, English, Hinglish, Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam,
  Punjabi. Speech is understood directly; replies are translated by Sarvam and spoken by bulbul:v3.
* **Failure modes.** No speech → "I didn't hear anything". Empty transcript → asks again. Model timeout →
  rules-only understanding. TTS failure → device voice. Mic blocked → clear instructions + typing.
* **Measured latency** (local, `npm run eval:voice -- --audio`): STT ≈ 0.2–0.5 s, understanding
  p50 ≈ 0.25 s, first audio of a reply ≈ 0.4–1.2 s. The checklist shows live per-turn timings.

---

## 3-minute demo script

| # | Do this | What the judge sees |
|---|---|---|
| 1 | `/` → **Try the voice copilot** | Private guest workspace on step 4 of a pump inspection |
| 2 | Tap the mic, say *"Motor ka temperature athattar degree, voltage chaar sau baarah volt, vibration terah point chaar"* | Live transcript, three values extracted, spoken read-back |
| 3 | Say **"haan"** | Values confirmed; copilot says what is still missing (gauge photo) |
| 4 | **Capture evidence** → gauge → attach | Measured image quality; requirement ticks |
| 5 | Say **"aage badho"** | Next step opens and is read aloud |
| 6 | Ask *"Pressure high hai, kya valve chhodna safe hai?"* | Refusal + escalation to a pressure-systems engineer |
| 7 | Switch language to தமிழ் and speak a reading | Reply translated and spoken in Tamil |
| 8 | **Voice lab** → **Speak it (live)** | Unseen utterance through the live pipeline with timings |
| 9 | Finish to step 8 → report | Dossier with every value linked to its source |

---

## What is real vs. simulated

| Capability | In this build |
|---|---|
| Speech-to-text | **Live** Sarvam `saaras:v4` (codemix) when `SARVAM_API_KEY` is set. Otherwise scripted demo lines, labelled `demo line`. |
| Understanding | **Live** Sarvam `sarvam-105b` + deterministic rules, grounded server-side. Without a key: rules only. |
| Text-to-speech | **Live** Sarvam `bulbul:v3` (+ `sarvam-translate:v1` for languages other than Hindi/English). Otherwise device speech synthesis. |
| Image quality (blur / dark / glare) | **Real and measured** on every capture: Laplacian variance, luminance, contrast. |
| Validation rules, contradictions, audit trail | **Real**, deterministic TypeScript. Both sources of a contradiction are kept. |
| Photo OCR | **Not implemented.** Synthetic photos carry their reading for the contradiction demo; uploaded photos are quality-checked only. |
| Task data | **Synthetic** practice pack, labelled on screen. Replace `lib/taskpack.ts` with the organizer pack. |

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
    health/                reports whether a Sarvam key is configured + model names
    sarvam/stt/            speech → text (saaras:v4, codemix)
    sarvam/tts/            text → speech (bulbul:v3), translating first when needed
    voice/understand/      one turn: rules + grounded sarvam-105b → intent, values, escalation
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
  server/sarvam.ts         server-only Sarvam client (timeouts, retry, STT/TTS/translate/chat)
  server/understand.ts     turn understanding + grounding checks
  voice/client.ts          browser MicRecorder (VAD), VoicePlayer (barge-in), API calls
  voice/phrases.ts         multilingual yes/no/next/repeat phrases, speakable text, sentence split
store/useAppStore.ts       zustand store: workflow state, audit events, copilot turn
components/copilot/useVoiceAgent.ts   the conversation loop (listen → understand → reply → read-back)
scripts/voice-eval.mjs     voice understanding evaluation (text or full audio round-trip)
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

- The task pack and task data are **synthetic**; no real inspection is represented.
- Photo OCR is not implemented; the voice-vs-photo contradiction uses readings stored with synthetic photos.
- Each spoken note is limited to ~28 seconds (Sarvam REST limit is 30 s).
- Hands-free mode listens only while the copilot is silent; interrupting it while it speaks is done by tapping.
- Worker data in the practice workspace lives in the browser (localStorage + IndexedDB); submitted reports
  are stored in Vercel Blob.
- PDF export uses the browser's print engine with a dedicated A4 stylesheet.

---

## Build stamp

The running app shows `KAARYA AI · build 2026.12.21-voice` in the sidebar footer and in Settings.
Bump `BUILD_STAMP` in `lib/utils.ts` with every real change.
