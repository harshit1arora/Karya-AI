"use client";

import { motion } from "framer-motion";
import { AudioLines, Loader2, Mic, MicOff, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type OrbState = "ready" | "listening" | "processing" | "speaking" | "unclear" | "interrupted";

const LABEL: Record<OrbState, { en: string; hi: string }> = {
  ready: { en: "Tap to talk", hi: "बोलने के लिए दबाएँ" },
  listening: { en: "Listening…", hi: "सुन रहा हूँ…" },
  processing: { en: "Understanding…", hi: "समझ रहा हूँ…" },
  speaking: { en: "Speaking…", hi: "बोल रहा हूँ…" },
  unclear: { en: "Didn't catch that", hi: "समझ नहीं आया" },
  interrupted: { en: "Needs attention", hi: "ध्यान दें" },
};

const HINT: Record<OrbState, { en: string; hi: string }> = {
  ready: { en: "tap to speak", hi: "दबाकर बोलिए" },
  listening: { en: "pause to send · tap to stop", hi: "रुकें तो भेजूँगा · दबाकर रोकें" },
  processing: { en: "Sarvam AI", hi: "Sarvam AI" },
  speaking: { en: "tap to interrupt", hi: "दबाकर बीच में बोलें" },
  unclear: { en: "tap to retry", hi: "दोबारा दबाएँ" },
  interrupted: { en: "see message", hi: "संदेश देखें" },
};

export function VoiceOrb({
  state,
  onPress,
  disabled,
  elapsed,
  lang,
  level = 0,
}: {
  state: OrbState;
  onPress: () => void;
  disabled?: boolean;
  elapsed?: number;
  lang?: string;
  level?: number;
}) {
  const hi = lang === "hi-IN";
  const active = state === "listening" || state === "speaking";
  const tone =
    state === "unclear"
      ? "from-warning to-warning/80"
      : state === "interrupted"
        ? "from-critical to-critical/80"
        : state === "processing"
          ? "from-violet to-primary/90"
          : state === "speaking"
            ? "from-primary to-violet"
            : "from-primary to-primary-hover";

  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        onClick={onPress}
        disabled={disabled}
        aria-label={state === "listening" ? "Stop recording" : state === "speaking" ? "Interrupt and speak" : "Start recording"}
        aria-pressed={state === "listening"}
        className={cn(
          "group relative grid h-[86px] w-[86px] place-items-center rounded-full transition-transform duration-200",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary",
          disabled ? "opacity-50" : "hover:scale-[1.03] active:scale-[0.98]",
        )}
      >
        {/* halo rings while active */}
        {active ? (
          <>
            <span className="absolute inset-0 animate-pulse-ring rounded-full bg-primary/35" />
            <span
              className="absolute inset-0 animate-pulse-ring rounded-full bg-primary/25"
              style={{ animationDelay: "0.9s" }}
            />
          </>
        ) : null}

        {/* live microphone level */}
        {state === "listening" ? (
          <span
            className="absolute inset-0 rounded-full bg-primary/30 transition-transform duration-75"
            style={{ transform: `scale(${1 + Math.min(1, level) * 0.32})` }}
          />
        ) : null}
        {/* outer progress-style track */}
        <span
          className={cn(
            "absolute inset-0 rounded-full border",
            state === "unclear"
              ? "border-warning/40"
              : state === "interrupted"
                ? "border-critical/40"
                : "border-primary/25",
          )}
        />
        <span className="absolute inset-[5px] rounded-full bg-surface/60" />

        <span
          className={cn(
            "relative grid h-[66px] w-[66px] place-items-center rounded-full bg-gradient-to-br text-white",
            "shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_18px_-6px_rgba(37,99,235,0.65)]",
            tone,
          )}
        >
          {state === "processing" ? (
            <Loader2 size={24} className="animate-spin" />
          ) : state === "listening" ? (
            <span className="flex items-end gap-[3px]">
              {[0.45, 0.85, 0.6, 1, 0.5, 0.75].map((h, i) => (
                <motion.span
                  key={i}
                  className="w-[3px] rounded-full bg-white"
                  animate={{ height: [8, 8 + h * 20, 8] }}
                  transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.07 }}
                />
              ))}
            </span>
          ) : state === "speaking" ? (
            <Volume2 size={25} />
          ) : state === "unclear" ? (
            <MicOff size={25} />
          ) : (
            <Mic size={25} />
          )}
        </span>
      </button>

      <div className="text-center leading-tight">
        <div
          className={cn(
            "text-[12px] font-semibold",
            state === "unclear"
              ? "text-warning"
              : state === "interrupted"
                ? "text-critical"
                : "text-fg",
          )}
        >
          {hi ? LABEL[state].hi : LABEL[state].en}
        </div>
        <div className="mt-0.5 flex items-center justify-center gap-1 text-[10px] text-faint">
          <AudioLines size={8.5} />
          <span className="font-mono">{lang ?? "hi-IN"}</span>
          {typeof elapsed === "number" && state === "listening" ? (
            <span className="font-mono text-primary tnum">· {elapsed.toFixed(1)}s</span>
          ) : (
            <span>· {hi ? HINT[state].hi : HINT[state].en}</span>
          )}
        </div>
      </div>
    </div>
  );
}
