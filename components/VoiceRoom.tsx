"use client";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import {
  ArrowUp,
  ArrowLeft,
  Mic,
  Square,
  Paperclip,
  Volume2,
  VolumeX,
  SlidersHorizontal,
  X,
  Rotate3d,
} from "lucide-react";
import { Companion } from "./Companion";
import { CompanionSwitch } from "./CompanionSwitch";
import { ThemeSwitch } from "./ThemeSwitch";
import type { Articulation } from "@/lib/portrait";
import "./task-studio.css";

type RoomProps = {
  name: string;
  profession?: string;
  mouth: RefObject<Articulation>;
  onSwitch: (value: "Mira" | "Arin") => void;
  title: string;
  step: string;
  progress: number;
  total: number;
  speaking: boolean;
  listening: boolean;
  busy: boolean;
  locked: boolean;
  muted: boolean;
  toggleMute: () => void;
  back?: () => void;
  backHref?: string;
  backLabel: string;
  settings: ReactNode;
  caption: string;
  children: ReactNode;
  panel?: ReactNode;
  closePanel?: () => void;
  panelTitle?: string;
  tools: ReactNode;
  notice?: ReactNode;
};
export function VoiceRoom({
  name,
  profession,
  mouth,
  onSwitch,
  title,
  step,
  progress,
  total,
  speaking,
  listening,
  busy,
  locked,
  muted,
  toggleMute,
  back,
  backHref,
  backLabel,
  settings,
  caption,
  children,
  panel,
  closePanel,
  panelTitle,
  tools,
  notice,
}: RoomProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const status = speaking
    ? "Speaking"
    : busy
      ? "Working"
      : listening
        ? "Listening"
        : "Ready";
  const muteLabel = muted ? "Enable voice" : "Mute voice";
  const captionBox = useRef<HTMLParagraphElement>(null);
  const sheet = useRef<HTMLElement>(null);
  useEffect(() => {
    if (captionBox.current) captionBox.current.scrollTop = 0;
  }, [caption]);
  useEffect(() => {
    if (sheet.current)
      sheet.current.scrollTop =
        panelTitle === "Conversation" ? sheet.current.scrollHeight : 0;
  }, [panelTitle]);
  return (
    <section
      className="voice-room"
      aria-label="Copilot"
      data-state={status}
      data-panel={!!panelTitle}
      onKeyDown={(e) => {
        if (
          e.key === "Escape" &&
          !e.currentTarget.querySelector("dialog[open]")
        )
          closePanel?.();
      }}
    >
      <div className="room-top">
        <div className="room-context">
          {backHref ? (
            <a href={backHref} aria-label={backLabel} title={backLabel}>
              <ArrowLeft />
            </a>
          ) : (
            <button
              type="button"
              disabled={locked}
              onClick={back}
              aria-label={backLabel}
              title={backLabel}
            >
              <ArrowLeft />
            </button>
          )}
          <div>
            <strong>{title}</strong>
            <small>{profession}</small>
          </div>
        </div>
        <CompanionSwitch
          active={name}
          profession={profession}
          disabled={locked}
          onChange={onSwitch}
        />
        <div className="room-tools">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muteLabel}
            title={muteLabel}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          <ThemeSwitch />
          <button
            type="button"
            aria-label="Copilot settings"
            title="Copilot settings"
            onClick={() => dialog.current?.showModal()}
          >
            <SlidersHorizontal />
          </button>
        </div>
      </div>
      <dialog
        ref={dialog}
        aria-label="Copilot settings"
        className="room-settings"
      >
        <div className="room-sheet-head">
          <h2>Copilot settings</h2>
          <button
            aria-label="Close settings"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        {settings}
      </dialog>
      <div className="room-body">
        <div className="room-main">
          <div className="room-step">
            <span>{step}</span>
            <progress
              aria-label="Steps complete"
              max={total || 1}
              value={progress}
            />
          </div>
          <div className="room-stage">
            <div className="room-orbit">
              <div className="room-face" key={name + profession}>
                <Companion
                  name={name}
                  profession={profession || "Other field work"}
                  mouth={mouth}
                  expression={
                    speaking
                      ? "speaking"
                      : busy
                        ? "thinking"
                        : listening
                          ? "listening"
                          : "rest"
                  }
                />
              </div>
              <small aria-hidden="true">
                <Rotate3d size={16} />
                360&deg;
              </small>
            </div>
          </div>
          <div className="room-state" role="status">
            <span aria-hidden="true">
              {[6, 12, 18, 10, 15, 7, 11].map((height, i) => (
                <i
                  key={i}
                  style={{ height, animationDelay: i * -115 + "ms" }}
                />
              ))}
            </span>
            {name} &middot; {status}
          </div>
          <p className="room-caption" ref={captionBox} aria-live="polite">
            {caption}
          </p>
          {notice}
          <div className="room-entry">{children}</div>
          <div className="room-links">{tools}</div>
        </div>
        {panelTitle && (
          <aside className="room-sheet" aria-label={panelTitle} ref={sheet}>
            <div className="room-sheet-head">
              <h2>{panelTitle}</h2>
              <button aria-label="Close panel" onClick={closePanel}>
                <X />
              </button>
            </div>
            {panel}
          </aside>
        )}
      </div>
    </section>
  );
}

type InputProps = {
  value: string;
  onText: (s: string) => void;
  send: () => void;
  disabled: boolean;
  listening: boolean;
  toggle: () => void;
  micDisabled: boolean;
  placeholder: string;
  sendLabel: string;
  micLabel: string;
  file?: { label: string; accept: string; upload: (file: File) => void };
};
export function RoomInput({
  value,
  onText,
  send,
  disabled,
  listening,
  toggle,
  micDisabled,
  placeholder,
  sendLabel,
  micLabel,
  file,
}: InputProps) {
  return (
    <form
      className="room-composer"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim() && !disabled) send();
      }}
    >
      {file && (
        <label title={file.label}>
          <Paperclip />
          <input
            type="file"
            aria-label={file.label}
            accept={file.accept}
            disabled={disabled}
            onChange={(e) => {
              const selected = e.target.files?.[0];
              e.target.value = "";
              if (selected) file.upload(selected);
            }}
          />
        </label>
      )}
      <input
        type="text"
        aria-label="Task message"
        maxLength={1500}
        disabled={disabled}
        value={value}
        onChange={(e) => onText(e.target.value)}
        placeholder={placeholder}
      />
      <button
        className="room-mic"
        type="button"
        title={micLabel}
        aria-label={micLabel}
        aria-pressed={listening}
        disabled={micDisabled}
        onClick={toggle}
      >
        {listening ? <Square fill="currentColor" /> : <Mic />}
      </button>
      <button
        title={sendLabel}
        aria-label={sendLabel}
        disabled={disabled || !value.trim()}
        className="room-send"
      >
        <ArrowUp />
      </button>
    </form>
  );
}
