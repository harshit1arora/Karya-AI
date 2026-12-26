import { kits, headwear, uniform } from "./wardrobe";
import type { Profession } from "./professions";
// Orthographic ellipsoids, with per-pixel depth testing and analytic surface normals.
// The software path also works in webviews with GPU acceleration disabled.
export type Expression =
  "rest" | "listening" | "thinking" | "clarifying" | "speaking";
export type Articulation = {
  open: number;
  round: number;
  at?: number;
  duration?: number;
  turn?: number;
};

// One signed arm position per phrase. Allow silence between gestures and
// skip quick acknowledgments. Use playback time so buffering pauses motion.
export function gesture({ at = 0, duration = 0, turn = 0 }: Articulation) {
  if (duration < 2.2 || turn % 4 === 3) return 0;
  const phase = at - 0.48 - (turn % 3) * 0.12;
  if (phase < 0) return 0;
  const cycle = Math.floor(phase / 6.8);
  const start = at - (phase % 6.8);
  const span = Math.min(2.25, duration - start - 0.06);
  if (span < 1.35 || at >= start + span) return 0;
  const t = (at - start) / span;
  const smooth = (n: number) => n * n * (3 - 2 * n);
  const rise =
    t < 0.38 ? smooth(t / 0.38) : t < 0.54 ? 1 : 1 - smooth((t - 0.54) / 0.46);
  return ((turn + cycle) % 2 ? -1 : 1) * rise;
}
export function portrait(ctx: CanvasRenderingContext2D, size: number, role: Profession = "Doctor") {
  const pixels = ctx.createImageData(size, size),
    rgba = pixels.data,
    depth = new Float32Array(size * size);
  const scale = size / 240;
  // Shared strand lighting table avoids trigonometry for every hair pixel.
  const strands = Float32Array.from({ length: 1024 }, (_, i) => {
    const arc = i / 4 - 64;
    return (
      0.09 +
      0.03 * Math.cos(arc * 1.87) +
      0.02 * Math.sin(arc * 3.7) +
      0.055 * Math.sin(arc * 0.32)
    );
  });
  return function render(
    female: boolean,
    angle: number,
    time: number,
    speech: Articulation,
    look: number,
    quiet: boolean,
    lift = 0,
    attention = 0,
    thought = 0,
    concern = 0,
    vertical = 0,
    pupilX = look,
    pupilY = vertical,
  ) {
    depth.fill(-300);
    rgba.fill(0);
    const breeze = quiet ? 0 : Math.sin(time * 1.9);
    const blink = quiet
      ? 1
      : Math.min(
          1,
          Math.abs(
            ((time + 1.1 + 0.55 * Math.sin(time * 0.61)) % 4.38) - 2.19,
          ) *
            9 +
            0.05,
        );
    if (quiet) look = vertical = pupilX = pupilY = 0;
    const shift = look * 8;
    angle += look * 0.095;
    let pitchSin = 0,
      pitchCos = 1;
    let co = Math.cos(angle),
      si = Math.sin(angle),
      bob = breeze * 0.75;
    function oval(
      x: number,
      y: number,
      z: number,
      a: number,
      b: number,
      d: number,
      paint: number,
      gloss = 0.1,
      face = false,
    ) {
      // Pitch head features around the ears, before the horizontal turn.
      if (pitchSin) {
        const dy = y - 106,
          dz = z - 4;
        y = 106 + dy * pitchCos + dz * pitchSin;
        z = 4 + dz * pitchCos - dy * pitchSin;
      }
      const u = (120 + shift + x * co + z * si) * scale,
        v = (y + bob) * scale,
        base = z * co - x * si;
      const w = Math.sqrt(a * a * co * co + d * d * si * si) * scale;
      const x0 = Math.max(0, Math.floor(u - w)),
        x1 = Math.min(size, Math.ceil(u + w)),
        y0 = Math.max(0, Math.floor(v - b * scale)),
        y1 = Math.min(size, Math.ceil(v + b * scale));
      const A0 = (si * si) / (a * a) + (co * co) / (d * d),
        B0 = si * co * (1 / (d * d) - 1 / (a * a)),
        C0 = (co * co) / (a * a) + (si * si) / (d * d);
      const red = paint >> 16,
        green = (paint >> 8) & 255,
        blue = paint & 255;
      for (let r = y0; r < y1; r++) {
        const dy = (r - v) / scale,
          ny = dy / (b * b),
          q = 1 - ny * dy;
        // Taper the lower face gradually from cheekbone to chin.
        const jaw = face ? Math.max(0, (dy - 7) / 55) : 0;
        const width = a * (1 - jaw * (female ? 0.28 : 0.11));
        const adjust = 1 / (width * width) - 1 / (a * a);
        const A = A0 + si * si * adjust,
          B = B0 - si * co * adjust,
          C = C0 + co * co * adjust;
        for (let col = x0; col < x1; col++) {
          const at = r * size + col,
            dx = (col - u) / scale,
            disc = A * q - (dx * dx) / (width * width * d * d);
          if (disc <= 0) continue;
          const nz = Math.sqrt(disc),
            dz = (nz - dx * B) / A,
            h = base + dz;
          if (h < depth[at]) continue;
          depth[at] = h;
          const nx = C * dx + B * dz,
            len = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
          const shade =
            0.66 +
            0.36 * Math.max(0, (-0.46 * nx - 0.58 * ny + 0.67 * nz) * len);
          let spec = Math.max(0, (-0.24 * nx - 0.31 * ny + 0.92 * nz) * len);
          spec *= spec;
          spec *= spec;
          spec *= spec;
          spec *= spec;
          const rim = 1 - nz * len,
            shine = 255 * spec * gloss + rim * rim * 29;
          const k = at * 4;
          rgba[k] = red * shade + shine;
          rgba[k + 1] = green * shade + shine;
          rgba[k + 2] = blue * shade + shine + rim * 10;
          rgba[k + 3] = 255;
          if (paint === hair) {
            const local = dx * co - dz * si;
            const arc =
              female && b > 75
                ? Math.abs(local) + dy * 0.065 + dy * dy * 0.001
                : female
                  ? Math.sqrt((local - 16) ** 2 + (dy - 34) ** 2)
                  : dy + local * 0.29 + 0.004 * local * local;
            const sheen = strands[256 + Math.trunc(arc * 4)];
            tint(k, female ? 0x955d52 : 0x63556b, sheen);
          }
          if (face) {
            const front = dx * si + dz * co;
            if (front > 0)
              detail(
                k,
                dx * co - dz * si,
                106 + dy * pitchCos - front * pitchSin,
              );
          }
        }
      }
    }
    function strand(path: number[][], r: number, color: number) {
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i],
          n = Math.ceil(
            Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) /
              Math.max(0.8, r * 0.37),
          );
        for (let j = 0; j <= n; j++) {
          const f = j / n;
          oval(
            a[0] + (b[0] - a[0]) * f,
            a[1] + (b[1] - a[1]) * f,
            a[2] + (b[2] - a[2]) * f,
            r,
            r,
            r,
            color,
            0.03,
          );
        }
      }
    }
    const hair = female ? 0x321d24 : 0x211d24,
      skin = female ? 0xe29a73 : 0xcf885f,
      scrub = role==="Doctor" ? (female ? 0x904667 : 0x196b71) : kits[role].shirt,
      cloth = kits[role].jacket,
      steel = 0xa7bcc9,
      ink = 0x282433;
    // Coat, sleeves, scrubs and stethoscope
    oval(0, 239, 0, 92, 72, 40, role==="Doctor"?0xeee7ec:cloth);
    for (const side of [-1, 1]) oval(side * 76, 236, -2, 26, 49, 32, cloth);
    // A single palm-up gesture. The elbow leads, then the wrist opens toward
    // the chest. Fingers follow a shallow curve instead of pointing straight up.
    if (!quiet && Math.abs(lift) > 0.02) {
      const side = role==="Doctor"?Math.sign(lift):(female?1:-1),
        amount = Math.abs(lift);
      const beat = Math.sin((speech.at ?? 0) * 4.2) * amount;
      const x = side * (78 - 17 * amount + 3 * beat),
        y = 271 - 77 * amount + beat * 2;
      const z = 47 + 19 * amount;
      const wrist = [x + side * 12, y + 16, z - 3];
      strand(
        [[side * 87, 258, 18], [side * 83, y + 31, z - 14], wrist],
        14,
        cloth,
      );
      oval(wrist[0], wrist[1] + 1, wrist[2] + 5, 12, 7, 9, 0xd9dce6);
      strand(
        [
          [wrist[0], wrist[1] - 3, wrist[2] + 9],
          [x + side * 4, y + 3, z + 3],
        ],
        8.6,
        skin,
      );
      oval(x, y, z + 3, 13, 9, 9, skin);
      for (let k = 0; k < 4; k++) {
        const reach = [13, 16, 15, 11][k] + beat,
          h = y - 5 + 3.2 * k,
          depth = z + 4 - 2 * k;
        strand(
          [
            [x - side * 5, h, depth],
            [x - side * (reach + 1), h - 3, depth + 1],
            [
              x - side * (reach + 6),
              h - 3 - amount * (4 - k) + beat,
              depth + 2,
            ],
          ],
          2.25,
          skin,
        );
      }
      strand(
        [
          [x + side * 6, y - 2, z + 4],
          [x + side * 3, y - 10, z + 6],
          [x - side * 3, y - 13, z + 7],
        ],
        3.1,
        skin,
      );
    }
    oval(0, 225, 26, 38, 49, 19, scrub);
    oval(0, 165, 3, 24, 32, 23, skin);
    oval(0, 175, 14, 23, 17, 14, skin);
    if(role!=="Doctor") uniform(role,oval,strand,skin,female?-1:1);
    else {
    for (const s of [-1, 1]) {
      oval(s * 51, 213, 17, 29, 41, 22, cloth);
      strand(
        [
          [s * 28, 176, 23],
          [s * 38, 192, 35],
          [s * 24, 195, 41],
          [s * 33, 204, 42],
          [s * 18, 240, 45],
        ],
        8,
        cloth,
      );
      strand(
        [
          [s * 25, 169, 12],
          [s * 37, 180, 29],
          [s * 49, 195, 42],
          [s * 49, 219, 45],
        ],
        3,
        0x30324b,
      );
    }
    strand(
      [
        [-49, 218, 45],
        [-47, 230, 47],
        [-39, 234, 49],
        [-33, 229, 49],
        [-31, 217, 48],
      ],
      2.5,
      steel,
    );
    oval(49, 218, 48, 13, 13, 5, steel, 0.6);
    oval(49, 218, 52, 10, 10, 3, ink);
    oval(49, 218, 55, 7, 7, 2, steel, 0.5);
    }
    pitchSin = Math.sin(vertical * 0.215);
    pitchCos = Math.cos(vertical * 0.215);
    const head =
      angle +
      (quiet
        ? 0
        : 0.022 * Math.sin(time * 1.3) +
          look * 0.265 +
          thought * 0.08 +
          lift * 0.042);
    co = Math.cos(head);
    si = Math.sin(head);
    const nod = Math.pow(Math.max(0, Math.sin(time * 2.05)), 6);
    const emphasis = Math.max(
      0,
      Math.sin(Math.min(1, (speech.at ?? 0) / 0.84) * Math.PI),
    );
    bob += quiet
      ? 0
      : 0.58 * Math.sin(time * 2.6) +
        attention * nod * 2.5 +
        emphasis * 1.3 -
        thought;
    const brow = quiet ? 0 : 2.3 * attention + 1.7 * emphasis + 1.4 * concern;
    const eyeX = quiet
      ? 0
      : pupilX * 2.5 +
        (1 - Math.abs(pupilX)) * (thought * 0.85 + 0.2 * Math.sin(time * 1.8));
    const eyeY = (pupilY * 1.85 - thought * (1 - Math.abs(pupilY))) * blink;

    const o = Math.min(1, speech.open),
      round = Math.min(1, speech.round);
    const smile = (1 - concern * 0.94 - thought * 0.55) * (1 - o) * 3.4;
    const mw = (female ? 15 : 16) + o - 7 * round;
    function tint(k: number, color: number, opacity: number) {
      if (opacity <= 0) return;
      const w = Math.min(1, opacity);
      rgba[k] += ((color >> 16) - rgba[k]) * w;
      rgba[k + 1] += (((color >> 8) & 255) - rgba[k + 1]) * w;
      rgba[k + 2] += ((color & 255) - rgba[k + 2]) * w;
    }
    // The eyelids, cheeks and lips share the skin surface, including during rotation.
    function detail(k: number, x: number, y: number) {
      const u = Math.abs(x),
        s = x < 0 ? -1 : 1;
      const line = female
        ? 61 + Math.abs(x - 12) * 0.32 + u * u * 0.005
        : 59 + u * u * 0.007 + 0.13 * x;
      if (y < line || u > (female ? 51 : 53)) {
        const wave = Math.sqrt((x - 13) ** 2 + (y - 30) ** 2);
        tint(k, hair, 1);
        tint(
          k,
          0x976961,
          0.09 + 0.055 * Math.cos(wave * 1.5) + 0.07 * Math.sin(wave * 0.24),
        );
        return;
      }
      if (!female && y > 119) {
        const boundary = 124 + 22 * (1 - u / 54);
        tint(k, 0x38232b, (y - boundary) * 0.023);
      }
      if (y < 132) {
        const cheek = 1 - ((u - 30) / 20) ** 2 - ((y - 116) / 13) ** 2;
        tint(k, 0xea5561, cheek * (female ? 0.27 : 0.12));
        tint(
          k,
          0xffe6c7,
          0.22 * (1 - ((u - 29) / 14) ** 2 - ((y - 111) / 4) ** 2),
        );
      }
      if (y > 77 && y < 115 && u > 5 && u < 41) {
        const a = (u - 22) / 12.8,
          curve = 1 - a * a;
        const center = 103 - a * 1.75,
          dy = y - center;
        const height = (female ? 6.7 : 5.8) * blink;
        const top = -height * curve,
          bottom = height * 0.84 * curve;
        tint(
          k,
          0x692b35,
          (female ? 0.37 : 0.25) * (1 - a * a * 0.59 - ((dy + 5) / 8) ** 2),
        );
        if (curve > 0 && dy > top && dy < bottom) {
          tint(k, 0xfff2dd, 1);
          const ix = u - 22 - s * eyeX,
            iy = y - 102 - eyeY;
          const r = ix * ix + iy * iy;
          if (r < 39) {
            tint(k, 0x31181e, 1);
            if (r < 29) tint(k, 0xab6031, 0.62 + iy * 0.09);
            if (r < 12) tint(k, 0x160f18, 1);
            if (
              (ix + 2 * s) ** 2 + (iy + 2) ** 2 < 1.95 ||
              (ix - 2 * s) ** 2 + (iy - 2) ** 2 < 0.5
            )
              tint(k, 0xfffdfa, 1);
          }
          tint(k, 0x4b2427, 0.4 - (dy - top) * 0.18);
        }
        if (curve > 0) tint(k, 0x763933, 1 - Math.abs(dy - bottom) * 1.6);
        if (a >= -1 && a < (female ? 1.29 : 1.06)) {
          const wing = a > 1 ? -(a - 1) * 9 : top;
          const thick =
            (female ? 1.65 : 1.25) * Math.min(1, (a + 1) * 2, (1.32 - a) * 3.3);
          tint(k, 0x20111a, thick + 0.5 - Math.abs(dy - wing + 0.65));
          if (curve > 0)
            tint(k, 0x783c32, 0.6 - Math.abs(dy - top + 3.5) * 0.74);
        }
        const t = (u - 9) / 28;
        if (t >= 0 && t < 1) {
          const arch =
            89 -
            brow -
            1.7 * concern * (1 - t) -
            4.2 * Math.sin(t * 3.6) -
            s * thought;
          tint(
            k,
            hair,
            (female ? 2 : 2.75) * Math.min(1, 0.5 + t * 8, 2.5 * (1 - t)) +
              0.45 -
              Math.abs(y - arch),
          );
        }
      }
      // Feather the bridge and tip into the cheek shading.
      if (y > 101 && y < 125 && u < 10) {
        tint(
          k,
          0x894232,
          0.34 * (1 - ((u - 5) / 3.8) ** 2 - ((y - 115) / 10) ** 2),
        );
        tint(k, 0xffe6bc, 0.32 * (1 - (u / 2.8) ** 2 - ((y - 115) / 9) ** 2));
        tint(k, 0xffd8aa, 0.42 * (1 - (u / 4) ** 2 - ((y - 117) / 2.8) ** 2));
        tint(k, 0x853d32, 0.45 * (1 - (u / 5) ** 2 - ((y - 121) / 1.8) ** 2));
        tint(
          k,
          0x612a2b,
          0.67 * (1 - ((u - 4) / 2.2) ** 2 - ((y - 121) / 1.25) ** 2),
        );
      }
      if (y > 125 && u < mw) {
        const a = u / mw,
          h = 1 - a * a,
          dy = y - 136 + smile * a * a;
        const upper =
          -h * (4.5 * o + (female ? 3.8 : 2.7) - 1.3 * Math.max(0, 1 - a * 4));
        const lower = h * (7.5 * o + (female ? 4.4 : 3.1));
        if (dy > upper && dy < lower) {
          tint(
            k,
            dy < 0
              ? female
                ? 0x9f3046
                : 0x934637
              : female
                ? 0xdb5362
                : 0xba5d50,
            0.96,
          );
          tint(
            k,
            0xffc4ab,
            0.62 * (1 - ((dy - lower + 1.5) / 1.3) ** 2 - a * a * 3),
          );
          if (dy > -h * 4.5 * o - 0.6 && dy < h * 7.5 * o + 0.5) {
            tint(k, 0x531926, 1);
            if (o > 0.24 && round < 0.7 && a < 0.77 && dy < -1.55 * o)
              tint(k, 0xfff3dd, 1);
            if (dy > 4 * o && a < 0.52) tint(k, 0xba4f5e, 1);
          }
        }
      }
    }
    if (female) {
      oval(0, 110, -30, 62, 86, 42, hair);
      for (const side of [-1, 1]) oval(side * 48, 124, -18, 17, 78, 26, hair);
    }
    oval(0, 84, -6, 57, 67, 56, hair);
    oval(
      0,
      106 + o * 0.55,
      4,
      female ? 52 : 54,
      59 + o * 1.4,
      54,
      skin,
      0.06,
      true,
    );
    for (const s of [-1, 1]) {
      oval(s * 52, 106, 1, 9, 14, 9, skin);
      oval(s * 54, 107, 8, 4, 8, 3, 0xad5945);
      if (female) oval(s * 55, 120, 9, 3.5, 5, 3.5, 0xffcf73, 0.56);
    }
    if (female) {
      if(!kits[role].hat) oval(-17, 54, 19, 39, 30, 33, hair, 0.05);
      if(!kits[role].hat) oval(34, 59, 15, 23, 32, 27, hair, 0.055);
      for (const side of [-1, 1]) {
        strand(
          [
            [side * 47, 72, 22],
            [side * 51, 87, 19],
            [side * 50, 100, 18],
            [side * 48, 110, 20],
          ],
          1.45,
          hair,
        );
      }
    } else if (!kits[role].hat) {
      oval(-6, 41, 11, 48, 28, 40, hair, 0.095);
      oval(18, 38, 21, 34, 23, 34, hair, 0.08);
      oval(-34, 50, 8, 21, 29, 26, hair, 0.055);
    }
    headwear(role,oval,strand);
    // Ambient shading at depth boundaries
    for (let p = size * 5 + 4; p < depth.length; p++)
      if (depth[p] > -290) {
        const k = p * 4,
          f =
            1 -
            0.14 *
              Math.min(
                1,
                Math.max(0, depth[p - size * 5 - 4] - depth[p] - 3) / 12,
              );
        rgba[k] *= f;
        rgba[k + 1] *= f;
        rgba[k + 2] *= f;
      }
    ctx.putImageData(pixels, 0, 0);
  };
}
