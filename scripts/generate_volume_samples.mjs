import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public/samples");
mkdirSync(outDir, { recursive: true });

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([length, typeBuf, data, crcBuf]);
}

function writePng(file, width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  writeFileSync(file, png);
}

function setPixel(rgba, width, x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= width) return;
  const i = (y * width + x) * 4;
  rgba[i] = r;
  rgba[i + 1] = g;
  rgba[i + 2] = b;
  rgba[i + 3] = a;
}

function mix(a, b, t) {
  return Math.round(a + (b - a) * Math.max(0, Math.min(1, t)));
}

function circleSample() {
  const size = 900;
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.38;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const edge = Math.max(0, Math.min(1, radius + 0.8 - d));
      const v = Math.round(255 * edge);
      setPixel(rgba, size, x, y, v, v, v);
    }
  }
  writePng(path.join(outDir, "circulo.png"), size, size, rgba);
}

function strawberrySample() {
  const size = 900;
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size * 0.5;
  const cy = size * 0.56;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const nx = (x + 0.5 - cx) / (size * 0.28);
      const ny = (y + 0.5 - cy) / (size * 0.34);
      const taper = 1.18 - ny * 0.46;
      const body = (nx * nx) / (Math.max(0.42, taper) * Math.max(0.42, taper)) + ny * ny * 0.92;
      let r = 0;
      let g = 0;
      let b = 0;

      if (body < 1 && ny > -0.92) {
        const light = Math.max(0, 1 - Math.hypot(nx + 0.28, ny + 0.22) * 0.95);
        const shade = 0.28 + 0.72 * light;
        r = mix(92, 232, shade);
        g = mix(8, 42, shade * 0.55);
        b = mix(12, 48, shade * 0.4);
        const seed = Math.sin(x * 0.37) * Math.cos(y * 0.41) + Math.sin((x + y) * 0.19);
        if (seed > 0.72 && body < 0.86) {
          r = mix(r, 255, 0.35);
          g = mix(g, 196, 0.28);
          b = mix(b, 72, 0.2);
        }
      }

      const leaf = (lx, ly, rx, ry, rot) => {
        const dx = x + 0.5 - lx;
        const dy = y + 0.5 - ly;
        const c = Math.cos(rot);
        const s = Math.sin(rot);
        const px = (dx * c + dy * s) / rx;
        const py = (-dx * s + dy * c) / ry;
        const taper = Math.max(0.4, 1.15 + py * 0.28);
        return px * px + py * py * taper;
      };

      const leaves = [
        leaf(cx, cy - size * 0.30, size * 0.055, size * 0.13, -0.08),
        leaf(cx - size * 0.09, cy - size * 0.275, size * 0.05, size * 0.125, 0.62),
        leaf(cx + size * 0.09, cy - size * 0.275, size * 0.05, size * 0.125, -0.62),
        leaf(cx - size * 0.145, cy - size * 0.235, size * 0.048, size * 0.11, 1.05),
        leaf(cx + size * 0.145, cy - size * 0.235, size * 0.048, size * 0.11, -1.05),
        leaf(cx, cy - size * 0.335, size * 0.038, size * 0.10, 0.02),
      ];
      const leafValue = Math.min(...leaves);
      if (leafValue < 1) {
        const light = Math.max(0.25, 1 - leafValue);
        r = mix(18, 92, light);
        g = mix(70, 196, light);
        b = mix(16, 48, light);
      }

      setPixel(rgba, size, x, y, r, g, b);
    }
  }
  writePng(path.join(outDir, "morango.png"), size, size, rgba);
}

circleSample();
strawberrySample();
console.log("wrote", outDir);
