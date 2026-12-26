"use client";
import { useRef, useState, useEffect } from "react";
import {Chats} from "./Chats";
import Link from "next/link";
import { useAppStore } from "@/store/useAppStore";
import {
  ClipboardList,
  Moon,
  Sun,
  UserRound,
  NotebookText,
  Mic,
  Square,
  ArrowUp,
  Camera,
  Rotate3D,
  Volume2,
  VolumeX,
  X,
  Maximize,
} from "lucide-react";
import {CompanionSwitch,useSessionVoice} from "./CompanionSwitch";
import { Companion } from "./Companion";
import { PhotoProof } from "./PhotoProof";
import { comparePhoto, photoIssue, type Mark } from "@/lib/photo-review";
import { Guidance } from "./Guidance";
import type { Profile } from "@/lib/professions";
import type { Task } from "@/lib/types";
import {
  consultPack,
  newCase,
  recordTurn,
  timelineConflict,
} from "@/lib/consult";
import { articulate, speechShapes, playbackShape } from "@/lib/articulation";
import lines from "@/lib/lines.json";
import { responseFor, promptFor, type Line } from "@/lib/dialogue";
import {
  dataURL,
  transcribeNote,
  localDictation,
  localAppVoice,
} from "@/lib/clip";
import { analyzeFile } from "@/lib/image-quality";
import { blocker } from "@/lib/report-policy";
import { workspaceId } from "@/lib/workspace-key";
import "./doctor.css";
import { compose, languageOf, correction } from "@/lib/converse";
import { durations } from "@/lib/duration";
import { openVoice, command, type Language } from "@/lib/liveVoice";
import {
  speechChunks,
  reportIntent,
  reportSpeech,
  revision,
} from "@/lib/report-voice";
import { recognize, voiceReply, mouthTrack,understandCompanion,consentText } from "@/lib/voice/companion";
import {
  regions,
  regional,
  isRegional,
  scriptOf,
  nativeAction,
  promptIn,
  type Regional,
} from "@/lib/regional";
import indic from "@/lib/indic.json";

