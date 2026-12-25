export type ConvertStyle = "binary" | "ansi" | "ascii";

export type AsciiRampId = "standard" | "detailed" | "minimal";

export type AnsiColorMode = "16" | "256" | "truecolor";

export type AnsiCharset = "shade" | "halfblock";

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface RasterImage {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export interface ConvertOptions {
  style: ConvertStyle;
  columns: number;
  contrast: number;
  brightness: number;
  invert: boolean;
  foreground: string;
  background: string;
  originalColors: boolean;
  asciiRamp: AsciiRampId;
  ansiColorMode: AnsiColorMode;
  ansiCharset: AnsiCharset;
}

export interface GlyphCell {
  char: string;
  fg: Rgb;
  bg: Rgb | null;
  luminance: number;
  source: Rgb;
}

export interface GlyphGrid {
  columns: number;
  rows: number;
  cells: GlyphCell[];
  options: ConvertOptions;
}

export const DEFAULT_OPTIONS: ConvertOptions = {
  style: "binary",
  columns: 132,
  contrast: 28,
  brightness: 8,
  invert: false,
  foreground: "#FFFFFF",
  background: "#000000",
  originalColors: false,
  asciiRamp: "standard",
  ansiColorMode: "truecolor",
  ansiCharset: "halfblock",
};

export const CHAR_ASPECT = 0.55;
