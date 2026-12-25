import type { AsciiRampId } from "./types";

export const ASCII_RAMPS: Record<AsciiRampId, string> = {
  standard: " .:-=+*#%@",
  detailed: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  minimal: " .:-=+*#",
};

export const ANSI_SHADES = [" ", "░", "▒", "▓", "█"] as const;

export const BINARY_DARK_THRESHOLD = 0.048;
export const BINARY_HIGHLIGHT = 0.74;

export function rampChar(ramp: string, luminance: number): string {
  if (!ramp.length) return " ";
  const index = Math.min(ramp.length - 1, Math.max(0, Math.round(luminance * (ramp.length - 1))));
  return ramp[index] ?? " ";
}

export function shadeChar(luminance: number): string {
  return rampChar(ANSI_SHADES.join(""), luminance);
}
