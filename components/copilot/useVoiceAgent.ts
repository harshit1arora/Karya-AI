"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { detectEscalation } from "@/lib/nlu";
import { TASK_PACK, getField, getStep } from "@/lib/taskpack";
import { requirements } from "@/lib/step-requirements";
import { STEP_PROMPTS } from "@/lib/i18n";
import { uid, nowISO } from "@/lib/utils";
import { MicError, MicRecorder, VoicePlayer, speakWithDevice, synthesize, transcribe, understandTurn } from "@/lib/voice/client";
import { isWait, quickIntent, questionOrNegatedControl, splitForSpeech } from "@/lib/voice/phrases";
import type { OrbState } from "./VoiceOrb";
import type { LangCode, Task } from "@/lib/types";

export interface PendingValue {
  fieldId: string;
  value: string | number;
  unit?: string;
}

export interface VoiceMetrics {
  sttMs?: number;
  understandMs?: number;
  ttsMs?: number;
  engine?: string;
}

const DEMO_LINES: Record<string, string> = {
  S1: "Haan main site par hoon, equipment ID PMP 2041 hai.",
  S3: "Motor ke side mein thoda oil leakage dikh raha hai, leakage minor hai.",
  S4: "Motor ka temperature seventy-eight degrees Celsius hai, supply voltage 412 volt aur vibration 13.4 mm/s hai.",
  S5: "Service log ke hisaab se run hours 1620 ghante hain.",
  S7: "Bearing noise DE side par hai, thoda seep bhi dikh raha hai.",
};

/** What the current step still needs, in the worker's language. */
export function missingLabels(task: Task, stepId: string, lang: LangCode): string[] {
  const step = getStep(stepId);
  if (!step) return [];
  const hi = lang === "hi-IN";
  return requirements(task, step)
    .filter((c) => !c.done)
    .map((c) => {
      const field = step.fieldIds.map(getField).find((f) => f?.label === c.label);
      if (field) return hi ? field.labelHi : field.label;
      if (c.label.startsWith("Resolve")) return hi ? "विरोधाभासी रीडिंग सुलझाएँ" : "resolve the conflicting readings";
      return hi ? EVIDENCE_HI[c.label] ?? `फोटो: ${c.label}` : `photo: ${c.label}`;
    });
}

export const EVIDENCE_HI: Record<string, string> = {
  "Equipment wide shot": "उपकरण की पूरी फोटो",
  "Nameplate close-up": "नेमप्लेट की नज़दीकी फोटो",
  "Leak area photograph": "रिसाव वाली जगह की फोटो",
  "Gauge / display reading": "गेज / डिस्प्ले रीडिंग की फोटो",
  "Service log page": "सर्विस लॉग पेज की फोटो",
};

/** "Motor temperature has two values: 78 °C and 87 °C. Which is correct?" */
function conflictQuestion(t: Task | undefined, hi: boolean): string | null {
  const c = t?.conflicts.find((x) => !x.resolved);
  if (!c) return null;
  const f = getField(c.fieldId);
  const vals = c.values.map((v) => `${v.value}${v.unit ? ` ${v.unit}` : ""}`);
  return hi
    ? `${f?.labelHi ?? c.fieldId} के दो अलग मान हैं: ${vals.join(" और ")}। कौन सा सही है? सही मान बोलिए।`
    : `${f?.label ?? c.fieldId} has two different values: ${vals.join(" and ")}. Which one is correct? Say the correct value.`;
}

function replyLangOf(lang: LangCode): "hi-IN" | "en-IN" {
  return lang === "hi-IN" ? "hi-IN" : "en-IN";
}

