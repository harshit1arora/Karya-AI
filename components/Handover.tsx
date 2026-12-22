"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, Mic } from "lucide-react";
import { uid } from "@/lib/utils";
import { useRouter } from "next/navigation";
import type { Job } from "@/lib/assignments";
import type { Task, Evidence } from "@/lib/types";
import type { Profile } from "@/lib/professions";
import { countOf, difference, recordStep, handoverPack } from "@/lib/handover";
import { analyzeFile } from "@/lib/image-quality";
import { openVoice } from "@/lib/liveVoice";
import { dataURL, localDictation } from "@/lib/clip";
import { recognize, voiceReply } from "@/lib/voice/companion";
import { blocker } from "@/lib/report-policy";
import { workspaceId } from "@/lib/workspace-key";
import { useAppStore } from "@/store/useAppStore";

type Props = {
  task: Task;
  profile: Profile;
  job: Job;
  save: (t: Task) => Promise<void>;
};
export function Handover(props: Props) {
  const { task } = props;
  const closed = ["Expert Review", "Reviewed"].includes(task.state);
  const index = closed ? 3 : Number(task.currentStepId.slice(1)) - 1;
  return (
    <Step
      key={task.id + index + task.sharedVersion}
      {...props}
      index={index}
      closed={closed}
    />
  );
}
function Step({
  task: t,
  profile,
  job,
  save,
  index,
  closed,
}: Props & { index: number; closed: boolean }) {
  const router = useRouter(),
    pack = handoverPack(job),
    step = pack.steps[index];
  const old = t.evidence.find((e) => e.stepId === step.id);
  const [amount, setAmount] = useState(old?.transcript ?? ""),
    [image, setImage] = useState(
      old?.type === "audio" ? "" : (old?.dataUrl ?? ""),
    ),
    [audio, setAudio] = useState(
      old?.type === "audio" ? old.dataUrl : undefined,
    );
  const [error, show] = useState(""),
    [busy, wait] = useState(false),
    [recording, listen] = useState(false),
    [question, ask] = useState("");
  const mic = useRef<Awaited<ReturnType<typeof openVoice>> | null>(null);
  const live = useAppStore((s) => s.liveApi);
  const [offline, enableOffline] = useState(false);
  const [source, setSource] = useState(old?.service ?? "worker-entry");
  const pending = useRef<AbortController | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  function stopVoice() {
    pending.current?.abort();
    pending.current = null;
    mic.current?.close();
    mic.current = null;
    player.current?.pause();
    listen(false);
    wait(false);
  }
  useEffect(() => {
    enableOffline(localDictation());
    const hide = () => {
      if (document.hidden && pending.current) stopVoice();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stopVoice();
    };
  }, []);
  async function speak(cloud: boolean) {
    if (recording) {
      stopVoice();
      return;
    }
    if (
      cloud &&
      !window.confirm(
        "Send the spoken count and reply to Sarvam for this step?",
      )
    )
      return;
    player.current?.pause();
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const signal = controller.signal;
    wait(true);
    show("");
    try {
      const connection = await openVoice(
        () => player.current?.pause(),
        async (blob) => {
          if (signal.aborted) return;
          mic.current?.close();
          mic.current = null;
          listen(false);
          wait(true);
          try {
            const result = await recognize(
              blob,
              "auto",
              "en",
              cloud,
              AbortSignal.any([signal, AbortSignal.timeout(25000)]),
            );
            const spoken = result.text.trim().replace(/[.।]$/, "");
            const value = countOf(spoken);
            if (value === null) throw Error();
            const url = await dataURL(blob);
            if (signal.aborted) return;
            setAudio(url);
            setSource(cloud ? "sarvam-stt" : "local-stt");
            setAmount(spoken);
            const hi = result.language === "hi";
            const reply = hi
              ? "मैंने " + value + " सुना। आगे बढ़ने से पहले जाँच लें।"
              : "I heard " + value + ". Check the count before continuing.";
            wait(false);
            let src = "";
            if (cloud)
              src = await voiceReply(
                reply,
                hi ? "hi" : "en",
                profile.character,
                profile.voice,
                signal,
              );
            else {
              const res = await fetch("/local-speech", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  text: reply,
                  lang: hi ? "hi" : "en",
                  speaker: profile.voice,
                }),
                signal,
              });
              if (!res.ok) throw Error();
              src = "data:audio/wav;base64," + (await res.json()).audio;
            }
            if (signal.aborted) return;
            player.current = new Audio(src);
            await player.current.play();
          } catch {
            if (!signal.aborted)
              show("Check the count below. If unclear, try again or type it.");
          } finally {
            if (!signal.aborted) wait(false);
          }
        },
        stopVoice,
      );
      if (signal.aborted) {
        connection.close();
        return;
      }
      mic.current = connection;
      listen(true);
      setTimeout(() => {
        if (mic.current === connection) stopVoice();
      }, 30000);
    } catch {
      if (!signal.aborted)
        show("Microphone unavailable. Type the number instead.");
    } finally {
      if (!signal.aborted) wait(false);
    }
  }
  async function capture(file: File) {
    wait(true);
    setImage("");
    show("");
    try {
      const result = await analyzeFile(file);
      if (result.metrics.verdict !== "good")
        show(
          "Please retake this photo. " +
            (result.metrics.verdict === "dark"
              ? "Use more light."
              : result.metrics.verdict === "glare"
                ? "Move away from glare."
                : "Hold the camera steady and focus on the items."),
        );
      else setImage(result.dataUrl);
    } catch {
      show("Choose a clear JPEG, PNG or WebP under 12 MB.");
    } finally {
      wait(false);
    }
  }
  const n = countOf(amount),
    ready = index === 0 ? !!image : n !== null && (index === 1 || !!image);
  async function next() {
    if (!ready) return;
    const evidence: Evidence = {
      id: crypto.randomUUID?.() ?? uid("entry"),
      stepId: step.id,
      type:
        index === 0
          ? "photo"
          : index === 2
            ? "document"
            : audio
              ? "audio"
              : "note",
      label: ["Stock photo", "Worker count", "Document photo"][index],
      quality: "good",
      service: audio ? source : "worker-entry",
      version: 1,
      capturedAt: new Date().toISOString(),
      dataUrl: audio || image || undefined,
      transcript: index ? amount : undefined,
    };
    await save(recordStep(t, step.id, [evidence], n ?? undefined));
  }
  const review = {
    ...t,
    stepStatus: { ...t.stepStatus, R4: "completed" as const },
  };
  const issue = index === 3 ? blocker(review) : null;
  async function submit() {
    wait(true);
    show("");
    try {
      if (question.trim())
        review.escalations = [
          ...t.escalations,
          {
            id: crypto.randomUUID?.() ?? uid("entry"),
            reason: "Worker requests expert review",
            workerRequest: question.trim(),
            relatedEvidenceIds: t.evidence.map((e) => e.id),
            observedFacts: [],
            unresolvedIssues: [],
            requiredQualification: "Qualified reviewer",
            createdAt: new Date().toISOString(),
            status: "open",
          },
        ];
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-workspace": workspaceId,
        },
        body: JSON.stringify({
          id: t.id,
          action: "submit",
          version: t.sharedVersion,
          task: review,
        }),
      });
      if (!response.ok) {
        show(
          response.status === 409
            ? "The report changed. Reload before submitting."
            : response.status === 413
              ? "Photos are too large. Retake them at a lower resolution."
              : "Unable to submit. Check your connection and try again.",
        );
        return;
      }
      await save((await response.json()).task);
      router.push("/app");
    } catch {
      show("Unable to submit. Please retry.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="desk handoff">
      <article>
        <small>
          {job.title} · Practice{" "}
          {closed ? "" : "· Step " + (index + 1) + " of 4"}
        </small>
        <h2>
          {closed
            ? t.state === "Reviewed"
              ? "Reviewed"
              : "Submitted for review"
            : step.title}
        </h2>
        {t.changeRequest && (
          <p role="status">Reviewer request: {t.changeRequest.note}</p>
        )}
        {!closed && profile.profession === "Doctor" && (
          <p className="hint">{job.hint}</p>
        )}
        {index < 3 ? (
          <>
            {index !== 1 && (
              <>
                <p className="hint">
                  {index === 0
                    ? "Include all items in one clear picture."
                    : "Photograph the quantity on the practice sheet, then enter it below."}
                </p>
                {image && <img src={image} alt="Attached evidence" />}
                <label className="pick">
                  <Camera size={20} />
                  {image ? "Replace photo" : "Take or upload photo"}
                  <input
                    type="file"
                    className="sr-only"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void capture(f);
                    }}
                  />
                </label>
              </>
            )}
            {index > 0 && (
              <>
                {index === 1 && (offline || live) && (
                  <button
                    className="pick"
                    disabled={busy}
                    onClick={() => void speak(!offline)}
                  >
                    <Mic size={20} />
                    {recording
                      ? "Cancel listening"
                      : offline
                        ? "Say the number"
                        : "Say the number with Sarvam"}
                  </button>
                )}
                {index === 1 && live && offline && !recording && (
                  <button
                    className="pick"
                    disabled={busy}
                    onClick={() => void speak(true)}
                  >
                    Use Sarvam voice
                  </button>
                )}
                {index === 1 && recording && (
                  <p role="status">
                    {profile.character} is listening. Pause after the number.
                  </p>
                )}
                <label>
                  {index === 1
                    ? "Your count"
                    : "Quantity on the " + job.document}
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={busy || recording}
                    maxLength={8}
                    value={amount}
                    onChange={(e) => {
                      setAudio(undefined);
                      setAmount(e.target.value);
                      show("");
                    }}
                  />
                </label>
                {amount && n === null && (
                  <p role="alert">Use a whole number from 0 to 9999.</p>
                )}
                {audio && <audio controls src={audio} />}
                {index === 1 && n !== null && (
                  <p className="hint">
                    Confirm {n} {job.item} before continuing.
                  </p>
                )}
              </>
            )}
            <button
              className="worker-button"
              disabled={!ready || busy || recording}
              onClick={next}
            >
              {index === 2 ? "Review report" : "Next"}
            </button>
          </>
        ) : (
          <>
            {closed && t.reviewer.remarks && <p>{t.reviewer.remarks}</p>}
            {t.evidence.map((e) => (
              <div className="proof" key={e.id}>
                <details>
                  <summary>
                    {e.label}
                    {e.transcript !== undefined ? " · " + e.transcript : ""}
                  </summary>
                  {e.type === "audio" ? (
                    <audio controls src={e.dataUrl} />
                  ) : e.dataUrl ? (
                    <img src={e.dataUrl} alt={e.label} />
                  ) : (
                    <p>Typed count: {e.transcript}</p>
                  )}
                </details>
                {!closed && (
                  <button
                    onClick={() => save({ ...t, currentStepId: e.stepId })}
                    disabled={busy}
                  >
                    Edit
                  </button>
                )}
              </div>
            ))}
            <p role="status">
              {issue || "Both counts match. All required evidence is attached."}
            </p>
            {difference(t) !== 0 && difference(t) !== null && (
              <p className="hint">
                Difference: {difference(t)}. Keep the original values until you
                can verify them.
              </p>
            )}
            <details className="my-4">
              <summary>Export report</summary>
              <button
                type="button"
                className="underline mr-6"
                onClick={() => window.print()}
              >
                Print / PDF
              </button>
              <button
                type="button"
                className="underline"
                onClick={() => {
                  const link = document.createElement("a");
                  link.href = URL.createObjectURL(
                    new Blob([JSON.stringify(t, null, 2)], {
                      type: "application/json",
                    }),
                  );
                  link.download = t.id + ".json";
                  link.click();
                  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
                }}
              >
                Download JSON
              </button>
            </details>
            {t.escalations.map((e) => (
              <p key={e.id}>For the reviewer: {e.workerRequest}</p>
            ))}
            {!closed && (
              <>
                <label>
                  Question for an expert (optional)
                  <textarea
                    maxLength={500}
                    value={question}
                    onChange={(e) => ask(e.target.value)}
                  />
                </label>
                <button
                  disabled={busy || !!issue}
                  onClick={submit}
                  className="worker-button"
                >
                  Submit for review
                </button>
              </>
            )}
          </>
        )}
        {busy && <p role="status">Working…</p>}
        {error && <p role="alert">{error}</p>}
      </article>
    </section>
  );
}
