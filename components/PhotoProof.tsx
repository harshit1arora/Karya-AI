"use client";
import { useState } from "react";
import type { Mark } from "@/lib/photo-review";
import "./photo-proof.css";

export function PhotoProof({
  src,
  marks,
  point,
}: {
  src: string;
  marks: Mark[];
  point?: (x: number, y: number) => void;
}) {
  const [hidden, hide] = useState(false);
  const picture = (
    <>
      <img src={src} alt="Attached evidence" />
      {!hidden && marks.map((m, i) => (
        <span
          key={i}
          className="photoRect"
          style={{
            left: m.x * 100 + "%",
            top: m.y * 100 + "%",
            width: m.w * 100 + "%",
            height: m.h * 100 + "%",
          }}
        >
          <b>{i + 1}</b>
        </span>
      ))}
    </>
  );
  return (
    <div className="photoProof">
      {point ? (
        <button
          type="button"
          className="proofFrame"
          aria-label="Mark a spot on the photo"
          onClick={(e) => {
            hide(false);
            const rect = e.currentTarget.getBoundingClientRect();
            point(
              e.detail ? (e.clientX - rect.left) / rect.width : 0.5,
              e.detail ? (e.clientY - rect.top) / rect.height : 0.5,
            );
          }}
        >
          {picture}
        </button>
      ) : (
        <div className="proofFrame">{picture}</div>
      )}
      {marks.length>0 && <button type="button" className="toggleMarks" onClick={()=>hide(!hidden)}>{hidden?"Show highlights":"Hide highlights"}</button>}
      {marks.map((m, i) => (
        <div className="proofKey" key={i}>
          <b>{i + 1}</b>
          {m.kind === "manual" ? "Worker’s focus" : m.kind + " · " + m.value}
        </div>
      ))}
    </div>
  );
}
