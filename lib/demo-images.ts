import { analyzeCanvas } from "./image-quality";
import type { QualityMetrics } from "./types";

// ---------------------------------------------------------------------------
// Deterministic synthetic "field photographs" for the demo task pack.
// Drawn on a canvas, then measured by the REAL quality analyser — so the
// sharpness numbers the UI shows are computed, not hardcoded.
// ---------------------------------------------------------------------------

export type PhotoKind = "wide" | "nameplate" | "gauge" | "leak" | "doc";
export type Defect = "none" | "blur" | "dark" | "glare";

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A tiny pre-rendered noise tile, tiled with "overlay". This keeps the film-grain
// look at a fraction of the cost of a per-pixel loop over a 640x480 frame
// (measured: ~83 ms per image -> ~2 ms).
let NOISE_TILE: HTMLCanvasElement | null = null;

function noiseTile(): HTMLCanvasElement | null {
  if (NOISE_TILE) return NOISE_TILE;
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 160;
  c.height = 120;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(160, 120);
  const r = rng(9001);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = 128 + (r() - 0.5) * 56;
    img.data[i] = n;
    img.data[i + 1] = n;
    img.data[i + 2] = n;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  NOISE_TILE = c;
  return c;
}

function grain(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, amount = 16) {
  const tile = noiseTile();
  if (!tile) return;
  const pattern = ctx.createPattern(tile, "repeat");
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = Math.min(0.4, 0.12 + amount / 120);
  ctx.globalCompositeOperation = "overlay";
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawWide(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#8b93a7");
  sky.addColorStop(1, "#5d6577");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // floor
  ctx.fillStyle = "#3f4553";
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  // pump body
  ctx.fillStyle = "#1f6f5c";
  ctx.beginPath();
  ctx.roundRect(w * 0.22, h * 0.34, w * 0.42, h * 0.38, 10);
  ctx.fill();
  ctx.strokeStyle = "#0d3d33";
  ctx.lineWidth = 3;
  ctx.stroke();

  // motor barrel
  ctx.fillStyle = "#2c3a4f";
  ctx.beginPath();
  ctx.roundRect(w * 0.62, h * 0.42, w * 0.24, h * 0.26, 22);
  ctx.fill();
  ctx.strokeStyle = "#111a29";
  ctx.stroke();

  // cooling fins
  ctx.strokeStyle = "#41506b";
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const x = w * 0.635 + i * 15;
    ctx.beginPath();
    ctx.moveTo(x, h * 0.44);
    ctx.lineTo(x, h * 0.66);
    ctx.stroke();
  }

  // pipe
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(w * 0.22, h * 0.5);
  ctx.lineTo(w * 0.06, h * 0.5);
  ctx.stroke();

  // warning plate
  ctx.fillStyle = "#f59e42";
  ctx.fillRect(w * 0.26, h * 0.4, 44, 30);
  ctx.fillStyle = "#0b1120";
  ctx.font = "bold 13px sans-serif";
  ctx.fillText("DANGER", w * 0.268, h * 0.418);

  // cable
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(w * 0.86, h * 0.6);
  ctx.bezierCurveTo(w * 0.92, h * 0.8, w * 0.7, h * 0.9, w * 0.4, h * 0.88);
  ctx.stroke();

  grain(ctx, w, h, 11);
}

function drawNameplate(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#2b3340";
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.8);
  g.addColorStop(0, "#d7dbe2");
  g.addColorStop(1, "#a8afba");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(w * 0.1, h * 0.16, w * 0.8, h * 0.66, 6);
  ctx.fill();
  ctx.strokeStyle = "#6b7280";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#0b1120";
  ctx.font = "bold 20px monospace";
  ctx.fillText("KIRLOSKAR  —  MONOBLOCK PUMP", w * 0.14, h * 0.28);
  ctx.font = "16px monospace";
  const rows = [
    "MODEL        : KDS-2041",
    "SERIAL NO.   : PMP-2041",
    "RATING       : 7.5 kW / 415 V / 3 Ph",
    "HEAD / FLOW  : 32 m / 480 lpm",
    "SPEED        : 2900 rpm",
  ];
  rows.forEach((r, i) => ctx.fillText(r, w * 0.14, h * 0.39 + i * 26));

  ctx.strokeStyle = "#9aa3b0";
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(w * 0.14, h * 0.62 + i * 18);
    ctx.lineTo(w * 0.86, h * 0.62 + i * 18);
    ctx.stroke();
  }
  grain(ctx, w, h, 22);
}

function drawGauge(ctx: CanvasRenderingContext2D, w: number, h: number, reading = 78) {
  ctx.fillStyle = "#1b2330";
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h * 0.56;
  const r = Math.min(w, h) * 0.36;

  ctx.beginPath();
  ctx.arc(cx, cy, r + 16, 0, Math.PI * 2);
  ctx.fillStyle = "#e8ebf1";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#fbfcfe";
  ctx.fill();
  ctx.strokeStyle = "#0b1120";
  ctx.lineWidth = 2;
  ctx.stroke();

  // ticks 0..150
  for (let i = 0; i <= 30; i++) {
    const a = Math.PI * 0.75 + (i / 30) * Math.PI * 1.5;
    const long = i % 5 === 0;
    ctx.strokeStyle = "#0b1120";
    ctx.lineWidth = long ? 2.5 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - (long ? 20 : 10)), cy + Math.sin(a) * (r - (long ? 20 : 10)));
    ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
    ctx.stroke();
    if (long) {
      ctx.fillStyle = "#0b1120";
      ctx.font = "13px sans-serif";
      const val = (i / 30) * 150;
      ctx.fillText(String(val), cx + Math.cos(a) * (r - 36) - 8, cy + Math.sin(a) * (r - 36) + 5);
    }
  }

  // needle
  const a = Math.PI * 0.75 + (reading / 150) * Math.PI * 1.5;
  ctx.strokeStyle = "#dc2626";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 24), cy + Math.sin(a) * (r - 24));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#0b1120";
  ctx.fill();

  ctx.fillStyle = "#0b1120";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText(`TEMP  ${reading} °C`, cx - 62, cy + r * 0.62);
  ctx.font = "12px sans-serif";
  ctx.fillStyle = "#64748b";
  ctx.fillText("MOTOR BEARING  •  DE SIDE", cx - 82, cy + r * 0.82);
  grain(ctx, w, h, 33, 10);
}