export function useVoiceAgent(opts: { taskId: string; lang: LangCode; liveApi: boolean; onAdvance: () => boolean }) {
  const { taskId, lang, liveApi } = opts;
  const [state, setStateRaw] = useState<OrbState>("ready");
  const [level, setLevel] = useState(0);
  const [handsFree, setHandsFreeState] = useState(false);
  const [status, setStatus] = useState("");
  const [heard, setHeard] = useState("");
  const [metrics, setMetrics] = useState<VoiceMetrics>({});
  const [pending, setPendingState] = useState<PendingValue[]>([]);

  const mic = useRef<MicRecorder | null>(null);
  const player = useRef<VoicePlayer | null>(null);
  const session = useRef(0);
  const running = useRef(false);
  const bargeIn = useRef(false);
  const misses = useRef(0);
  const unclear = useRef(0);
  const stateRef = useRef<OrbState>("ready");
  const handsFreeRef = useRef(false);
  const pendingRef = useRef<PendingValue[]>([]);
  const langRef = useRef(lang);
  const advanceRef = useRef(opts.onAdvance);
  advanceRef.current = opts.onAdvance;
  langRef.current = lang;

  const setState = (s: OrbState) => {
    stateRef.current = s;
    setStateRaw(s);
  };
  const setPending = (p: PendingValue[]) => {
    pendingRef.current = p;
    setPendingState(p);
  };
  const getMic = () => (mic.current ??= new MicRecorder());
  const getPlayer = () => (player.current ??= new VoicePlayer());
  const notify = (text: string, tone: "ok" | "warn" | "bad" | "info" = "info") => useAppStore.getState().notify(text, tone);
  const task = () => useAppStore.getState().tasks.find((t) => t.id === taskId);

  useEffect(() => {
    try {
      const v = localStorage.getItem("karya-handsfree") === "1";
      handsFreeRef.current = v;
      setHandsFreeState(v);
    } catch {}
    return () => {
      session.current++;
      mic.current?.close();
      player.current?.stop();
    };
  }, []);

  // restore an unanswered read-back after a reload: last copilot message of the
  // step asked for confirmation and those values are still unconfirmed
  const currentStepId = useAppStore((st) => st.tasks.find((t) => t.id === taskId)?.currentStepId);
  useEffect(() => {
    const t = task();
    if (!t || !currentStepId) return;
    const last = [...t.messages].reverse().find((m) => m.stepId === currentStepId && m.role !== "system");
    if (last?.role === "copilot" && (last.kind === "confirmation" || last.kind === "warning") && last.meta?.extracted?.length) {
      const open = last.meta.extracted.filter((v) => {
        const f = t.fields[v.fieldId];
        return f && f.state !== "confirmed" && String(f.value) === String(v.value);
      });
      setPending(open.map((v) => ({ fieldId: v.fieldId, value: v.value, unit: v.unit })));
    } else setPending([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId, currentStepId]);

  const setHandsFree = useCallback((v: boolean) => {
    handsFreeRef.current = v;
    setHandsFreeState(v);
    try {
      localStorage.setItem("karya-handsfree", v ? "1" : "0");
    } catch {}
  }, []);

  // ---- speaking -------------------------------------------------------------

  const speak = useCallback(
    async (text: string, sourceLang: string, messageId?: string): Promise<"ended" | "stopped" | "error"> => {
      if (!text.trim()) return "ended";
      const my = session.current;
      setState("speaking");
      setStatus("");
      const l = langRef.current;
      let result: "ended" | "stopped" | "error" = "ended";
      try {
        if (liveApi) {
          // sentence-by-sentence: the first sentence starts playing while the rest are generated
          const chunks = splitForSpeech(text);
          const outs = chunks.map((c) => synthesize(c, l, sourceLang));
          void Promise.all(outs).then((all) => {
            const spoken = all.map((o) => o.text).join(" ");
            if (all.every(o=>o.src) && messageId && spoken && spoken !== text && sourceLang !== l) useAppStore.getState().patchMessage(taskId, messageId, spoken, l);
          });
          for (let i = 0; i < outs.length; i++) {
            const out = await outs[i];
            if (my !== session.current) return "stopped";
            if (i === 0) setMetrics((m) => ({ ...m, ttsMs: out.latencyMs }));
            const r = out.src ? await getPlayer().play(out.src) : (await speakWithDevice(out.text, sourceLang)) ? "ended" : "error";
            if (r === "stopped") {
              result = "stopped";
              break;
            }
            if (r === "error") result = "error";
          }
        } else {
          result = (await speakWithDevice(text, sourceLang)) ? "ended" : "error";
        }
      } finally {
        if (my === session.current && stateRef.current === "speaking") setState("ready");
      }
      return result;
    },
    [liveApi, taskId],
  );

  // ---- one understood turn ----------------------------------------------------

  const handleTranscript = useCallback(
    async (transcript: string, meta: { audio?:string; sttMs?: number; typed?: boolean; simulated?: boolean }): Promise<{ text: string; messageId?: string; advanced?: boolean; pause?: boolean } | null> => {
      const t = task();
      if (!t) return null;
      const store = useAppStore.getState();
      const l = langRef.current;
      const rl = replyLangOf(l);
      const hi = rl === "hi-IN";
      const stepId = t.currentStepId;
      setHeard(transcript);
      const owner=session.current;
      const authority=detectEscalation(transcript,TASK_PACK.escalationTriggers).isEscalation;
      const quick=quickIntent(transcript);
      if (!authority && isWait(transcript)) {
        return { text: hi ? "ठीक है, मैं रुकता हूँ। तैयार हों तो माइक दबाइए।" : "Okay, I'll wait. Tap the mic when you're ready.", pause: true };
      }
      setState("processing");
      setStatus(hi ? "समझ रहा हूँ…" : "Understanding…");

      const u = !authority && !quick && liveApi && !meta.simulated
        ? await understandTurn({ transcript, lang: l, stepId, pending: pendingRef.current, missing: missingLabels(t, stepId, l) })
        : null;
      if (owner!==session.current) return null;
      const intent = authority || u?.escalation ? "authority" : quick ??
        (questionOrNegatedControl(transcript) ? "question" :
          u && ["confirm_yes","confirm_no","next_step"].includes(u.intent) ? "other" : u?.intent);
      if (u) setMetrics((m) => ({ ...m, understandMs: u.latencyMs, engine: u.engine, sttMs: meta.sttMs ?? m.sttMs }));
      else setMetrics((m) => ({ ...m, understandMs: undefined, engine: "rules (offline)", sttMs: meta.sttMs ?? m.sttMs }));

      const pend = pendingRef.current;

      if (intent === "confirm_yes" && pend.length) {
        for (const p of pend) store.confirmField(taskId, p.fieldId);
        setPending([]);
        const left = missingLabels(task()!, stepId, l);
        let text = hi ? "धन्यवाद, पुष्टि हो गई।" : "Thank you, confirmed.";
        text += left.length
          ? hi
            ? ` अब बाकी है: ${left.join(", ")}।`
            : ` Still needed: ${left.join(", ")}.`
          : hi
            ? " यह चरण पूरा हो गया। आगे बढ़ने के लिए 'आगे' बोलिए।"
            : " This step is complete. Say 'next' to continue.";
        return { text, messageId: store.addExchange(taskId, transcript, text, { kind: "info", simulated: meta.simulated }) };
      }

      if (intent === "confirm_no" && pend.length) {
        for (const p of pend) store.rejectField(taskId, p.fieldId);
        setPending([]);
        const text = hi
          ? "ठीक है, मैंने वह मान हटा दिया। कृपया सही मान दोबारा बोलिए।"
          : "Okay, I have removed that value. Please say the correct value again.";
        return { text, messageId: store.addExchange(taskId, transcript, text, { kind: "prompt", simulated: meta.simulated }) };
      }

      if ((intent === "confirm_yes" || intent === "confirm_no") && !pend.length) {
        // a bare "haan / theek hai" with nothing waiting for confirmation
        const left = missingLabels(t, stepId, l);
        const text = left.length
          ? hi
            ? `ठीक है। अब बताइए: ${left.join(", ")}।`
            : `Okay. Next, please tell me: ${left.join(", ")}.`
          : hi
            ? "ठीक है। यह चरण पूरा है — आगे बढ़ने के लिए 'आगे' बोलिए।"
            : "Okay. This step is complete — say 'next' to continue.";
        return { text, messageId: store.addExchange(taskId, transcript, text, { kind: "info" }) };
      }

      if (intent === "repeat") {
        const last = [...t.messages].reverse().find((m) => m.role === "copilot" && m.stepId === stepId);
        const text = last?.text ?? (hi ? STEP_PROMPTS[stepId]?.hi : STEP_PROMPTS[stepId]?.en) ?? "";
        return { text };
      }

      if (intent === "next_step") {
        if (pend.length) {
          const text = hi ? "पहले पिछला मान पुष्टि करें: हाँ या नहीं?" : "Please confirm the last value first: yes or no?";
          return { text, messageId: store.addExchange(taskId, transcript, text, { kind: "confirmation" }) };
        }
        const left = missingLabels(t, stepId, l);
        if (!left.length) {
          store.addExchange(taskId, transcript, hi ? "ठीक है, अगले चरण पर चलते हैं।" : "Okay, moving to the next step.", { kind: "info" });
          return { text: "", advanced: advanceRef.current() };
        }
        const text = hi ? `आगे बढ़ने से पहले यह बाकी है: ${left.join(", ")}।` : `Before moving on, this is still needed: ${left.join(", ")}.`;
        return { text, messageId: store.addExchange(taskId, transcript, text, { kind: "warning" }) };
      }

      if (intent === "question") {
        const step = getStep(stepId);
        const left = missingLabels(t, stepId, l);
        const text =
          u?.answer ||
          (hi
            ? `इस चरण में: ${step?.instructionHi ?? ""}${left.length ? ` बाकी है: ${left.join(", ")}।` : ""}`
            : `In this step: ${step?.instruction ?? ""}${left.length ? ` Still needed: ${left.join(", ")}.` : ""}`);
        return { text, messageId: store.addExchange(taskId, transcript, text, { kind: "info" }) };
      }

      if (intent === "other" && !u?.values.length) {
        const left = missingLabels(t, stepId, l);
        const text = hi
          ? `मैंने सुना: "${transcript}"। इसमें कोई रीडिंग नहीं मिली।${left.length ? ` कृपया बताइए: ${left.join(", ")}।` : ""}`
          : `I heard: "${transcript}". I did not find a reading in it.${left.length ? ` Please tell me: ${left.join(", ")}.` : ""}`;
        return { text, messageId: store.addExchange(taskId, transcript, text, { kind: "prompt" }) };
      }

      // spoken choice between two conflicting readings ("87 sahi hai")
      const openConflicts = t.conflicts.filter((c) => !c.resolved);
      // only in the resolution step, where the copilot has asked which value is right
      if (stepId === "S7" && openConflicts.length && u?.values.length && !u.escalation) {
        const chosen: string[] = [];
        for (const v of u.values) {
          const c = openConflicts.find((x) => x.fieldId === v.fieldId && x.values.some((y) => Number(y.value) === Number(v.value)));
          const pick = c?.values.find((y) => Number(y.value) === Number(v.value));
          if (c && pick) {
            store.resolveConflict(taskId, c.id, pick.evidenceId);
            const f = getField(c.fieldId);
            chosen.push(`${(hi ? f?.labelHi : f?.label) ?? c.fieldId} ${pick.value}${pick.unit ? ` ${pick.unit}` : ""}`);
          }
        }
        if (chosen.length) {
          setPending([]);
          const left = missingLabels(task()!, stepId, l);
          const text =
            (hi
              ? `ठीक है, ${chosen.join(", ")} रखा गया। दूसरा मान ऑडिट रिकॉर्ड में सुरक्षित है।`
              : `Okay, keeping ${chosen.join(", ")}. The other value stays in the audit record.`) +
            (left.length ? (hi ? ` अब बाकी है: ${left.join(", ")}।` : ` Still needed: ${left.join(", ")}.`) : "");
          return { text, messageId: store.addExchange(taskId, transcript, text, { kind: "info" }) };
        }
      }

      // observation / authority, or offline rules when the server is unreachable
      const r = store.submitUtterance(taskId, transcript, {
        audio:meta.audio,
        simulated: !!meta.simulated,
        values: u?.values,
        escalation: u ? u.escalation : undefined,
        askConfirm: true,
        latencyMs: meta.sttMs,
        engine: u?.engine ?? "rules",
      });
      if (!r) return null;
      setPending(!r.escalated && r.found.length ? r.found.map((v) => ({ fieldId: v.fieldId, value: v.value, unit: v.unit })) : []);
      if (r.escalated) notify(hi ? "विशेषज्ञ को भेजा गया" : "Escalated to a qualified expert", "warn");
      return { text: r.reply, messageId: r.messageId };
    },
    [liveApi, taskId],
  );

  // ---- listening ----------------------------------------------------------------

  /** Listen for one utterance and handle it. Returns whether the loop may continue. */
  const listenTurn = useCallback(async (): Promise<"continue" | "listen" | "stop"> => {
    const my = session.current;
    const l = langRef.current;
    const hi = l === "hi-IN";
    const t = task();
    if (!t) return "stop";

    if (!liveApi) {
      // labelled demo pipeline (no key): use the scripted utterance for this step
      setState("processing");
      await new Promise((r) => setTimeout(r, 500));
      if (my!==session.current) return "stop";
      const line = DEMO_LINES[t.currentStepId];
      if (!line) {
        setState("unclear");
        setStatus(hi ? "इस चरण के लिए डेमो वाक्य नहीं है — टाइप करें" : "No demo line for this step — type instead");
        return "stop";
      }
      const out = await handleTranscript(line, { simulated: true });
      if (out?.text) await speak(out.text, replyLangOf(l), out.messageId);
      return "stop";
    }

    try {
      await getMic().open();
    } catch (e) {
      if (my!==session.current) return "stop";
      const kind = e instanceof MicError ? e.kind : "unsupported";
      setState("interrupted");
      const msgs: Record<string, string> = {
        denied: hi ? "माइक्रोफ़ोन की अनुमति दें (एड्रेस बार में 🔒 पर क्लिक करें)। तब तक टाइप करें।" : "Allow microphone access (click the 🔒 in the address bar). You can type meanwhile.",
        "no-device": hi ? "कोई माइक्रोफ़ोन नहीं मिला। टाइप करके बताइए।" : "No microphone found. Please type instead.",
        busy: hi ? "माइक्रोफ़ोन किसी और ऐप में चल रहा है।" : "Another app is using the microphone.",
        insecure: hi ? "माइक्रोफ़ोन के लिए https चाहिए।" : "The microphone needs an https page.",
        unsupported: hi ? "यह ब्राउज़र रिकॉर्ड नहीं कर सकता। टाइप करें।" : "This browser cannot record. Please type.",
      };
      setStatus(msgs[kind] ?? msgs.unsupported);
      notify(msgs[kind] ?? msgs.unsupported, "warn");
      return "stop";
    }
    if (my !== session.current) return "stop";

    setState("listening");
    setStatus(hi ? "बोलिए… रुकते ही मैं समझ लूँगा" : "Speak… I'll process when you pause");
    const rec = await getMic().record({ onLevel: setLevel });
    setLevel(0);
    if (rec.cancelled || my !== session.current) return "stop";

    if (rec.noSpeech) {
      misses.current++;
      setState("unclear");
      setStatus(hi ? "कुछ सुनाई नहीं दिया। माइक के पास बोलिए।" : "I didn't hear anything. Speak closer to the mic.");
      if (handsFreeRef.current && misses.current < 2) return "listen";
      misses.current = 0;
      return "stop";
    }
    misses.current = 0;

    setState("processing");
    setStatus(hi ? "सुन रहा हूँ… (Sarvam)" : "Transcribing… (Sarvam)");
    const stt = await transcribe(rec.blob, l);
    if (my !== session.current) return "stop";
    setMetrics((m) => ({ ...m, sttMs: stt.latencyMs }));
    if (stt.error) {
      setState("interrupted");
      setStatus(stt.error);
      notify(stt.error, "bad");
      return "stop";
    }
    if (!stt.transcript) {
      setState("unclear");
      const text = hi ? "माफ़ कीजिए, साफ़ समझ नहीं आया। कृपया दोबारा बोलिए।" : "Sorry, I couldn't make that out. Please say it again.";
      setStatus(text);
      await speak(text, replyLangOf(l));
      if (my!==session.current) return "stop";
      unclear.current++;
      if (unclear.current >= 2) {
        unclear.current = 0;
        return "stop";
      }
      return "listen";
    }

    unclear.current = 0;
    const audio=await new Promise<string|undefined>(resolve=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result));
      reader.onerror=()=>resolve(undefined);
      reader.readAsDataURL(rec.blob);
    });
    if (my !== session.current) return "stop";
    const out = await handleTranscript(stt.transcript, { audio, sttMs: stt.latencyMs });
    if (my !== session.current || !out) return "stop";
    if (out.advanced) return "stop"; // the new step's prompt takes over
    if (out.pause) {
      await speak(out.text, replyLangOf(l));
      return "stop";
    }
    if (out.text) {
      const r = await speak(out.text, replyLangOf(l), out.messageId);
      if (my!==session.current) return "stop";
      if (r === "stopped") {
        if (bargeIn.current) {
          bargeIn.current = false;
          return "listen";
        }
        return "stop";
      }
    }
    return pendingRef.current.length > 0 ? "listen" : "continue";
  }, [handleTranscript, liveApi, speak]);

  const loop = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    const my = ++session.current;
    try {
      // "listen": always listen again (read-back answer, barge-in, retry)
      // "continue": listen again only in hands-free mode
      for (let turns = 0; turns < 40 && my === session.current; turns++) {
        const r = await listenTurn();
        if (r === "stop") break;
        if (r === "continue" && !handsFreeRef.current) break;
      }
    } finally {
      if (my === session.current) {
        running.current = false;
        if (!handsFreeRef.current) mic.current?.close();
        if (stateRef.current === "listening" || stateRef.current === "processing") setState("ready");
      }
    }
  }, [listenTurn]);

  // ---- public controls ---------------------------------------------------------

  /** The orb: start / stop & send / interrupt the copilot. */
  const press = useCallback(() => {
    getPlayer().unlock();
    const s = stateRef.current;
    if (s === "listening") {
      getMic().stop();
      return;
    }
    if (s === "processing") return;
    if (s === "speaking") {
      bargeIn.current = true;
      getPlayer().stop();
      if (!running.current) {
        bargeIn.current = false;
        void loop();
      }
      return;
    }
    void loop();
  }, [loop]);

  /** Stop listening and speaking entirely. */
  const halt = useCallback(() => {
    session.current++;
    running.current = false;
    mic.current?.cancel();
    mic.current?.close();
    player.current?.stop();
    setLevel(0);
    setState("ready");
    setStatus("");
  }, []);

  /** Typed observation: same understanding pipeline, no speech-to-text. */
  const sendText = useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      getPlayer().unlock();
      session.current++;
      mic.current?.cancel();
      player.current?.stop();
      running.current = false;
      const my = session.current;
      const out = await handleTranscript(text.trim(), { typed: true });
      if (my !== session.current || !out) return;
      if (out.text) await speak(out.text, replyLangOf(langRef.current), out.messageId);
      if (my!==session.current) return;
      if (out.pause || out.advanced) {
        if (my === session.current && stateRef.current !== "speaking") setState("ready");
        mic.current?.close();
        return;
      }
      if (my === session.current && (handsFreeRef.current || pendingRef.current.length)) void loop();
      else if (my === session.current && stateRef.current !== "speaking") setState("ready");
    },
    [handleTranscript, loop, speak],
  );

  /** Tap Yes / No on a read-back card. */
  const answerPending = useCallback(
    async (yes: boolean) => {
      const hi = langRef.current === "hi-IN";
      await sendText(yes ? (hi ? "हाँ" : "yes") : hi ? "नहीं" : "no");
    },
    [sendText],
  );

  /** Post and speak the opening prompt of a step; then keep listening in hands-free mode. */
  const promptStep = useCallback(
    async (stepId: string, opts2: { listenAfter?: boolean } = {}) => {
      const p = STEP_PROMPTS[stepId];
      if (!p) return;
      getPlayer().unlock();
      const rl = replyLangOf(langRef.current);
      const cq = stepId === "S7" ? conflictQuestion(task(), rl === "hi-IN") : null;
      const text = (rl === "hi-IN" ? p.hi : p.en) + (cq ? ` ${cq}` : "");
      const id = uid("m");
      useAppStore.setState((s) => ({
        tasks: s.tasks.map((t) =>
          t.id !== taskId
            ? t
            : { ...t, messages: [...t.messages, { id, role: "copilot" as const, kind: "prompt" as const, text, at: nowISO(), stepId, lang: rl }] },
        ),
      }));
      setPending([]);
      session.current++;
      mic.current?.cancel();
      running.current = false;
      const owner=session.current;
      const r = await speak(text, rl, id);
      if (owner!==session.current) return;
      if ((opts2.listenAfter || handsFreeRef.current) && r !== "error") void loop();
    },
    [loop, speak, taskId],
  );

  /** Replay any earlier copilot message. */
  const replay = useCallback(
    async (text: string, messageLang?: string) => {
      getPlayer().unlock();
      session.current++;
      mic.current?.cancel();
      running.current = false;
      await speak(text, messageLang ?? replyLangOf(langRef.current));
    },
    [speak],
  );

  return { state, level, handsFree, setHandsFree, status, heard, metrics, pending, press, halt, sendText, answerPending, promptStep, replay };
}
