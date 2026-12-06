// Draw the Cutest Puppy — a program that draws ONE cute puppy image with code.
// No network, no clock, no randomness: the same input always produces the
// same bytes. The program paints a golden cartoon puppy ("Milo") sitting on
// green grass under a soft peach sky, then writes /output/entry.png.
//
// How it works: a tiny software rasterizer fills a 1024x1024 RGB canvas with
// distance-based anti-aliased shapes (ellipses, polygons, capsules and
// quadratic-bezier strokes), and a hand-written PNG encoder (zlib deflate +
// CRC32, colour type 2) turns the canvas into a PNG file.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { createHash } from "node:crypto";

const WIDTH = 1024;
const HEIGHT = 1024;
const MAX_BYTES = 1048576;

// ---------------------------------------------------------------- palette
type RGB = [number, number, number];

const SKY_TOP: RGB = [255, 233, 214];
const SKY_BOTTOM: RGB = [255, 249, 239];
const SUN: RGB = [255, 217, 138];
const CLOUD: RGB = [255, 255, 255];
const GRASS_TOP: RGB = [155, 212, 127];
const GRASS_BOTTOM: RGB = [127, 191, 99];
const FUR: RGB = [233, 184, 114];
const FUR_DARK: RGB = [217, 159, 85];
const CREAM: RGB = [253, 240, 208];
const EAR: RGB = [176, 122, 69];
const EAR_INNER: RGB = [138, 90, 46];
const NOSE: RGB = [91, 58, 41];
const MOUTH: RGB = [122, 74, 43];
const TONGUE: RGB = [242, 140, 160];
const TONGUE_LINE: RGB = [214, 102, 124];
const EYE: RGB = [58, 35, 23];
const HIGHLIGHT: RGB = [255, 255, 255];
const BLUSH: RGB = [242, 160, 160];
const COLLAR: RGB = [217, 79, 61];
const BELL: RGB = [242, 193, 78];
const BELL_DARK: RGB = [190, 140, 40];
const TOE: RGB = [201, 143, 78];
const BALL: RGB = [224, 92, 92];
const FLOWER_WHITE: RGB = [255, 255, 255];
const FLOWER_PINK: RGB = [248, 170, 200];
const FLOWER_CENTER: RGB = [250, 204, 80];

// ---------------------------------------------------------------- canvas
class Canvas {
  data = new Uint8Array(WIDTH * HEIGHT * 3);

