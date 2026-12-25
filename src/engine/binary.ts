import type { SampleCell } from "./sample";

export interface BinaryMark {
  char: string;
  weight: number;
}

function hash01(col: number, row: number, salt: number): number {
  const n = Math.sin(col * 127.1 + row * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

export function sculptTone(lum: number): number {
  if (lum <= 0.028) return 0;
  const lifted = Math.pow(lum, 0.7);
  return Math.max(0, Math.min(1, lifted * 1.12));
}

export function sculptBinaryTone(lum: number): number {
  if (lum <= 0.03) return 0;
  const lifted = Math.pow(lum, 0.68);
  const contrasted = (lifted - 0.34) * 1.28 + 0.42;
  return Math.max(0, Math.min(1, contrasted));
}

export function binarySourceLuminance(sample: SampleCell, invert: boolean): number {
  if (invert) return sample.luminance;
  if (sample.maxLum < 0.065) return 0;
  let raw = sample.luminance;
  if (raw < 0.12 && sample.maxLum >= 0.13) {
    raw = Math.max(raw, sample.maxLum * 0.62);
  }
  return raw * 0.82 + sample.maxLum * 0.18;
}

export function chooseBinaryMark(
  sample: SampleCell,
  lum: number,
  col: number,
  row: number,
): BinaryMark {
  if (lum < 0.062) {
    return { char: " ", weight: 0 };
  }

  if (lum < 0.12) {
    return { char: ".", weight: 0.2 + lum * 1.45 };
  }

  if (lum < 0.2) {
    return { char: "1", weight: 0.3 + lum * 1.2 };
  }

  if (lum >= 0.7) {
    return { char: "0", weight: 1 };
  }

  const texture = sample.maxLum - sample.minLum;
  const organic = hash01(col, row, Math.round(lum * 20) + Math.round(texture * 11));
  const zeroBias = 0.32 + lum * 0.48 + texture * 0.08;
  const char = organic < zeroBias ? "0" : "1";
  const weight = char === "0" ? 0.7 + lum * 0.3 : 0.5 + lum * 0.42;
  return { char, weight: Math.min(1, weight) };
}
