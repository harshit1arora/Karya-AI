# Kaarya AI · Techathon 7.0 readiness

The prototype can demonstrate guided documentation and reviewer corrections with fictional cases. The organizer-issued task pack and its reference outcomes have not been verified here. A completion percentage or predicted judging score would overstate the evidence.

## Local phases

Phase 6 covers the reviewer round trip. A reviewer can approve a report or return an editable section. Mira and Arin can read the request, accept the correction, retain the linked photo and ask for explicit resubmission confirmation. An unchanged clinical submission is rejected. The browser exercise used simulated transcripts and storage. Route tests used mocked identities and storage. A real two-account trial is still needed.

Phase 7 is the multilingual reliability pass defined for this iteration. Both characters share the same doctor conversation. The language picker includes Auto, English, Hindi, Hinglish and 13 additional options. Tamil, Telugu, Kannada, Punjabi, Marathi, Bengali, Gujarati, Malayalam, Urdu, Assamese, Nepali, Sindhi and Sanskrit have regional prompts for the core questions, recognition hints, confirmation words and report commands. Automatic detection is best effort. Shared scripts and short utterances can be ambiguous. Select a language explicitly for testing.

Recognition uses local Whisper. The regional path uses matching local browser voices for translated prompts when present. Without one, the screen retains the regional text and the spoken guidance falls back to English. Detailed report labels, some warnings, reviewer instructions and other profession dashboards still use English. This is guided documentation. It does not translate arbitrary conversation or make regulated decisions. Use fictional data only.

## Readiness by judging criterion

| Criterion | Weight | Evidence today | Acceptance work still needed |
| --- | ---: | --- | --- |
| Outcome quality | 25% | The practice doctor workflow gathers a concern, timeline, observation and expert question. The pump workflow separately demonstrates calculations and rules. | Select the single prescribed task. Implement its required fields, source types, thresholds and calculations in that same flow. Compare each dossier with the reference answer. |
| Indian speech | 20% | Local recognition, silence detection, confirmation, script handling and typed fallback. | Measure field accuracy, units, accents, language switches and false confirmations with consenting speakers on previously unseen examples. |
| Reliability and safe failure | 15% | Photo quality checks, limited reading comparisons, duration conflicts, missing-field checks, authority boundaries and human approval. | Test conflicting documents, unsupported readings, privacy and refusal wording in each language. Confirm that unsupported inputs remain unresolved. |
| Technical execution | 15% | Device drafts, versioned reports, reviewer permissions, evidence links and audit events. | Validate recovery across actual devices and accounts. Verify photo and voice access controls, retention and retrieval. The current audit history is not independently tamper-proof. |
| Evidence and evaluation | 10% | Local regression tests, synthetic fixtures and prior baseline measurements. | Record the full task demonstration with Indian speech and conflicting or unreadable evidence. Include failures and corrected outcomes. |
| Latency and cost | 10% | Local CPU execution without a new paid service. Three transcription times are recorded below. | Measure cold and warm end-to-end latency at p50 and p95, retries and actual per-task cost on the target device. |
| Unseen scenario | 5% | Synthetic task fixtures only. | Run an unseen organizer task without editing prompts or reference answers during the run. |

## Reproducible checks and limitations

- Run npm test and npm run typecheck in the app directory. The regional tests check all 13 language codes, day expressions, conflicting values, exact native commands and preservation of typed evidence. They mock transcription and do not measure recognition accuracy.
- Local browser checks exercised the language menu at 390 pixels, a typed Tamil handoff through report review and a delayed transcript arriving after typing began. The preview used isolated fixture storage.
- Three existing clips sent to the local Whisper Small service in automatic mode produced “बारह घंटे से” in 24.42 s, “पेशेंट को चार दिन से फीवर है” in 7.35 s and “40 minutes ago” in 4.44 s. These timings include local service processing, exclude response playback and are too few to predict typical performance.
- The historical development benchmark in README.md recorded 2 of 13 synthetic durations for the earlier Base configuration and 8 of 13 for the tuned Small setup. This was a tuning set. The new languages have no measured native-speaker accuracy yet.
- The doctor report stores confirmed text, photos and voice sources. It does not produce calibrated per-field confidence. The separate maintenance dossier has confidence and JSON export. Full forms and document extraction, confidence reporting and an exportable final dossier need verification in the selected organizer flow.

## Suggested demonstration

Use fictional evidence in the organizer-defined task. Speak a code-mixed observation and confirm its number and unit. Attach an unreadable image and show the retake request. Supply a conflicting value and show that submission is blocked. Correct the source, ask for a professional conclusion and show escalation. Review the evidence links, submit, request a specific correction from a different reviewer account, resubmit and show approval. Record the elapsed time and any recognition mistakes.

## Phase 8 · Local speech measurements

Both characters share the same microphone worklet and recognition service. The local worker warms Whisper with a generated tone. Hindi recognition and multilingual decoding can overlap. A tentative Hindi quantity with a strong unit gets a verification prompt. No report field is saved from speech without confirmation. Only a fixed list of public prompts is eligible for reuse by the local speech synthesizer.

The development comparison used the same 16 existing synthetic clips on the local machine, posted sequentially to the loopback transcription endpoint with automatic language selection. The order was fixed. The set contains 13 duration cases and three other utterances. Clips were used during development, so these figures do not estimate performance on new speakers.

| Measure | Start of Phase 8 | Revised worker |
| --- | ---: | ---: |
| Median transcription | 3.66 s | 2.08 s |
| Mean transcription | 3.93 s | 3.34 s |
| Slowest transcription | 6.06 s | 11.32 s |
| Correct normalized durations | 11/13 | 12/13 |
| Durations invented on the three other utterances | 0 | 0 |

The six-day code-mixed clip still lost its unit. The application asks for clarification on this transcript. The slower worst case needs further attention. The timings exclude microphone endpoint detection, reply synthesis and playback. They are separate from the earlier 13-clip tuning figures in the README.

The local browser harness used a prerecorded Hindi duration through Chromium's microphone input. Mira on desktop and Arin at mobile width both displayed the 12-hour transcript and played a confirmation through local synthesis. No Sarvam request was made. Regional number and unit tests exercise text parsing. They do not establish native-speaker recognition accuracy for the 13 additional languages.

Run the Python checks with python -B -m unittest scripts.test_local_voice from the project root using the prepared speech environment. The front-end checks run with npm test and npm run typecheck.