function drawLeak(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#4a4f5a";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#5b616e";
  ctx.fillRect(0, 0, w, h * 0.3);
  ctx.fillStyle = "#1f6f5c";
  ctx.fillRect(w * 0.12, 0, w * 0.3, h * 0.34);
  ctx.fillStyle = "#2c3a4f";
  ctx.fillRect(w * 0.55, 0, w * 0.3, h * 0.3);

  // oil pool
  const g = ctx.createRadialGradient(w * 0.52, h * 0.68, 10, w * 0.52, h * 0.68, w * 0.3);
  g.addColorStop(0, "rgba(24,18,10,0.95)");
  g.addColorStop(0.6, "rgba(38,28,14,0.72)");
  g.addColorStop(1, "rgba(60,48,28,0.05)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(w * 0.52, h * 0.68, w * 0.26, h * 0.16, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // drips
  ctx.fillStyle = "rgba(20,15,8,0.85)";
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(w * (0.4 + i * 0.05), h * (0.42 + (i % 3) * 0.06), 7, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  grain(ctx, w, h, 44);
}

function drawDoc(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // a page on a dark workbench: keeps mean luminance realistic so the glare
  // rule does not misfire on an ordinary document capture
  ctx.fillStyle = "#4c525c";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#eef0f4";
  ctx.fillRect(w * 0.12, h * 0.05, w * 0.76, h * 0.9);
  ctx.strokeStyle = "#c7ccd4";
  ctx.strokeRect(w * 0.12, h * 0.05, w * 0.76, h * 0.9);

  ctx.fillStyle = "#0b1120";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("SERVICE LOG — KDS-2041", w * 0.17, h * 0.14);
  ctx.font = "12px sans-serif";
  const lines = [
    "Site: Plot 14, MIDC Phase II, Pune",
    "Last service date: 12 Mar 2026",
    "Run hours since last service: 1620 h",
    "Service interval (organizer): 2000 h",
    "Insulation resistance: 55 MΩ",
    "Technician: R. Kulkarni",
    "Remarks: bearing greased, coupling aligned",
  ];
  lines.forEach((l, i) => ctx.fillText(l, w * 0.17, h * 0.22 + i * 22));

  ctx.strokeStyle = "#9aa3b0";
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(w * 0.17, h * 0.62 + i * 20);
    ctx.lineTo(w * 0.83, h * 0.62 + i * 20);
    ctx.stroke();
  }
  ctx.strokeStyle = "#2563eb";
  ctx.lineWidth = 2;
  ctx.strokeRect(w * 0.16, h * 0.19, w * 0.5, h * 0.045); // highlight the run-hours row
  grain(ctx, w, h, 55, 8);
}

export interface SyntheticPhoto {
  dataUrl: string;
  metrics: QualityMetrics;
}

/**
 * Draw a synthetic field photo, apply the requested defect, and measure it.
 * Blur uses a real canvas blur filter with a downscale fallback.
 */
export function renderSyntheticPhoto(kind: PhotoKind, defect: Defect, reading = 78): SyntheticPhoto {
  const w = 640;
  const h = 480;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return {
      dataUrl: "",
      metrics: { sharpness: 0, luminance: 0, contrast: 0, verdict: "unchecked", reason: "Canvas unavailable." },
    };
  }

  const base = document.createElement("canvas");
  base.width = w;
  base.height = h;
  const bctx = base.getContext("2d", { willReadFrequently: true });
  if (!bctx) {
    return {
      dataUrl: "",
      metrics: { sharpness: 0, luminance: 0, contrast: 0, verdict: "unchecked", reason: "Canvas unavailable." },
    };
  }
  if (kind === "wide") drawWide(bctx, w, h);
  if (kind === "nameplate") drawNameplate(bctx, w, h);
  if (kind === "gauge") drawGauge(bctx, w, h, reading);
  if (kind === "leak") drawLeak(bctx, w, h);
  if (kind === "doc") drawDoc(bctx, w, h);

  if (defect === "blur") {
    try {
      ctx.filter = "blur(7px)";
      ctx.drawImage(base, 0, 0);
      ctx.filter = "none";
    } catch {
      // fallback: downscale then upscale
      const tmp = document.createElement("canvas");
      tmp.width = 40;
      tmp.height = 30;
      tmp.getContext("2d")?.drawImage(base, 0, 0, 40, 30);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(tmp, 0, 0, w, h);
    }
  } else {
    ctx.drawImage(base, 0, 0);
  }

  if (defect === "dark") {
    ctx.fillStyle = "rgba(3,6,14,0.80)";
    ctx.fillRect(0, 0, w, h);
  }
  if (defect === "glare") {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, w * 0.62);
    g.addColorStop(0, "rgba(255,255,255,0.96)");
    g.addColorStop(0.55, "rgba(255,255,255,0.72)");
    g.addColorStop(1, "rgba(255,255,255,0.1)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  return { dataUrl: canvas.toDataURL("image/jpeg", 0.82), metrics: analyzeCanvas(canvas) };
}