  set(x: number, y: number, c: RGB, a: number): void {
    if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT || a <= 0) return;
    const i = (y * WIDTH + x) * 3;
    const inv = 1 - a;
    this.data[i] = Math.round(c[0] * a + this.data[i] * inv);
    this.data[i + 1] = Math.round(c[1] * a + this.data[i + 1] * inv);
    this.data[i + 2] = Math.round(c[2] * a + this.data[i + 2] * inv);
  }

  // Smooth edge: alpha falls from 1 to 0 over ~1px around the shape boundary.
  // d is the normalised distance (1 = boundary); grad is |grad d| in
  // per-pixel units, so (d - 1) / grad is the distance in pixels.
  edge(d: number, grad: number): number {
    if (d < 1e-6) return 1;
    return Math.max(0, Math.min(1, 0.5 - (d - 1) / grad));
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, rot: number, c: RGB, a = 1): void {
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const r = Math.max(rx, ry) + 2;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(WIDTH - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(HEIGHT - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const px = dx * cos + dy * sin;
        const py = -dx * sin + dy * cos;
        const d = Math.sqrt((px / rx) ** 2 + (py / ry) ** 2);
        const grad = Math.sqrt((px / (rx * rx * d || 1)) ** 2 + (py / (ry * ry * d || 1)) ** 2) || 1;
        const alpha = this.edge(d, grad) * a;
        if (alpha > 0) this.set(x, y, c, alpha);
      }
    }
  }

  circle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
    this.ellipse(cx, cy, r, r, 0, c, a);
  }

  // Capsule: all points within radius r of segment (x1,y1)-(x2,y2).
  capsule(x1: number, y1: number, x2: number, y2: number, r: number, c: RGB, a = 1): void {
    const minX = Math.floor(Math.min(x1, x2) - r - 2);
    const maxX = Math.ceil(Math.max(x1, x2) + r + 2);
    const minY = Math.floor(Math.min(y1, y2) - r - 2);
    const maxY = Math.ceil(Math.max(y1, y2) + r + 2);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    for (let y = Math.max(0, minY); y <= Math.min(HEIGHT - 1, maxY); y++) {
      for (let x = Math.max(0, minX); x <= Math.min(WIDTH - 1, maxX); x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const qx = x1 + t * dx - px;
        const qy = y1 + t * dy - py;
        const dist = Math.sqrt(qx * qx + qy * qy);
        const alpha = Math.max(0, Math.min(1, r + 0.5 - dist)) * a;
        if (alpha > 0) this.set(x, y, c, alpha);
      }
    }
  }

  // Quadratic bezier stroke, sampled into short capsules.
  bezier(x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, r: number, c: RGB, a = 1): void {
    const steps = 28;
    let px = x1;
    let py = y1;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const u = 1 - t;
      const qx = u * u * x1 + 2 * u * t * cx + t * t * x2;
      const qy = u * u * y1 + 2 * u * t * cy + t * t * y2;
      this.capsule(px, py, qx, qy, r, c, a);
      px = qx;
      py = qy;
    }
  }

  // Filled polygon with distance-based anti-aliasing.
  polygon(pts: Array<[number, number]>, c: RGB, a = 1): void {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of pts) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    for (let y = Math.max(0, Math.floor(minY - 2)); y <= Math.min(HEIGHT - 1, Math.ceil(maxY + 2)); y++) {
      for (let x = Math.max(0, Math.floor(minX - 2)); x <= Math.min(WIDTH - 1, Math.ceil(maxX + 2)); x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        // Ray-casting inside test.
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i];
          const [xj, yj] = pts[j];
          if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        // Distance to the nearest edge, for a soft 1px rim.
        let minD = Infinity;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [ax, ay] = pts[j];
          const [bx, by] = pts[i];
          const dx = bx - ax;
          const dy = by - ay;
          const len2 = dx * dx + dy * dy;
          let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
          t = Math.max(0, Math.min(1, t));
          const qx = ax + t * dx - px;
          const qy = ay + t * dy - py;
          minD = Math.min(minD, Math.sqrt(qx * qx + qy * qy));
        }
        const alpha = (inside ? Math.min(1, minD + 0.5) : Math.max(0, 0.5 - minD)) * a;
        if (alpha > 0) this.set(x, y, c, alpha);
      }
    }
  }

  // Vertical gradient over the whole canvas.
  vgrad(top: RGB, bottom: RGB): void {
    for (let y = 0; y < HEIGHT; y++) {
      const t = y / (HEIGHT - 1);
      const r = Math.round(top[0] + (bottom[0] - top[0]) * t);
      const g = Math.round(top[1] + (bottom[1] - top[1]) * t);
      const b = Math.round(top[2] + (bottom[2] - top[2]) * t);
      for (let x = 0; x < WIDTH; x++) {
        const i = (y * WIDTH + x) * 3;
        this.data[i] = r;
        this.data[i + 1] = g;
        this.data[i + 2] = b;
      }
    }
  }
}

