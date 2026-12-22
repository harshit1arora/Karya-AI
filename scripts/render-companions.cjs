const { portrait } = require("../lib/portrait");
const sharp = require("sharp");
const size = 480;
for (const name of ["Mira", "Arin"]) {
  const ctx = {
    createImageData: () => ({ data: new Uint8ClampedArray(size * size * 4) }),
    putImageData: ({ data }) =>
      sharp(Buffer.from(data), {
        raw: { width: size, height: size, channels: 4 },
      })
        .webp({ quality: 95 })
        .toFile("public/studio/" + name + ".webp"),
  };
  portrait(ctx, size)(
    name === "Mira",
    name === "Mira" ? 0.1 : -0.1,
    0,
    { open: 0, round: 0 },
    0,
    true,
  );
}
