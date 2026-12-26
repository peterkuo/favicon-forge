// Bespoke geometric Favicon Forge icon: layered paper icon mark inside deep forest square.
// Pure Node.js PNG encoder with 4x4 supersampling, zero external dependencies.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32be(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32be(data.length), input, u32be(crc32(input))]);
}

function inRoundedRect(x, y, cx, cy, hw, hh, r) {
  const dx = Math.abs(x - cx) - (hw - r);
  const dy = Math.abs(y - cy) - (hh - r);
  const ox = Math.max(dx, 0);
  const oy = Math.max(dy, 0);
  return (ox * ox + oy * oy) <= r * r && Math.max(dx, dy) <= r;
}

function blend(dst, src, a) {
  return [
    dst[0] * (1 - a) + src[0] * a,
    dst[1] * (1 - a) + src[1] * a,
    dst[2] * (1 - a) + src[2] * a
  ];
}

const BG = [0x2e, 0x52, 0x44];       // deep botanical forest
const BACK = [0x4c, 0x73, 0x62];     // layered back sheet
const PAPER = [0xf5, 0xf3, 0xec];    // warm cream foreground sheet
const ACCENT = [0xa8, 0x4a, 0x32];   // muted terracotta corner seal

function sample(u, v) {
  let c = BG;
  // Back card shifted upper-right symbolizing multi-size pack
  if (inRoundedRect(u, v, 0.56, 0.44, 0.24, 0.24, 0.06)) {
    c = BACK;
  }
  // Front card shifted lower-left
  if (inRoundedRect(u, v, 0.44, 0.55, 0.25, 0.25, 0.065)) {
    c = PAPER;
    // Crisp geometric "F" / icon-frame lines
    const stem = u >= 0.345 && u <= 0.415 && v >= 0.415 && v <= 0.685;
    const topBar = u >= 0.345 && u <= 0.545 && v >= 0.415 && v <= 0.482;
    const midBar = u >= 0.345 && u <= 0.505 && v >= 0.525 && v <= 0.585;
    if (stem || topBar || midBar) c = BG;
  }
  // Subtle terracotta dot indicating generated output seal
  const ddx = u - 0.575;
  const ddy = v - 0.635;
  if (ddx * ddx + ddy * ddy <= 0.045 * 0.045) {
    c = ACCENT;
  }
  return c;
}

mkdirSync('icons', { recursive: true });
const SS = 4;
for (const n of [180, 192, 512]) {
  const raw = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    raw[y * (n * 3 + 1)] = 0;
    for (let x = 0; x < n; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS) / n;
          const v = (y + (sy + 0.5) / SS) / n;
          const px = sample(u, v);
          r += px[0];
          g += px[1];
          b += px[2];
        }
      }
      const div = SS * SS;
      const off = y * (n * 3 + 1) + 1 + x * 3;
      raw[off] = Math.round(r / div);
      raw[off + 1] = Math.round(g / div);
      raw[off + 2] = Math.round(b / div);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32be(n), u32be(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync(`icons/app-${n}.png`, png);
}
console.log('Generated icons/app-180.png, app-192.png, app-512.png');