// ---------------------------------------------------------------- the puppy
function drawPuppy(cv: Canvas): void {
  // Sky.
  cv.vgrad(SKY_TOP, SKY_BOTTOM);

  // Sun with a soft glow, top right.
  cv.circle(852, 138, 130, SUN, 0.22);
  cv.circle(852, 138, 92, SUN, 0.95);
  cv.circle(852, 138, 76, [255, 226, 160], 1);

  // Clouds.
  const cloud = (cx: number, cy: number, s: number) => {
    cv.ellipse(cx, cy, 74 * s, 30 * s, 0, CLOUD, 0.92);
    cv.ellipse(cx - 52 * s, cy + 10 * s, 44 * s, 22 * s, 0, CLOUD, 0.92);
    cv.ellipse(cx + 52 * s, cy + 10 * s, 46 * s, 22 * s, 0, CLOUD, 0.92);
  };
  cloud(196, 168, 1);
  cloud(706, 96, 0.8);
  cloud(420, 252, 0.62);

  // Grass band at the bottom.
  for (let y = 848; y < HEIGHT; y++) {
    const t = (y - 848) / (HEIGHT - 848);
    const r = Math.round(GRASS_TOP[0] + (GRASS_BOTTOM[0] - GRASS_TOP[0]) * t);
    const g = Math.round(GRASS_TOP[1] + (GRASS_BOTTOM[1] - GRASS_TOP[1]) * t);
    const b = Math.round(GRASS_TOP[2] + (GRASS_BOTTOM[2] - GRASS_TOP[2]) * t);
    for (let x = 0; x < WIDTH; x++) {
      const i = (y * WIDTH + x) * 3;
      cv.data[i] = r;
      cv.data[i + 1] = g;
      cv.data[i + 2] = b;
    }
  }
  // Soft shadow under the puppy.
  cv.ellipse(512, 978, 250, 26, 0, [90, 130, 70], 0.35);

  // Little flowers on the grass.
  const flower = (cx: number, cy: number, petal: RGB) => {
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 - Math.PI / 2;
      cv.circle(cx + Math.cos(ang) * 13, cy + Math.sin(ang) * 13, 9, petal, 1);
    }
    cv.circle(cx, cy, 7, FLOWER_CENTER, 1);
  };
  flower(128, 922, FLOWER_WHITE);
  flower(946, 892, FLOWER_PINK);
  flower(758, 956, FLOWER_WHITE);
  flower(196, 962, FLOWER_PINK);

  // A red ball toy, bottom right.
  cv.circle(858, 926, 46, BALL, 1);
  cv.ellipse(842, 910, 16, 10, -0.6, [255, 255, 255], 0.55);
  cv.capsule(814, 926, 902, 926, 5, [255, 255, 255], 0.7);

  // Tail curling up behind the body, right side.
  cv.bezier(676, 836, 748, 812, 756, 736, 26, FUR, 1);
  cv.bezier(756, 736, 758, 690, 726, 668, 26, FUR, 1);
  cv.circle(722, 664, 26, CREAM, 1);

  // Body, sitting.
  cv.ellipse(512, 812, 208, 168, 0, FUR, 1);
  cv.ellipse(512, 846, 132, 112, 0, CREAM, 1);

  // Floppy ears (behind the head so the head overlaps their tops).
  cv.ellipse(322, 486, 62, 132, 0.42, EAR, 1);
  cv.ellipse(322, 500, 38, 96, 0.42, EAR_INNER, 1);
  cv.ellipse(702, 486, 62, 132, -0.42, EAR, 1);
  cv.ellipse(702, 500, 38, 96, -0.42, EAR_INNER, 1);

  // Head.
  cv.circle(512, 470, 216, FUR, 1);
  // Fluffy cheeks.
  cv.ellipse(362, 584, 72, 56, 0.35, CREAM, 1);
  cv.ellipse(662, 584, 72, 56, -0.35, CREAM, 1);
  // Forehead tuft.
  cv.ellipse(472, 262, 17, 36, -0.3, FUR_DARK, 1);
  cv.ellipse(512, 248, 18, 40, 0, FUR_DARK, 1);
  cv.ellipse(552, 262, 17, 36, 0.3, FUR_DARK, 1);

  // Muzzle.
  cv.ellipse(468, 572, 76, 56, 0, CREAM, 1);
  cv.ellipse(556, 572, 76, 56, 0, CREAM, 1);

  // Nose with a shine.
  cv.ellipse(512, 546, 44, 30, 0, NOSE, 1);
  cv.ellipse(498, 538, 12, 8, -0.4, HIGHLIGHT, 0.75);
  // Philtrum down to the mouth.
  cv.capsule(512, 574, 512, 602, 5, MOUTH, 1);
  // Mouth: two arcs forming a soft "w".
  cv.bezier(512, 602, 478, 634, 446, 616, 6, MOUTH, 1);
  cv.bezier(512, 602, 546, 634, 578, 616, 6, MOUTH, 1);

  // Tongue peeking out, happy puppy.
  cv.ellipse(512, 656, 40, 46, 0, TONGUE, 1);
  cv.capsule(512, 628, 512, 692, 3, TONGUE_LINE, 1);

  // Big round eyes with highlights.
  cv.circle(430, 470, 35, EYE, 1);
  cv.circle(594, 470, 35, EYE, 1);
  cv.circle(419, 458, 12, HIGHLIGHT, 1);
  cv.circle(583, 458, 12, HIGHLIGHT, 1);
  cv.circle(442, 482, 5, HIGHLIGHT, 0.9);
  cv.circle(606, 482, 5, HIGHLIGHT, 0.9);
  // Raised happy eyebrows.
  cv.bezier(396, 420, 428, 398, 462, 416, 6, FUR_DARK, 1);
  cv.bezier(562, 416, 596, 398, 628, 420, 6, FUR_DARK, 1);

  // Blush.
  cv.ellipse(384, 548, 34, 20, 0, BLUSH, 0.55);
  cv.ellipse(640, 548, 34, 20, 0, BLUSH, 0.55);

  // Red collar with a gold bell.
  cv.bezier(352, 686, 512, 736, 672, 686, 18, COLLAR, 1);
  cv.circle(512, 726, 23, BELL, 1);
  cv.circle(512, 726, 23, BELL_DARK, 0);
  cv.ellipse(504, 718, 7, 5, -0.5, HIGHLIGHT, 0.8);
  cv.circle(512, 734, 4, BELL_DARK, 1);

  // Front paws with toes.
  cv.ellipse(428, 942, 64, 44, 0, CREAM, 1);
  cv.ellipse(596, 942, 64, 44, 0, CREAM, 1);
  cv.capsule(412, 918, 412, 948, 3, TOE, 1);
  cv.capsule(444, 918, 444, 948, 3, TOE, 1);
  cv.capsule(580, 918, 580, 948, 3, TOE, 1);
  cv.capsule(612, 918, 612, 948, 3, TOE, 1);

  // A little red bow on the right ear.
  cv.polygon([[700, 372], [742, 344], [742, 400]], COLLAR, 1);
  cv.polygon([[700, 372], [658, 344], [658, 400]], COLLAR, 1);
  cv.circle(700, 372, 12, [176, 58, 44], 1);
}