export function Doctor({
  openChecklist,onSwitch,
  reviewer,
  profile,
  task,
  save,
  error,
}: {
  reviewer?: boolean;
  openChecklist?:()=>void;
  onSwitch?:(name:"Mira"|"Arin")=>void;
  profile: Profile;
  task?: Task;
  save: (t: Task, requireDraft?: boolean) => Promise<void>;
  error: string;
}) {
  const [character,setCharacter]=useState(profile.character);
  const history=useRef<string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [retrySave, setRetrySave] = useState(false);
  const [initial] = useState(newCase),
    t = task ?? initial,
    closed = ["Reviewed", "Expert Review"].includes(t.state);
  const [edit, setEdit] = useState<number | null>(null),
    [notes, show] = useState(false),
    [guide, illustrate] = useState(false),
    dark = useAppStore((s) => s.theme === "dark"),
    [muted, mute] = useState(false),
    [busy, wait] = useState(false),
    [notice, tell] = useState(""),
    [listening, listen] = useState(false),
    [preparing, prepare] = useState(false),
    [speaking, talk] = useState(false);
  const [marks, mark] = useState<Mark[]>([]);
  const [checked, check] = useState(false);
  const [photoOpen, openPhoto] = useState(false);
  const [scanMessage, scan] = useState("");
  const [text, write] = useState(""),
    [photo, attach] = useState(""),
    [clip, record] = useState(""),
    [reply, setReply] = useState<Line | null>(null);
  const allowSpeech = useRef<boolean | null>(null);
  const panel = useRef<HTMLDivElement>(null),
    player = useRef<HTMLAudioElement | null>(null),
    mic = useRef<MediaRecorder | null>(null),
    alive = useRef(true),
    raf = useRef(0),
    turnNumber = useRef(0),
    mouth = useRef<import("@/lib/portrait").Articulation>({
      open: 0,
      round: 0,
    });
  const brief = profile.guidance === "Keep it brief",
    index = closed
      ? 4
      : consultPack.steps.findIndex((s) => s.id === t.currentStepId),
    i = edit ?? index;
  const request = t.changeRequest;
  const requested = consultPack.fields.findIndex(
    (f) => f.stepId === request?.stepId,
  );
  const needsFix =
    requested >= 0 && t.stepStatus[request!.stepId] !== "completed";
  const report = {
      ...t,
      stepStatus: { ...t.stepStatus, C5: "completed" as const },
    },
    issue = timelineConflict(t)
      ? "The durations differ. Edit the concern or timeline to clarify."
      : blocker(report),
    locked = busy || listening || saving;
  const photoProblem = photoIssue(t);
  const mismatch = comparePhoto(marks, [
    text,
    ...[0, 1, 2]
      .filter((j) => j !== i)
      .map((j) => String(t.fields["entry" + j]?.value ?? "")),
  ]);
  const conflict = timelineConflict(t);
  const missing = consultPack.fields.findIndex((f) => !t.fields[f.id]);
  const draft = !!(text || clip || photo) || edit !== null;
  useEffect(() => {
    if (notes) dialog.current?.showModal();
    else permission.current = null;
  }, [notes]);
  const line = closed
    ? "sent"
    : (reply ??
      (timelineConflict(t) && edit === null
        ? "conflict"
        : promptFor(i, brief)));
  const cloudReady = useAppStore((s) => s.liveApi);
  const [cloud, setCloud] = useSessionVoice(cloudReady);
  const [live, setLive] = useState(false),
    [available, availableOn] = useState(false),
    [language, choose] = useState<Language>("auto"),
    [heard, setHeard] = useState("");
  const session = useRef<Awaited<ReturnType<typeof openVoice>> | null>(null),
    turnHandler = useRef<(b: Blob) => void>(() => {}),
    dialect = useRef<Language>("en"),
    generation = useRef(0),
    pending = useRef<AbortController | null>(null);
  const [selection, selectLanguage] = useState<Language | Regional>("auto");
  const region = useRef<Regional | undefined>(undefined);
  const [activeRegion, displayRegion] = useState<Regional>();
  const nativeSpeech = useRef<SpeechSynthesisUtterance | null>(null);
  const [deviceVoices, setDeviceVoices] = useState<SpeechSynthesisVoice[]>([]);
  function activate(code?: Regional) {
    region.current = code;
    displayRegion(code);
    if (code) dialect.current = "en";
  }
  useEffect(() => {
    if (!window.speechSynthesis) return;
    const refresh = () =>
      setDeviceVoices(
        window.speechSynthesis.getVoices().filter((v) => v.localService),
      );
    refresh();
    window.speechSynthesis.addEventListener("voiceschanged", refresh);
    return () =>
      window.speechSynthesis.removeEventListener("voiceschanged", refresh);
  }, []);
  const [spoken, setSpoken] = useState<Language>("en");
  const talkingUser = useRef(false);
  const speechRequest = useRef<AbortController | null>(null);
  const [dynamic, setDynamic] = useState("");
  const caption =
    dynamic ||
    (spoken === "en" ? lines[line] : indic[line][spoken === "hi" ? 0 : 2]);
  const permission = useRef<{ revision: string; until: number } | null>(null);
  const sending = useRef(false);
  function endVoice() {
    permission.current = null;
    talkingUser.current = false;
    generation.current++;
    pending.current?.abort();
    pending.current = null;
    session.current?.close();
    session.current = null;
    setLive(false);
    listen(false);
    wait(false);
    stop();
    setHeard("");
  }
  useEffect(() => {
    availableOn(
      cloudReady ||
        localAppVoice() ||
        [
          "http://127.0.0.1:4183",
          "http://127.0.0.1:4184",
          "http://127.0.0.1:4185",
          "http://127.0.0.1:4186",
        ].includes(location.origin),
    );
  }, [cloudReady]);
  useEffect(() => {
    const hide = () => {
      if (document.hidden && session.current) endVoice();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      generation.current++;
      pending.current?.abort();
      session.current?.close();
      session.current = null;
    };
  }, []);
  useEffect(() => {
    if (closed) {
      if (session.current) {
        session.current.close();
        session.current = null;
        setLive(false);
        listen(false);
      }
      return;
    }
    session.current?.update(speaking, !saving && (!busy || !!pending.current));
  }, [speaking, busy, saving, live, notes, closed, i]);
  async function begin() {
    if (session.current) {
      endVoice();
      return;
    }
    if (!cloud && !localDictation()) {
      tell("Select Sarvam voice to start hands-free listening.");
      return;
    }
    tell("");
    wait(true);
    const n = ++generation.current;
    try {
      const connection = await openVoice(
        () => {
          talkingUser.current = true;
          generation.current++;
          pending.current?.abort();
          wait(false);
          stop();
          listen(true);
          setHeard("");
          tell("");
        },
        (blob) => turnHandler.current(blob),
        endVoice,
      );
      if (n !== generation.current || document.hidden) {
        connection.close();
        return;
      }
      session.current = connection;
      setLive(true);
      mute(false);
    } catch {
      tell("Allow microphone access in Chrome or Edge, or type your note.");
    } finally {
      if (n === generation.current) wait(false);
    }
  }
  async function converse(input:string,result:Line|null,signal:AbortSignal){
    // The clinician boundary, identifier screen and pending confirmations always win.
    if(!cloud||region.current||i<0||i>3||clip||photo||(result&&!["uncertain","guide","who"].includes(result)))return false;
    try{
      const ai=await understandCompanion(character,input,"doctor",i,i,caption,signal);
      if(signal.aborted||!alive.current)return true;
      if(ai.kind==="reply"){
        if(selection==="auto")dialect.current=ai.language;
        void say("guide",false,"","",t,i,ai.message);
        return true;
      }
      return false;
    }catch{
      if(!signal.aborted)tell("Sarvam could not check that turn. Retry or switch to local mode. No note was added.");
      return true;
    }
  }
  async function liveTurn(blob: Blob) {
    talkingUser.current = false;
    const n = generation.current;
    const approval = permission.current;
    permission.current = null;
    listen(false);
    wait(true);
    const controller = new AbortController();
    pending.current = controller;
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const turn = await recognize(
        blob,
        selection,
        region.current ?? dialect.current,
        cloud && !isRegional(selection),
        controller.signal,
      );
      const words = String(turn.text || "").trim();
      if (n !== generation.current) return;
      if (language === "auto" && !words && turn.language === "hi")
        dialect.current = "hi";

      if (!words) {
        tell(
          region.current
            ? regional[region.current][9]
            : "Try again or type your note below.",
        );
        say("unclear");
        return;
      }
      history.current.push("You · "+words);
      if (selection === "auto" && isRegional(turn.language))
        activate(turn.language);
      const localAction = nativeAction(region.current, words);
      const intent =
        localAction === "yes"
          ? "confirm"
          : localAction === "retry"
            ? "retry"
            : command(words);
      if (intent === "end") {
        endVoice();
        return;
      }
      if (intent === "pause") return;
      if (intent === "en" || intent === "hi" || intent === "mix") {
        activate();
        selectLanguage("auto");
        choose("auto");
        dialect.current = intent;
        say(promptFor(i, brief));
        return;
      }
      if (language === "auto" && intent === "note")
        dialect.current =
          turn.language === "hi" && languageOf(words, dialect.current) === "en"
            ? "mix"
            : languageOf(words, dialect.current);
      if (
        selection === "auto" &&
        !isRegional(turn.language) &&
        !localAction &&
        intent === "note"
      )
        activate(scriptOf(words));
      if (region.current) dialect.current = "en";
      const action =
        localAction === "read"
          ? "read"
          : localAction === "send"
            ? "submit"
            : localAction === "approve"
              ? "confirm"
              : reportIntent(words);
      const hi = dialect.current !== "en";
      const respond = (message: string) =>
        say("review", false, "", "", t, i, message);
      if (
        action === "feedback" ||
        action === "fix" ||
        (needsFix && (action === "continue" || action === "submit"))
      ) {
        if (!request) {
          respond(
            hi ? "कोई बदलाव नहीं माँगा गया।" : "There is no change request.",
          );
          return;
        }
        if (action === "fix" && requested >= 0 && !draft)
          revise(requested, true);
        else {
          if (needsFix && i === requested) show(false);
          explainDecision();
        }
        return;
      }
      if ((action === "cancel" || intent === "retry") && (notes || approval)) {
        show(false);
        respond(
          hi
            ? "रिपोर्ट नहीं भेजी।"
            : "Nothing sent. Your saved notes are still here.",
        );
        return;
      }
      if (typeof action === "number" && !draft) {
        revise(action, true);
        return;
      }
      const answeringGap =
        notes &&
        missing === i &&
        !draft &&
        !conflict &&
        !photoProblem &&
        action === null &&
        intent === "note";
      if (answeringGap) show(false);
      if (
        (action !== null && action !== "cancel") ||
        (notes && !answeringGap) ||
        i === 4
      ) {
        if (draft) {
          show(false);
          respond(
            hi
              ? "पहले अपना नोट पूरा करें।"
              : "Finish or cancel your current note first.",
          );
          return;
        }
        if (
          action === "confirm" &&
          notes &&
          !issue &&
          approval?.revision === revision(t) &&
          Date.now() < approval.until
        ) {
          pending.current = null;
          await submit(true);
          return;
        }
        if (action === "submit" && notes && !issue) {
          dialog.current?.querySelector(".noteBody")?.scrollTo(0, 0);
          permission.current = {
            revision: revision(t),
            until: Date.now() + 45000,
          };
          respond(
            region.current
              ? regional[region.current][12] + " · Confirm submission?"
              : hi
                ? "समीक्षक को भेजने के लिए कहें, हाँ रिपोर्ट भेजो। या रद्द करो।"
                : "Send this report to the reviewer? Say confirm submission, or cancel.",
          );
          return;
        }
        if (missing >= 0 && action !== "read" && !photoProblem && !conflict) {
          show(false);
          say(promptFor(missing, brief));
          return;
        }
        readReport(t, issue);
        return;
      }
      if (intent === "retry" && !clip && text.trim()) {
        tell("Your typed draft is still here.");
        return;
      }
      if (intent === "retry") {
        write("");
        record("");
        say(promptFor(i, brief));
        return;
      }
      if (intent === "confirm") {
        if (text.trim() && clip) {
          pending.current = null;
          await send(true);
        } else say(promptFor(i, brief));
        return;
      }
      const replacement = clip && text ? correction(words) : "";
      const observation = replacement || words;
      const result = responseFor(observation, t, i, !!photo);
      if(await converse(observation,result,controller.signal)||n!==generation.current)return;
      if (result) {
        if (result !== "privacy") setHeard(words);
        answer(result, words);
        return;
      }
      const timing = durations(observation);
      if (
        i < 2 &&
        (timing.partial || timing.needsUnit || timing.parts.length > 1)
      ) {
        setHeard(observation);
        say("unclear", false, observation);
        return;
      }
      if (text.trim() && !replacement) {
        say(clip ? "confirm" : "repeat", false, "", text);
        return;
      }
      const src = await dataURL(blob);
      if (n !== generation.current) return;
      write(observation);
      record(src);
      if ("checkNumber" in turn && turn.checkNumber) {
        const prompt =
          dialect.current === "en"
            ? "Please double-check the number before confirming."
            : "पुष्टि से पहले संख्या ज़रूर जाँचें।";
        tell(prompt);
        say(
          "confirm",
          false,
          "",
          observation,
          t,
          i,
          prompt + " " + observation.slice(0, 140),
        );
      } else say("confirm", false, "", observation);
    } catch {
      if (n === generation.current) {
        tell(
          cloud
            ? "Sarvam could not hear this turn. Try again or switch to local voice."
            : "Local transcription unavailable. Try again or type.",
        );
        say("unclear");
      }
    } finally {
      clearTimeout(timer);
      if (pending.current === controller) pending.current = null;
      if (n === generation.current) wait(false);
    }
  }
  useEffect(() => {
    turnHandler.current = liveTurn;
  });

  function stop() {
    prepare(false);
    if (nativeSpeech.current) {
      nativeSpeech.current = null;
      window.speechSynthesis.cancel();
    }
    speechRequest.current?.abort();
    speechRequest.current = null;
    player.current?.pause();
    player.current = null;
    cancelAnimationFrame(raf.current);
    mouth.current = { open: 0, round: 0 };
    talk(false);
  }
  async function say(
    key: Line,
    force = false,
    input = "",
    pendingNote = "",
    state = t,
    step = i,
    explanation = "",
    after?: () => void,
  ) {
    if (!alive.current) return;
    stop();
    setReply(key);
    setSpoken(dialect.current);
    setDynamic("");
    const lang = dialect.current === "auto" ? "en" : dialect.current;
    const local =
      localAppVoice() ||
      [
        "http://127.0.0.1:4184",
        "http://127.0.0.1:4185",
        "http://127.0.0.1:4186",
      ].includes(location.origin);
    const phrase = compose(
      key,
      lang,
      state,
      step,
      input,
      pendingNote || (key === "confirm" ? text : ""),
      character,
    );
    if (explanation) {
      phrase.text = explanation;
      phrase.topic = undefined;
    }
    const locale = region.current;
    const localized =
      locale && !explanation
        ? promptIn(locale, key, pendingNote || text)
        : undefined;
    if (locale) phrase.topic = undefined;
    history.current.push(character+" · "+(localized||phrase.text));
    if (local || cloud || locale) setDynamic(localized || phrase.text);
    if (talkingUser.current || (muted && !force)) return;
    const voice =
      locale &&
      deviceVoices.find(
        (v) => v.lang.toLowerCase().split(/[-_]/)[0] === locale,
      );
    const deviceLine =
      localized ||
      (explanation && /[\u0600-\u0dff]/.test(explanation) ? explanation : "");
    if (voice && deviceLine) {
      const utterance = new SpeechSynthesisUtterance(deviceLine);
      nativeSpeech.current = utterance;
      utterance.lang = voice.lang;
      utterance.voice = voice;
      utterance.onstart = () => {
        if (nativeSpeech.current === utterance) talk(true);
      };
      utterance.onend = utterance.onerror = () => {
        if (nativeSpeech.current === utterance) {
          nativeSpeech.current = null;
          talk(false);
          after?.();
        }
      };
      window.speechSynthesis.speak(utterance);
      return;
    }
    if (
      locale &&
      (key === "confirm" || (after && /[\u0600-\u0dff]/.test(phrase.text)))
    ) {
      phrase.text =
        key === "confirm"
          ? "Please check your transcript. Say yes or retry."
          : "Check the original text on screen.";
    }
    prepare(true);
    let audio = "",
      cues: number[][] = [];
    if (cloud && !locale) {
      const request = new AbortController();
      speechRequest.current = request;
      const timeout = setTimeout(() => request.abort(), 25000);
      try {
        audio = await voiceReply(
          phrase.text,
          lang,
          character,
          profile.voice,
          request.signal,
        );
        cues = await mouthTrack(audio);
        if (!alive.current || speechRequest.current !== request) return;
      } catch {
        if (speechRequest.current !== request || !alive.current) return;
        audio = "";
        tell(
          local
            ? "Sarvam unavailable. Using local speech."
            : "Voice unavailable. Read the caption.",
        );
        if (!local) {
          prepare(false);
          permission.current = null;
          return;
        }
      } finally {
        clearTimeout(timeout);
      }
    }
    if (local && !audio) {
      const request = new AbortController();
      speechRequest.current = request;
      try {
        const res = await fetch("/local-speech", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...phrase, lang, speaker: profile.voice }),
          signal: request.signal,
        });
        if (!res.ok) throw Error();
        const result = await res.json();
        if (request.signal.aborted || !alive.current) return;
        audio = "data:audio/wav;base64," + result.audio;
        cues = speechShapes(result.audio, result.cues);
        setDynamic(localized || (locale ? explanation : "") || result.text);
      } catch {
        if (request.signal.aborted || !alive.current) return;
        if (after) {
          permission.current = null;
          prepare(false);
          tell("Read the report on screen. Voice playback is unavailable.");
          return;
        }
        setDynamic(localized || "");
        tell("Using backup voice.");
      }
    }
    const id =
        profile.voice +
        "-" +
        (dialect.current === "en" ? "" : dialect.current + "-") +
        key,
      a = new Audio(audio || "/studio/" + id + ".wav");
    const turn = ++turnNumber.current;
    player.current = a;
    function tick() {
      if (player.current !== a) return;
      const shape = cues.length
        ? playbackShape(cues, a.currentTime)
        : articulate(id, a.currentTime * 1000);
      mouth.current = {
        ...shape,
        at: a.currentTime,
        duration: a.duration,
        turn,
      };
      raf.current = requestAnimationFrame(tick);
    }
    a.onplaying = () => {
      if (player.current === a) {
        prepare(false);
        talk(true);
        cancelAnimationFrame(raf.current);
        tick();
      }
    };
    a.onwaiting = () => {
      if (player.current !== a) return;
      cancelAnimationFrame(raf.current);
      mouth.current = { open: 0, round: 0 };
      prepare(true);
      talk(false);
    };
    a.onended = () => {
      if (player.current === a) {
        stop();
        after?.();
      }
    };
    const play = () => {
      if (player.current !== a || talkingUser.current) return;
      void a.play().catch((error) => {
        if (player.current !== a) return;
        if (error.name === "NotAllowedError") {
          prepare(false);
          const retry = new AbortController();
          speechRequest.current = retry;
          const resume = () => {
            retry.abort();
            play();
          };
          for (const event of ["click", "keydown"])
            window.addEventListener(event, resume, { signal: retry.signal });
          return;
        }
        stop();
        tell("Voice unavailable. Your reply is shown above.");
      });
    };
    play();
  }
  useEffect(() => {
    alive.current = true;

    const greeting = window.setTimeout(() => {
      if (request || t.state === "Reviewed") return;
      if (!closed && !session.current && !mic.current && !talkingUser.current)
        void say(line);
    }, 0);
    return () => {
      clearTimeout(greeting);
      alive.current = false;
      stop();
      const m = mic.current;
      if (m) {
        m.onstop = null;
        m.stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);
  function explainDecision() {
    const hi = dialect.current !== "en";
    if (!request) {
      if (t.state === "Reviewed")
        void say(
          "sent",
          false,
          "",
          "",
          t,
          4,
          hi
            ? "समीक्षक ने रिपोर्ट स्वीकार की। जवाब रिपोर्ट में है।"
            : "The reviewer approved your report. Open the report to see their response.",
        );
      return;
    }
    const label = hi
      ? ["समस्या", "अवधि", "निरीक्षण", "सवाल"][requested]
      : consultPack.fields[requested]?.label;
    const intro = hi
      ? "समीक्षक ने बदलाव माँगा है। "
      : "The reviewer requested a change. ";
    const guide = needsFix
      ? hi
        ? "सही जानकारी बताइए।"
        : "Say the corrected " +
          label.toLowerCase() +
          " in full. I’ll ask you to confirm it."
      : hi
        ? "रिपोर्ट जाँचें और फिर भेजें।"
        : "Review your changes. Say read my report, then resubmit report.";
    const parts = speechChunks([
      intro + (label || "Report") + ". " + request.note,
      guide,
    ]);
    const next = () => {
      const part = parts.shift();
      if (part && alive.current)
        void say("review", false, "", "", t, i, part, next);
    };
    next();
  }
  useEffect(() => {
    if (!request && t.state !== "Reviewed") return;
    permission.current = null;
    const timer = setTimeout(() => {
      if (!talkingUser.current && !text && !clip) explainDecision();
    }, 0);
    return () => clearTimeout(timer);
  }, [t.sharedVersion]);

  function readReport(state: Task, problem: string | null) {
    permission.current = null;
    show(true);
    if (dialog.current)
      dialog.current.querySelector(".noteBody")?.scrollTo(0, 0);
    const hi = dialect.current !== "en";
    const gap = consultPack.fields.findIndex((f) => !state.fields[f.id]);
    const parts = reportSpeech(state, hi);
    const hint =
      gap >= 0 && !timelineConflict(state) && !photoIssue(state)
        ? hi
          ? ["समस्या क्या है?", "कब से है?", "आपने क्या देखा?", "डॉक्टर से क्या पूछना है?"][
              gap
            ] + " आगे बोलें।"
          : consultPack.steps[gap].instruction +
            " Say continue to add this detail."
        : problem ||
          (hi
            ? "बदलाव के लिए कहें, सवाल बदलो। भेजने के लिए कहें, रिपोर्ट भेजो।"
            : state.changeRequest
              ? "Check your correction. Say resubmit report, or edit a section."
              : "You can say edit observation, or submit report.");
    const code = region.current;
    parts.push(
      code && !photoIssue(state) && !timelineConflict(state)
        ? gap >= 0
          ? regional[code][gap + 1]
          : !problem
            ? regional[code][5] + " " + regional[code][11]
            : hint
        : hint,
    );
    const readNext = () => {
      const part = parts.shift();
      if (part && alive.current)
        void say("review", true, "", "", state, 4, part, readNext);
    };
    readNext();
  }
  function detach() {
    attach("");
    mark([]);
    check(false);
    openPhoto(false);
    scan("");
  }
  function explainPhoto(message: string, key: Line = "attached") {
    say(key, false, "", "", t, i, message);
  }
  function clear() {
    setRetrySave(false);
    setDynamic("");
    write("");
    record("");
    detach();
    illustrate(false);
    setEdit(null);
    setReply(null);
    tell("");
  }
  function answer(key: Line, input = "") {
    if (photo && (key === "hold" || key === "photo")) {
      openPhoto(true);
      explainPhoto(
        mismatch ||
          scanMessage ||
          "Check the marked area against the photo. I can’t interpret medical findings.",
        "hold",
      );
      return;
    }
    if (key === "photo" || key === "hold") illustrate(true);
    if (
      key === "notes" &&
      !/last|did i say|read back|आखिरी|मैंने क्या|maine kya/i.test(input)
    )
      show(true);
    say(key, false, input);
  }
  async function send(voiceConfirmed = false) {
    if (closed || i < 0 || i >= 4 || !text.trim()) return;
    tell("");
    if (!voiceConfirmed && !clip) history.current.push("You · "+text);
    if (selection === "auto" && !voiceConfirmed && !clip) {
      activate(scriptOf(text));
      if (!region.current) dialect.current = languageOf(text, dialect.current);
    }
    if (!clip && !photo && edit === null) {
      const localAction = nativeAction(region.current, text);
      const action = reportIntent(text);
      if (localAction === "read" || action === "read") {
        write("");
        readReport(t, issue);
        return;
      }
      if (typeof action === "number") {
        revise(action);
        return;
      }
      if (action === "feedback" || action === "fix") {
        write("");
        if (action === "fix" && needsFix) revise(requested);
        else if (request) explainDecision();
        else say(promptFor(i, brief));
        return;
      }
      if (action !== null || localAction) {
        write("");
        say(promptFor(i, brief));
        return;
      }
    }
    const result = responseFor(text, t, i, !!photo);
    if(cloud&&!voiceConfirmed&&!clip&&!photo){
      const ctrl=new AbortController();
      pending.current=ctrl;wait(true);
      try{
        if(await converse(text,result,ctrl.signal)||ctrl.signal.aborted)return;
      }finally{
        if(pending.current===ctrl){pending.current=null;wait(false)}
      }
    }
    if (result) {
      setRetrySave(false);
      write("");
      record("");
      answer(result, text);
      return;
    }
    if (photo && marks.length && !checked) {
      illustrate(false);
      openPhoto(true);
      explainPhoto(
        "Please check the highlighted areas before saving this note.",
      );
      return;
    }
    const next = recordTurn(t, i, text, clip || undefined, photo || undefined);
    if (photo) {
      const field = consultPack.fields[i];
      const attached = next.evidence.find(
        (e) => e.type === "photo" && e.stepId === field.stepId,
      );
      if (attached) {
        attached.photoReview = {
          marks,
          checked: checked || !marks.length,
          sourceId: next.fields[field.id].evidenceId!,
        };
        attached.notes = marks.length
          ? "Worker checked · " + marks.map((m) => m.value).join(", ")
          : "Photo only · No automatic reading verified";
      }
    }
    // A spoken correction without a new image keeps the original source.
    if (!photo && edit === null && request && i === requested) {
      const field = consultPack.fields[i];
      const previous = t.evidence.find(
        (e) =>
          e.stepId === field.stepId && e.type === "photo" && !e.supersededBy,
      );
      if (previous) {
        next.evidence.push({
          ...previous,
          photoReview: previous.photoReview
            ? {
                ...previous.photoReview,
                sourceId: next.fields[field.id].evidenceId!,
              }
            : undefined,
        });
        for (const question of next.escalations)
          question.relatedEvidenceIds = next.evidence.map((e) => e.id);
      }
    }
    session.current?.update(false, false);
    setSaving(true);
    try {
      await save(next, true);
      clear();
      const conflict = timelineConflict(next),
        j = consultPack.steps.findIndex((s) => s.id === next.currentStepId);
      const problem = photoIssue(next);
      show(!!problem || conflict || j === 4);
      if (j === 4 && session.current && !problem && !conflict) {
        readReport(
          next,
          blocker({
            ...next,
            stepStatus: { ...next.stepStatus, C5: "completed" },
          }),
        );
        return;
      }
      if (problem) {
        say("conflict", false, "", "", next, j, problem);
        return;
      }
      say(
        conflict ? "conflict" : promptFor(j, brief),
        false,
        "after-confirm",
        "",
        next,
        j,
      );
    } catch {
      setRetrySave(true);
      tell(
        "Couldn’t save on this device. Your draft is still here. Keep this page open and retry.",
      );
    } finally {
      setSaving(false);
    }
  }
  async function capture(file: File) {
    wait(true);
    tell("");
    illustrate(false);
    session.current?.update(false, false);
    stop();
    try {
      const r = await analyzeFile(file);
      // White forms can exceed the glare threshold. Require both strong
      // contrast and a readable region before offering one for verification.
      const paper =
        r.metrics.verdict === "glare" &&
        r.metrics.contrast >= 32 &&
        r.metrics.sharpness >= 100;
      if (r.metrics.verdict !== "good" && !paper) {
        const tip =
          r.metrics.luminance < 52
            ? "Too dark. Use even lighting and try again."
            : r.metrics.luminance > 226 && r.metrics.contrast < 16
              ? "The details are washed out or blurred. Refocus and reduce glare."
              : "I can’t see enough detail. Hold still and take a closer photo.";
        if (photo) tell("The earlier photo is still attached.");
        illustrate(true);
        explainPhoto(tip, "retake");
        return;
      }
      let found: Mark[] = [];
      let message =
        "I couldn’t read a supported value. Tap the area you want to show and describe it.";
      if (localAppVoice()) {
        try {
          const body = Uint8Array.from(atob(r.dataUrl.split(",")[1]), (x) =>
            x.charCodeAt(0),
          );
          const response = await fetch("/local-photo", {
            method: "POST",
            headers: { "Content-Type": "image/jpeg" },
            body,
            signal: AbortSignal.timeout(18000),
          });
          if (!response.ok) throw Error();
          found = (await response.json()).marks;
        } catch {
          message =
            "Text scanning is unavailable. Tap a spot and describe what you see.";
        }
      }
      if (!alive.current) return;
      if (paper && !found.length) {
        illustrate(true);
        explainPhoto(
          "The page is too bright to verify. Reduce glare and try again.",
          "retake",
        );
        return;
      }
      if (found.length) {
        const indicVoice =
          dialect.current === "hi" || dialect.current === "mix";
        const list = found
          .slice(0, 3)
          .map((m) => m.value)
          .join(indicVoice ? " और " : " and ");
        message = indicVoice
          ? "मुझे फ़ोटो में " + list + " दिखा। निशान देखकर पुष्टि करें।"
          : "I read " +
            list +
            ". Please check the highlights against the photo.";
      }
      const warning = comparePhoto(found, [
        text,
        ...[0, 1, 2]
          .filter((j) => j !== i)
          .map((j) => String(t.fields["entry" + j]?.value ?? "")),
      ]);
      attach(r.dataUrl);
      mark(found);
      check(false);
      openPhoto(true);
      scan(message);
      explainPhoto(warning || message, warning ? "conflict" : "attached");
    } catch {
      tell("Choose a readable JPEG, PNG or WebP up to 12 MB.");
      say("retake");
    } finally {
      wait(false);
    }
  }
  async function hear(blob: Blob) {
    wait(true);
    try {
      if (!text.trim()) record(await dataURL(blob));
      const heard = await transcribeNote(
        blob,
        allowSpeech.current === true,
        profile.language,
      );
      if (!alive.current) return;
      if(heard)history.current.push("You · "+heard);
      if (text.trim()) {
        if (clip && command(heard) === "confirm") {
          await send();
          return;
        }
        const result = heard && responseFor(heard, t, i, !!photo);
        if (result) answer(result);
        else tell("Send or clear the pending note first.");
        return;
      }
      if (heard && language === "auto")
        dialect.current = languageOf(heard, dialect.current);
      const result = heard && responseFor(heard, t, i, !!photo);
      if (result) {
        record("");
        answer(result);
        return;
      }
      write(heard);
      if (heard) say("confirm", false, "", heard);
      else {
        tell("Check the recording and type a transcript before sending.");
        say("unclear");
      }
    } catch {
      tell("Could not transcribe. Please try again or type your note.");
      say("unclear");
    } finally {
      wait(false);
    }
  }
  async function toggle() {
    if (mic.current) {
      if (mic.current.state === "recording") mic.current.stop();
      return;
    }
    if (
      !localDictation() &&
      process.env.NEXT_PUBLIC_DOCTOR_STT === "sarvam" &&
      allowSpeech.current === null
    ) {
      allowSpeech.current = window.confirm(
        "Send each voice note to Sarvam for transcription during this visit? Use fictional cases only. Cancel keeps transcription manual.",
      );
    }
    stop();
    tell("");
    wait(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const m = new MediaRecorder(stream),
        chunks: Blob[] = [];
      mic.current = m;
      m.ondataavailable = (e) => chunks.push(e.data);
      const timer = setTimeout(() => {
        if (m.state === "recording") m.stop();
      }, 20000);
      m.onstop = () => {
        clearTimeout(timer);
        m.stream.getTracks().forEach((track) => track.stop());
        mic.current = null;
        listen(false);
        if (alive.current) void hear(new Blob(chunks, { type: m.mimeType }));
      };
      m.start();
      listen(true);
    } catch {
      mic.current = null;
      stream?.getTracks().forEach((track) => track.stop());
      tell("Microphone unavailable. Allow access or type your note.");
    } finally {
      wait(false);
    }
  }
  function revise(j: number, voice = false) {
    permission.current = null;
    const f = consultPack.fields[j],
      sources = t.evidence.filter((e) => e.stepId === f.stepId);
    clear();
    setEdit(j);
    show(false);
    if (!voice) write(String(t.fields[f.id]?.value ?? ""));
    const image = sources.find((e) => e.type === "photo");
    attach(image?.dataUrl ?? "");
    mark(image?.photoReview?.marks ?? []);
    check(!!image?.photoReview?.checked);
    openPhoto(!!image);
    if (!voice) record(sources.find((e) => e.type === "audio")?.dataUrl ?? "");
    say(promptFor(j, brief));
  }
  async function submit(fromVoice = false) {
    if (
      issue ||
      closed ||
      draft ||
      saving ||
      sending.current ||
      (!fromVoice && locked)
    )
      return;
    sending.current = true;
    permission.current = null;
    session.current?.update(false, false);
    wait(true);
    stop();
    tell("");
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-workspace": workspaceId,
        },
        body: JSON.stringify({
          action: "submit",
          id: t.id,
          version: t.sharedVersion,
          task: report,
        }),
      });
      if (!res.ok) {
        const reason = (await res.json().catch(() => null))?.error;
        if (res.status === 422 && typeof reason === "string") {
          tell(reason);
          say("review", false, "", "", t, i, reason);
          return;
        }
        tell(
          res.status === 413
            ? "Shorten recordings or remove a photo."
            : "Unable to submit. Refresh and check your notes.",
        );
        return;
      }
      await save((await res.json()).task);
      show(false);
      say("sent");
    } catch {
      tell("Could not submit. Check your connection.");
    } finally {
      sending.current = false;
      wait(false);
    }
  }

  const expression = listening
    ? "listening"
    : busy || saving || preparing
      ? "thinking"
      : ["conflict", "retake", "unclear", "boundary", "privacy"].includes(line)
        ? "clarifying"
        : speaking
          ? "speaking"
          : live
            ? "listening"
            : "rest";
  const status = saving
    ? "Saving"
    : listening
      ? "Listening"
      : busy
        ? "Working"
        : preparing
          ? "Preparing reply"
          : speaking
            ? character + " is speaking"
            : live
              ? "Listening"
              : muted
                ? "Voice muted"
                : "Ready";
  const meter = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = meter.current;
    if (
      !bar ||
      (!live && !speaking && !listening) ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let frame = 0,
      last = 0;
    const levels = Array<number>(17).fill(0);
    function animate(now: number) {
      if (now - last > 46) {
        last = now;
        levels.shift();
        levels.push(
          speaking ? mouth.current.open : (session.current?.level() ?? 0),
        );
        levels.forEach((level, i) => {
          const el = bar?.children[i] as HTMLElement;
          if (el) el.style.height = 3 + level * 23 + "px";
        });
      }
      frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      for (const el of Array.from(bar.children))
        (el as HTMLElement).style.height = "";
    };
  }, [live, speaking, listening]);
  return (
    <div
      data-expression={expression}
      ref={panel}
      className={
        "studio" +
        (dark ? " night" : "") +
        (guide ? " guiding" : "") +
        (profile.ageBand === "55 or older" ? " large" : "")
      }
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (session.current) endVoice();
          show(false);
          illustrate(false);
        }
      }}
    >
      <div className="sky" />
      <div className="ridge" />
      <div className="ridge near" />
      <header>
        <CompanionSwitch profession={profile?.profession} active={character} disabled={locked} onChange={next=>{
          stop();
          permission.current=null;
          setCharacter(next);onSwitch?.(next);
          tell("");
        }}/>
        <div>
          <button
            disabled={locked}
            aria-label="Case notes"
            onClick={() => show(!notes)}
          >
            <NotebookText />
            <span>Case notes</span>
          </button>
          <button
            aria-label={muted ? "Enable voice" : "Mute voice"}
            onClick={() => {
              if (!muted) stop();
              else if (!locked) say(line, true);
              mute(!muted);
            }}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          <button
            aria-label={dark ? "Light mode" : "Dark mode"}
            onClick={() => {
              useAppStore.getState().setTheme(dark ? "light" : "dark");
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            className="expandStudio"
            aria-label="Toggle full screen"
            onClick={() => {
              (document.fullscreenElement
                ? document.exitFullscreen()
                : panel.current?.requestFullscreen?.()
              )?.catch(() =>
                tell("Fullscreen is unavailable in this browser."),
              );
            }}
          >
            <Maximize />
          </button>
          {reviewer && (
            <Link
              href="/app/review"
              aria-label="Review inbox"
              title="Review inbox"
            >
              <NotebookText />
            </Link>
          )}
          <Chats name={character} topic="Case notes" lines={history.current}/>
          {openChecklist?<button disabled={locked} title="Organizer checklist" aria-label="Organizer checklist" onClick={()=>{if(!draft||window.confirm("Leave this unconfirmed note? Confirmed notes are saved."))openChecklist()}}><ClipboardList/></button>:<Link href="/app/copilot" title="Organizer checklist" aria-label="Organizer checklist"><ClipboardList /></Link>}
          <Link href="/app/profile" aria-label="Profile">
            <UserRound />
          </Link>
        </div>
      </header>
      <section className="speech">
        {!closed && cloudReady && !activeRegion && (
          <button
            type="button"
            disabled={locked || live}
            aria-pressed={cloud}
            onClick={() => {
              if (
                !cloud &&
                !window.confirm(
                  consentText,
                )
              )
                return;
              stop();
              if(!cloud){choose("auto");selectLanguage("auto");activate()}
              setCloud(!cloud);
              tell("");
            }}
          >
            {cloud ? "Sarvam voice on" : "Use Sarvam voice"}
          </button>
        )}
        {!closed && i !== 4 && (
          <select
            aria-label="Voice language"
            value={selection}
            disabled={locked}
            onChange={(e) => {
              const l = e.target.value as Regional | Language;
              selectLanguage(l);
              activate(isRegional(l) ? l : undefined);
              choose(isRegional(l) ? "en" : l);
              if (isRegional(l)) setCloud(false);
              dialect.current = isRegional(l) || l === "auto" ? "en" : l;
              say(text && clip ? "confirm" : promptFor(i, brief));
            }}
          >
            <option value="auto">
              Auto ·{" "}
              {activeRegion
                ? regional[activeRegion][0].split(" · ")[0]
                : spoken === "hi"
                  ? "हिन्दी"
                  : spoken === "mix"
                    ? "Hinglish"
                    : "English"}
            </option>
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
            <option value="mix">Hinglish</option>
            {regions.map((code) => (
              <option key={code} value={code}>
                {regional[code][0]}
              </option>
            ))}
          </select>
        )}
        {activeRegion && !closed && (
          <small className="regionalMode" role="status">
            {deviceVoices.some((v) => v.lang.split(/[-_]/)[0] === activeRegion)
              ? "Device voice"
              : "Regional text · English audio"}{" "}
            · {regional[activeRegion][14]}
          </small>
        )}
        {request && !closed && (
          <button
            disabled={locked}
            onClick={() => {
              const j = consultPack.fields.findIndex(
                (f) => f.stepId === request.stepId,
              );
              if (needsFix && j >= 0 && !text && !photo && !clip)
                revise(j, live);
              else show(true);
            }}
          >
            {needsFix
              ? "Fix " + consultPack.fields[requested].label
              : "Review correction"}{" "}
            · {request.note.slice(0, 72)}
            {request.note.length > 72 ? "…" : ""}
          </button>
        )}
      </section>
      <div className="visualStage">
        <div className="figure">
          <div className="aura" aria-hidden="true" />
          <Companion
            profession={profile.profession}
            name={character}
            mouth={mouth}
            expression={expression}
          />
        </div>
        {photo && photoOpen && !guide && (
          <aside className="lesson photoLesson">
            <button aria-label="Close photo" onClick={() => openPhoto(false)}>
              <X />
            </button>
            <h3>Your photo</h3>
            <PhotoProof
              src={photo}
              marks={marks}
              point={
                locked
                  ? undefined
                  : (x, y) => {
                      mark([
                        ...marks.filter((m) => m.kind !== "manual"),
                        {
                          kind: "manual",
                          value: "Worker focus",
                          x: Math.max(0, Math.min(0.8, x - 0.1)),
                          y: Math.max(0, Math.min(0.8, y - 0.1)),
                          w: 0.2,
                          h: 0.2,
                        },
                      ]);
                      check(false);
                    }
              }
            />
            {mismatch && (
              <p className="photoWarn" role="alert">
                {mismatch}
              </p>
            )}
            <p>
              {checked
                ? "Checked by you."
                : marks.length
                  ? "Compare the marks with the photo. Tap to add a focus area."
                  : scanMessage}
            </p>
            {marks.length > 0 && !checked && (
              <button
                type="button"
                className="primary"
                disabled={locked}
                onClick={() => {
                  check(true);
                  if (mismatch) explainPhoto(mismatch, "conflict");
                  else {
                    openPhoto(false);
                    if (!text.trim()) say("attached");
                    else
                      explainPhoto(
                        dialect.current === "en"
                          ? "Photo checked. Review your note before sending."
                          : "फ़ोटो जाँच ली। भेजने से पहले नोट देख लें।",
                      );
                  }
                }}
              >
                Highlights match photo
              </button>
            )}
          </aside>
        )}
        {guide && (
          <aside className="lesson">
            <button aria-label="Close guide" onClick={() => illustrate(false)}>
              <X />
            </button>
            <Guidance initial={line === "retake" ? 2 : 0} />
          </aside>
        )}
      </div>
      <div className="voiceState">
        <div ref={meter} className="levelMeter" aria-hidden="true">
          {Array.from({ length: 17 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <span role="status">{status}</span>
        {(speaking || preparing) && (
          <button type="button" onClick={stop} aria-label="Stop speaking">
            <Square /> Stop
          </button>
        )}
      </div>
      <div className="captions" key={caption}>
        <h1
          dir="auto"
          lang={activeRegion}
          aria-live="polite"
          className={caption.length > 75 ? "long" : ""}
        >
          {closed && t.state === "Reviewed"
            ? "Report approved. Open your report for the reviewer’s response."
            : caption}
        </h1>
      </div>
      <div className="dock">
        {(error || notice) && <p role="status">{notice || error}</p>}
        {draft ? (
          <div className="pending">
            {edit !== null && (
              <strong>Editing {consultPack.fields[edit].label}</strong>
            )}
            {photo && (
              <>
                <button
                  className="photoThumb"
                  type="button"
                  aria-label="View photo"
                  onClick={() => {
                    illustrate(false);
                    openPhoto(true);
                  }}
                >
                  <img alt="Your photo" src={photo} />
                </button>
                <button
                  disabled={locked}
                  aria-label="Remove photo"
                  onClick={detach}
                >
                  <X />
                </button>
              </>
            )}
            {clip && (
              <>
                {live && text.trim() && (
                  <strong>
                    {activeRegion
                      ? regional[activeRegion][7] +
                        " / " +
                        regional[activeRegion][8]
                      : spoken === "en"
                        ? "Say yes or retry"
                        : "हाँ या दोबारा बोलें"}
                  </strong>
                )}
                <audio controls src={clip} />
                <button
                  disabled={locked}
                  aria-label="Remove audio"
                  onClick={() => record("")}
                >
                  <X />
                </button>
              </>
            )}
            <button
              onClick={() => {
                stop();
                clear();
              }}
              disabled={locked}
            >
              Cancel
            </button>
          </div>
        ) : (
          !locked &&
          !closed && (
            <small>
              {live ? (
                heard ? (
                  "“" + heard + "”"
                ) : speaking ? (
                  "Speak to interrupt"
                ) : (
                  "Say “stop listening” to finish"
                )
              ) : available ? (
                cloud ? (
                  "Tap once for hands-free Sarvam voice"
                ) : (
                  "Tap once for hands-free voice"
                )
              ) : (
                <>
                  <Rotate3D /> Drag to turn · Double tap to reset
                </>
              )}
            </small>
          )
        )}
        {i === 4 ? (
          <button
            className="primary"
            disabled={locked}
            onClick={() => show(true)}
          >
            {request
              ? "Review correction"
              : closed
                ? "View report"
                : "View handoff"}
          </button>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!locked) void send();
            }}
          >
            <label>
              <Camera />
              <input
                type="file"
                aria-label="Attach photo"
                accept="image/*"
                disabled={locked}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void capture(file);
                  e.target.value = "";
                }}
              />
            </label>
            <input
              type="text"
              disabled={
                locked && !(live && !saving && (listening || pending.current))
              }
              maxLength={1500}
              aria-label="Message"
              dir="auto"
              lang={activeRegion}
              placeholder={
                listening
                  ? live
                    ? "Listening… or type instead"
                    : "Tap stop when finished"
                  : busy
                    ? live && pending.current
                      ? "Transcribing… or type instead"
                      : "Just a moment…"
                    : activeRegion
                      ? regional[activeRegion][14]
                      : clip
                        ? "Check your transcript"
                        : "Ask " + character + " or type a note…"
              }
              value={text}
              onChange={(e) => {
                // A keystroke takes ownership of this turn. Late recognition cannot replace typed evidence.
                if (live) endVoice();
                else if (speaking || preparing) stop();
                if (clip && e.target.value !== text) {
                  record("");
                  tell("Your correction will be saved as a typed note.");
                }
                write(e.target.value);
                if (retrySave) {
                  setRetrySave(false);
                  tell("");
                }
              }}
            />
            {text.trim() && !locked && (
              <button
                aria-label={
                  retrySave ? "Retry save" : clip ? "Confirm note" : "Send"
                }
              >
                {retrySave ? "Retry" : clip ? "Confirm" : <ArrowUp />}
              </button>
            )}
            <button
              type="button"
              className={"speak" + (listening || live ? " live" : "")}
              disabled={saving || (busy && !live)}
              onClick={available ? begin : toggle}
              aria-label={
                live ? "End voice" : listening ? "Stop recording" : "Speak"
              }
            >
              {live || listening ? <Square /> : <Mic />}
            </button>
          </form>
        )}
      </div>
      {notes && (
        <dialog
          ref={dialog}
          className="caseNotes"
          aria-labelledby="case-title"
          onCancel={() => {
            stop();
            show(false);
          }}
        >
          <div className="notesTitle">
            <h2 id="case-title">
              {closed ? "Submitted report" : "Report draft"}
            </h2>
            <button
              aria-label="Close notes"
              onClick={() => {
                stop();
                show(false);
              }}
            >
              <X />
            </button>
          </div>
          <div className="noteBody">
            {!closed && available && (
              <section className="reportVoice">
                <div>
                  <button
                    disabled={(locked && !live) || sending.current}
                    onClick={() => void begin()}
                  >
                    {live ? "End voice" : "Start voice"}
                  </button>
                  <button
                    disabled={locked || draft}
                    onClick={() => readReport(t, issue)}
                  >
                    Read aloud
                  </button>
                </div>
                {(speaking || preparing) && (
                  <button onClick={stop}>Stop reading</button>
                )}
                {live && (
                  <small>
                    {status} · Say “read my report”, “edit timeline” or{" "}
                    {missing >= 0 ? "“continue”" : "“submit report”"}
                  </small>
                )}
                {(live || speaking || preparing) && (
                  <p aria-live="polite">{caption}</p>
                )}
              </section>
            )}
            {photoProblem && (
              <div className="noteWarning" role="alert">
                <strong>Photo mismatch</strong>
                <p>{photoProblem}</p>
              </div>
            )}
            {conflict && (
              <div role="alert" className="noteWarning">
                <strong>Which duration is correct?</strong>
                <p>
                  Compare the two highlighted notes. Edit the one that needs
                  correcting before submitting.
                </p>
              </div>
            )}
            {draft && (
              <p>Send or cancel your current note before editing another.</p>
            )}
            <p>
              {t.state} ·{" "}
              {request && (
                <strong>
                  Reviewer request · {consultPack.fields[requested]?.label}{" "}
                  —{" "}
                </strong>
              )}
              {t.reviewer.remarks ||
                request?.note ||
                "Clinical decisions stay with the reviewer."}
            </p>
            {consultPack.fields.map((f, j) => (
              <article
                key={f.id}
                className={
                  (conflict && j < 2) ||
                  (photoProblem &&
                    t.evidence.some(
                      (e) => e.type === "photo" && e.stepId === f.stepId,
                    ))
                    ? "disputed"
                    : ""
                }
              >
                {!closed && (
                  <button
                    disabled={locked || draft}
                    aria-label={(t.fields[f.id] ? "Edit " : "Add ") + f.label}
                    onClick={() => revise(j)}
                  >
                    {t.fields[f.id] ? "Edit" : "Add"}
                  </button>
                )}
                <strong>{f.label}</strong>
                <p>{String(t.fields[f.id]?.value ?? "Still needed")}</p>
                {t.evidence
                  .filter((e) => e.stepId === f.stepId)
                  .map((e) =>
                    e.type === "photo" ? (
                      <div key={e.id}>
                        <PhotoProof
                          src={e.dataUrl!}
                          marks={e.photoReview?.marks ?? []}
                        />
                        <small>{e.notes}</small>
                      </div>
                    ) : e.type === "audio" ? (
                      <audio key={e.id} controls src={e.dataUrl} />
                    ) : (
                      <small key={e.id}>
                        {e.label === "Timeline from confirmed concern"
                          ? "From your concern"
                          : "Confirmed text"}
                      </small>
                    ),
                  )}
              </article>
            ))}
          </div>
          <div className="notesActions">
            {!closed &&
              (issue ? (
                conflict ? (
                  <strong>Resolve the duration before submitting.</strong>
                ) : missing >= 0 ? (
                  <button
                    className="primary"
                    disabled={locked || draft}
                    onClick={() => revise(missing)}
                  >
                    Add {consultPack.fields[missing].label}
                  </button>
                ) : (
                  <p>{issue}</p>
                )
              ) : (
                <button
                  className="primary"
                  disabled={
                    locked || edit !== null || !!(text || clip || photo)
                  }
                  onClick={() => void submit()}
                >
                  {request ? "Resubmit for review" : "Submit for review"}
                </button>
              ))}
            {notice && <p role="alert">{notice}</p>}
          </div>
        </dialog>
      )}
    </div>
  );
}
