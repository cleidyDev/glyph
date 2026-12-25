import type { Rgb } from "./types";

export const ANSI16: Rgb[] = [
  { r: 0, g: 0, b: 0 },
  { r: 170, g: 0, b: 0 },
  { r: 0, g: 170, b: 0 },
  { r: 170, g: 85, b: 0 },
  { r: 0, g: 0, b: 170 },
  { r: 170, g: 0, b: 170 },
  { r: 0, g: 170, b: 170 },
  { r: 170, g: 170, b: 170 },
  { r: 85, g: 85, b: 85 },
  { r: 255, g: 85, b: 85 },
  { r: 85, g: 255, b: 85 },
  { r: 255, g: 255, b: 85 },
  { r: 85, g: 85, b: 255 },
  { r: 255, g: 85, b: 255 },
  { r: 85, g: 255, b: 255 },
  { r: 255, g: 255, b: 255 },
];

const CUBE_LEVELS = [0, 95, 135, 175, 215, 255];

export function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function parseHex(hex: string): Rgb {
  const raw = hex.trim().replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw.padEnd(6, "0").slice(0, 6);
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) {
    return { r: 255, g: 255, b: 255 };
  }
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((v) => clampByte(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

export function rgbCss({ r, g, b }: Rgb, alpha = 1): string {
  if (alpha >= 0.999) {
    return `rgb(${clampByte(r)}, ${clampByte(g)}, ${clampByte(b)})`;
  }
  return `rgba(${clampByte(r)}, ${clampByte(g)}, ${clampByte(b)}, ${clamp01(alpha)})`;
}

export function luminance({ r, g, b }: Rgb): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function glyphBrightness(color: Rgb): number {
  const luma = luminance(color);
  const peak = Math.max(color.r, color.g, color.b) / 255;
  const floor = Math.min(color.r, color.g, color.b) / 255;
  const chroma = peak - floor;
  return clamp01(luma * (1 - 0.38 * chroma) + peak * (0.34 * chroma + 0.08));
}

export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = clamp01(t);
  return {
    r: clampByte(a.r + (b.r - a.r) * k),
    g: clampByte(a.g + (b.g - a.g) * k),
    b: clampByte(a.b + (b.b - a.b) * k),
  };
}

export function scaleRgb(color: Rgb, amount: number): Rgb {
  const k = Math.max(0, amount);
  return {
    r: clampByte(color.r * k),
    g: clampByte(color.g * k),
    b: clampByte(color.b * k),
  };
}

export function applyTone(lum: number, brightness: number, contrast: number, invert: boolean): number {
  let value = lum + brightness / 100;
  const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));
  value = factor * (value - 0.5) + 0.5;
  value = clamp01(value);
  return invert ? 1 - value : value;
}

export function colorDistance(a: Rgb, b: Rgb): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
}

export function nearestAnsi16(color: Rgb): { index: number; color: Rgb } {
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < ANSI16.length; i += 1) {
    const dist = colorDistance(color, ANSI16[i]);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return { index: best, color: ANSI16[best] };
}

function nearestCubeIndex(value: number): number {
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < CUBE_LEVELS.length; i += 1) {
    const dist = Math.abs(value - CUBE_LEVELS[i]);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

export function rgbToAnsi256(color: Rgb): { index: number; color: Rgb } {
  const gray = Math.round((color.r + color.g + color.b) / 3);
  const isGray =
    Math.abs(color.r - color.g) < 8 &&
    Math.abs(color.g - color.b) < 8 &&
    Math.abs(color.r - color.b) < 8;

  if (isGray) {
    if (gray < 8) return { index: 16, color: { r: 0, g: 0, b: 0 } };
    if (gray > 248) return { index: 231, color: { r: 255, g: 255, b: 255 } };
    const grayIndex = Math.round(((gray - 8) / 247) * 23);
    const level = 8 + grayIndex * 10;
    return { index: 232 + grayIndex, color: { r: level, g: level, b: level } };
  }

  const ri = nearestCubeIndex(color.r);
  const gi = nearestCubeIndex(color.g);
  const bi = nearestCubeIndex(color.b);
  const index = 16 + 36 * ri + 6 * gi + bi;
  return {
    index,
    color: { r: CUBE_LEVELS[ri], g: CUBE_LEVELS[gi], b: CUBE_LEVELS[bi] },
  };
}

export function ansi256ToRgb(index: number): Rgb {
  if (index < 16) return ANSI16[index] ?? ANSI16[0];
  if (index >= 232) {
    const level = 8 + (index - 232) * 10;
    return { r: level, g: level, b: level };
  }
  const n = index - 16;
  const r = Math.floor(n / 36);
  const g = Math.floor((n % 36) / 6);
  const b = n % 6;
  return { r: CUBE_LEVELS[r], g: CUBE_LEVELS[g], b: CUBE_LEVELS[b] };
}

export function quantizeAnsi(color: Rgb, mode: "16" | "256" | "truecolor"): Rgb {
  if (mode === "truecolor") {
    return { r: clampByte(color.r), g: clampByte(color.g), b: clampByte(color.b) };
  }
  if (mode === "256") return rgbToAnsi256(color).color;
  return nearestAnsi16(color).color;
}