// ---------------------------------------------------------------- PNG encoder
const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePNG(cv: Canvas): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(WIDTH, 0);
  ihdr.writeUInt32BE(HEIGHT, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type 2: RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc(HEIGHT * (1 + WIDTH * 3));
  for (let y = 0; y < HEIGHT; y++) {
    raw[y * (1 + WIDTH * 3)] = 0; // filter: none
    raw.set(cv.data.subarray(y * WIDTH * 3, (y + 1) * WIDTH * 3), y * (1 + WIDTH * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- main
function main(): void {
  const outDir = process.env.OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });

  const cv = new Canvas();
  drawPuppy(cv);
  const png = encodePNG(cv);

  // The gate is a hard fail, not a warning: an oversize image would score
  // Valid 0 and take no prize, so refuse to write it at all.
  if (png.length > MAX_BYTES) {
    throw new Error(`gate fail: entry.png is ${png.length} bytes, over the ${MAX_BYTES} byte cap`);
  }
  const outPath = join(outDir, "entry.png");
  writeFileSync(outPath, png);

  // Read-back verification: the file on disk must be a whole PNG of the
  // right size, byte for byte what we just encoded.
  const back = readFileSync(outPath);
  if (!back.equals(png)) throw new Error("read-back mismatch: entry.png differs from the encoded bytes");
  if (back.readUInt32BE(16) !== WIDTH || back.readUInt32BE(20) !== HEIGHT) {
    throw new Error("read-back mismatch: PNG dimensions are not 1024x1024");
  }
  const sha = createHash("sha256").update(back).digest("hex");
  console.log(`wrote ${outPath} (${back.length} bytes, sha256 ${sha})`);
}

main();
