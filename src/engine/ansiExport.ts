import { nearestAnsi16, rgbToAnsi256 } from "./color";
import type { AnsiColorMode, GlyphGrid, Rgb } from "./types";

const ESC = "\u001b";

function sgr16(color: Rgb, background: boolean): string {
  const { index } = nearestAnsi16(color);
  if (index < 8) {
    return `${ESC}[${(background ? 40 : 30) + index}m`;
  }
  return `${ESC}[${(background ? 100 : 90) + (index - 8)}m`;
}

function sgr256(color: Rgb, background: boolean): string {
  const { index } = rgbToAnsi256(color);
  return `${ESC}[${background ? 48 : 38};5;${index}m`;
}

function sgrTrue(color: Rgb, background: boolean): string {
  return `${ESC}[${background ? 48 : 38};2;${color.r};${color.g};${color.b}m`;
}

export function colorSequence(color: Rgb, mode: AnsiColorMode, background: boolean): string {
  if (mode === "16") return sgr16(color, background);
  if (mode === "256") return sgr256(color, background);
  return sgrTrue(color, background);
}

function sameRgb(a: Rgb | null, b: Rgb | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.r === b.r && a.g === b.g && a.b === b.b;
}

export function gridToPlainText(grid: GlyphGrid): string {
  const lines: string[] = [];
  for (let row = 0; row < grid.rows; row += 1) {
    let line = "";
    for (let col = 0; col < grid.columns; col += 1) {
      line += grid.cells[row * grid.columns + col]?.char ?? " ";
    }
    lines.push(line.replace(/\s+$/u, ""));
  }
  return `${lines.join("\n")}\n`;
}

export function gridToAnsi(grid: GlyphGrid, mode: AnsiColorMode = grid.options.ansiColorMode): string {
  const lines: string[] = [];
  for (let row = 0; row < grid.rows; row += 1) {
    let line = "";
    let lastFg: Rgb | null = null;
    let lastBg: Rgb | null = null;
    for (let col = 0; col < grid.columns; col += 1) {
      const cell = grid.cells[row * grid.columns + col];
      if (!cell) continue;
      if (!sameRgb(cell.fg, lastFg)) {
        line += colorSequence(cell.fg, mode, false);
        lastFg = cell.fg;
      }
      const bg = cell.bg;
      if (!sameRgb(bg, lastBg)) {
        if (bg) {
          line += colorSequence(bg, mode, true);
        } else if (lastBg) {
          line += `${ESC}[49m`;
        }
        lastBg = bg;
      }
      line += cell.char;
    }
    line += `${ESC}[0m`;
    lines.push(line);
  }
  return `${lines.join("\n")}\n`;
}

export function isValidAnsiExport(text: string): boolean {
  if (!text.includes(`${ESC}[`)) return false;
  const stripped = text.replace(/\u001b\[[0-9;]*m/g, "");
  return stripped.length > 0 && !stripped.includes("\u001b");
}
