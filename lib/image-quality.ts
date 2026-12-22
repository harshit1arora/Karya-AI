import type { QualityMetrics, QualityStatus } from "./types";

// ---------------------------------------------------------------------------
// Real, measurable evidence-quality detection.
// Blur is the variance of the Laplacian; lighting is mean luminance and
// contrast is the luminance standard deviation. No model, no guessing.
// ---------------------------------------------------------------------------

export const THRESHOLDS = {
  blurVariance: 14, // below this the frame has no usable edge detail
  darkLuminance: 52,
  glareLuminance: 226,
  lowContrast: 16,
};

const W = 320; // analysis width (performance)

function toGray(data: Uint8ClampedArray, w: number, h: number): Float32Array {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    g[i] = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
  }
  return g;
}

/** 4-neighbour Laplacian, returns variance of the response. */
export function laplacianVariance(gray: Float32Array, w: number, h: number): number {
  const res: number[] = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      res.push(v);
    }
  }
  if (!res.length) return 0;
  const mean = res.reduce((a, b) => a + b, 0) / res.length;
  const variance = res.reduce((a, b) => a + (b - mean) ** 2, 0) / res.length;
  return Math.round(variance * 100) / 100;
}

function stats(gray: Float32Array) {
  let sum = 0;
  for (let i = 0; i < gray.length; i++) sum += gray[i];
  const mean = sum / gray.length;
  let sq = 0;
  for (let i = 0; i < gray.length; i++) sq += (gray[i] - mean) ** 2;
  return { mean: Math.round(mean * 10) / 10, sd: Math.round(Math.sqrt(sq / gray.length) * 10) / 10 };
}

export function verdictFor(m: Omit<QualityMetrics, "verdict" | "reason">): {
  verdict: QualityStatus;
  reason: string;
} {
  if (m.sharpness < THRESHOLDS.blurVariance)
    return {
      verdict: "blurred",
      reason: `Edge detail too low (Laplacian variance ${m.sharpness} < ${THRESHOLDS.blurVariance}). The reading cannot be verified from this frame.`,
    };
  if (m.luminance < THRESHOLDS.darkLuminance)
    return {
      verdict: "dark",
      reason: `Frame is under-exposed (mean luminance ${m.luminance} < ${THRESHOLDS.darkLuminance}).`,
    };
  if (m.luminance > THRESHOLDS.glareLuminance)
    return {
      verdict: "glare",
      reason: `Frame is blown out (mean luminance ${m.luminance} > ${THRESHOLDS.glareLuminance}); digits are likely washed out.`,
    };
  if (m.contrast < THRESHOLDS.lowContrast)
    return {
      verdict: "unreadable",
      reason: `Very low contrast (σ ${m.contrast} < ${THRESHOLDS.lowContrast}); text will not be legible.`,
    };
  return { verdict: "good", reason: "Sharp, evenly lit and legible." };
}

export function analyzeCanvas(canvas: HTMLCanvasElement): QualityMetrics {
  const w = W;
  const h = Math.max(1, Math.round((canvas.height / canvas.width) * W));
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const ctx = off.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return {
      sharpness: 0,
      luminance: 0,
      contrast: 0,
      verdict: "unchecked",
      reason: "Canvas unavailable in this environment.",
    };
  }
  ctx.drawImage(canvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const gray = toGray(data, w, h);
  const sharpness = laplacianVariance(gray, w, h);
  const s = stats(gray);
  const base = { sharpness, luminance: s.mean, contrast: s.sd };
  const v = verdictFor(base);
  return { ...base, ...v };
}

export async function analyzeFile(file: File | Blob): Promise<{ dataUrl: string; metrics: QualityMetrics }> {
  if(file.size>12000000 || !/^image\/(jpeg|png|webp)$/.test(file.type))throw Error("Choose a JPEG, PNG or WebP under 12 MB.");
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error("Could not read the file."));
    fr.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("Could not decode the image."));
    i.src = dataUrl;
  });
  const canvas = document.createElement("canvas");
  const scale=Math.min(1,1440/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width = Math.round(img.naturalWidth*scale);
  canvas.height = Math.round(img.naturalHeight*scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Image preview unavailable");
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  return { dataUrl:canvas.toDataURL("image/jpeg",0.82), metrics: analyzeCanvas(canvas) };
}
