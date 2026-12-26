import type { Profession } from "./professions";

type Kit = {
  jacket: number;
  shirt: number;
  accent: number;
  hat: number;
  tool: string;
};
export const kits: Record<Profession, Kit> = {
  Doctor: {
    jacket: 0xfffaf4,
    shirt: 0x167979,
    accent: 0x299594,
    hat: 0,
    tool: "Stethoscope",
  },
  Plumber: {
    jacket: 0x2265ac,
    shirt: 0x122f51,
    accent: 0x84d8ff,
    hat: 0x2165ad,
    tool: "Open-end wrench",
  },
  Electrician: {
    jacket: 0x273951,
    shirt: 0x344660,
    accent: 0xffc627,
    hat: 0xffc21a,
    tool: "Screwdriver",
  },
  "Maintenance technician": {
    jacket: 0x465564,
    shirt: 0x182e3e,
    accent: 0x41d7be,
    hat: 0x315463,
    tool: "Ratchet",
  },
  "Site inspector": {
    jacket: 0xff7627,
    shirt: 0x2b3850,
    accent: 0xffed79,
    hat: 0xf5f6fc,
    tool: "Clipboard",
  },
  "Field operator": {
    jacket: 0x23705a,
    shirt: 0x163c34,
    accent: 0xa4df65,
    hat: 0x1b6553,
    tool: "Field radio",
  },
  "Other field work": {
    jacket: 0x675297,
    shirt: 0x372955,
    accent: 0xccb6ff,
    hat: 0,
    tool: "Notebook",
  },
};

type Oval = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: number,
  gloss?: number,
) => void;
type Line = (points: number[][], radius: number, color: number) => void;

// Equipment is in the same depth buffer as the body. It turns with the torso,
// while headwear follows the independent gaze and nod transforms.
export function headwear(role: Profession, oval: Oval, line: Line) {
  const { hat, accent } = kits[role];
  if (!hat) return;
  const hard =
    role === "Electrician" ||
    role === "Site inspector" ||
    role === "Maintenance technician";
  oval(0, 52, -2, hard ? 65 : 62, hard ? 47 : 44, 64, hat, hard ? 0.24 : 0.06);
  oval(0, 58, hard ? 5 : 36, hard ? 69 : 56, 5, hard ? 70 : 48, hat);
  if (hard) {
    for (const x of [-21, 0, 21])
      oval(x, 41, -2, 5, x ? 32 : 38, x ? 61 : 67, hat, 0.3);
    oval(0, 51, 60, 35, 3, 6, accent);
  } else {
    oval(0, 58, 48, 48, 2, 37, accent);
    oval(0, 9, -2, 6, 4, 6, hat);
  }
  oval(0, 37, 61, 11, 11, 3, 0x20222c);
  line(
    [
      [-4, 32, 65],
      [-4, 42, 65],
    ],
    1.4,
    accent,
  );
  line(
    [
      [4, 32, 65],
      [-3, 37, 65],
      [4, 42, 65],
    ],
    1.5,
    accent,
  );
}

export function uniform(
  role: Profession,
  oval: Oval,
  line: Line,
  skin: number,
  side: number,
) {
  const { accent, shirt, jacket } = kits[role],
    metal = 0xc7d5de,
    dark = 0x202837;
  const vest = role === "Site inspector" || role === "Electrician";
  for (const s of [-1, 1]) {
    oval(s * 51, 216, 16, 29, 42, 22, jacket);
    line(
      [
        [s * 24, 175, 24],
        [s * 31, 188, 39],
        [s * 12, 206, 47],
      ],
      6,
      jacket,
    );
    line(
      [
        [s * 43, 181, 29],
        [s * 49, 205, 43],
        [s * 51, 239, 39],
      ],
      vest ? 8 : 5,
      accent,
    );
    if (vest)
      line(
        [
          [s * 43, 182, 33],
          [s * 49, 205, 49],
          [s * 51, 239, 46],
        ],
        3,
        metal,
      );
    if (role === "Plumber") {
      oval(s * 46, 207, 51, 6, 7, 2, dark);
      oval(s * 46, 207, 53, 3, 3, 2, metal);
    }
  }
  line(
    [
      [0, 205, 45],
      [0, 241, 47],
    ],
    1.4,
    metal,
  );
  oval(0, 212, 49, 2, 5, 2, metal);
  line(
    [
      [-side * 13, 220, 48],
      [-side * 36, 220, 47],
    ],
    2,
    accent,
  );
  // One gloved hand holds the tool. The opposite hand remains free to gesture.
  const x = side * 83;
  const bar = (
    a: number,
    b: number,
    c: number,
    d: number,
    r: number,
    color: number,
    z = 52,
  ) =>
    line(
      [
        [x + a * side, b, z],
        [x + c * side, d, z],
      ],
      r,
      color,
    );
  line(
    [
      [side * 83, 250, 14],
      [side * 88, 223, 30],
      [x, 210, 44],
    ],
    13,
    jacket,
  );
  if (role === "Plumber") {
    bar(0, 222, 0, 165, 5, metal);
    bar(0, 197, 0, 171, 2, 0x71869a, 57);
    line(
      [
        [x - 10, 148, 52],
        [x - 10, 159, 52],
        [x, 167, 52],
        [x + 10, 159, 52],
        [x + 10, 148, 52],
      ],
      4,
      metal,
    );
  } else if (role === "Electrician") {
    bar(0, 212, 0, 173, 7, 0xda3930);
    bar(0, 195, 0, 179, 4, 0xffca21, 58);
    bar(0, 168, 0, 141, 2, metal);
    bar(0, 168, 0, 151, 3, 0xde3826);
    bar(-2, 141, 2, 141, 1.5, metal);
  } else if (role === "Maintenance technician") {
    bar(0, 216, 0, 153, 4, metal);
    bar(0, 212, 0, 181, 6, dark);
    oval(x, 153, 52, 12, 13, 6, metal);
    oval(x, 153, 58, 8, 8, 3, dark);
    oval(x, 153, 62, 4, 4, 3, accent);
  } else if (role === "Field operator") {
    bar(8, 169, 8, 136, 2, dark);
    for (let i = -9; i <= 9; i += 6) bar(i, 210, i, 167, 5, dark);
    bar(-7, 173, 7, 173, 4, accent, 58);
    for (let y = 183; y < 199; y += 5) bar(-7, y, 7, y, 1, 0x8896a4, 58);
  } else {
    const clip = role === "Site inspector";
    for (let i = -17; i <= 17; i++) {
      bar(i, 212, i, 160, 3, clip ? 0x855236 : shirt);
      bar(i, 207, i, 164, 1.6, 0xfff9eb, 56);
    }
    if (clip) bar(-8, 161, 8, 161, 4, metal, 59);
    else bar(12, 161, 12, 210, 2, accent, 59);
    for (let y = 174; y <= 195; y += 7) bar(-10, y, 7, y, 1, 0x778899, 59);
  }
  const glove = role === "Other field work" ? skin : dark;
  oval(x, 211, 50, 14, 14, 10, glove);
  for (let i = 0; i < 3; i++)
    bar(9, 204 + i * 5, -2, 205 + i * 5, 3.4, glove, 63);
  bar(-10, 213, -8, 201, 4, glove, 62);
  bar(-10, 226, 10, 226, 3, accent, 49);
}
