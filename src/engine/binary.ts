import { BINARY_DARK_THRESHOLD, BINARY_HIGHLIGHT } from "./ramps";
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
  if (lum <= 0.028) return 0;
  const lifted = Math.pow(lum, 0.62);
  const contrasted = (lifted - 0.38) * 1.22 + 0.44;
  return Math.max(0, Math.min(1, contrasted));
}

export function chooseBinaryMark(
  sample: SampleCell,
  lum: number,
  col: number,
  row: number,
): BinaryMark {
  if (sample.maxLum < 0.045 && lum < BINARY_DARK_THRESHOLD) {
    return { char: " ", weight: 0 };
  }
  if (lum < BINARY_DARK_THRESHOLD) {
    return { char: " ", weight: 0 };
  }

  if (lum < 0.16) {
    return { char: lum < 0.1 ? "." : "1", weight: 0.3 + lum * 1.8 };
  }

  if (lum >= BINARY_HIGHLIGHT || sample.maxLum > 0.8) {
    return { char: "0", weight: 1 };
  }

  const texture = sample.maxLum - sample.minLum;
  const organic = hash01(col, row, Math.round(lum * 18) + Math.round(texture * 10));
  const zeroBias = 0.38 + lum * 0.46 + texture * 0.12;
  const char = organic < zeroBias ? "0" : "1";
  const weight = char === "0" ? 0.7 + lum * 0.3 : 0.55 + lum * 0.38;
  return { char, weight };
}
