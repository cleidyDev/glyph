import { describe, expect, it } from "vitest";
import {
  applyTone,
  convertImage,
  DEFAULT_OPTIONS,
  exportText,
  gridToAnsi,
  isValidAnsiExport,
  luminance,
  nearestAnsi16,
  parseHex,
  rampChar,
  rgbToAnsi256,
  sampleGrid,
  createRaster,
  ASCII_RAMPS,
} from "./index";

const gradient = createRaster(64, 64, (x, y) => {
  const v = Math.round(((x + y) / 126) * 255);
  return { r: v, g: Math.round(v * 0.6), b: 255 - v };
});

const portraitLike = createRaster(48, 64, (x, y) => {
  const cx = 24;
  const cy = 28;
  const inside = (x - cx) ** 2 / 180 + (y - cy) ** 2 / 260 < 1;
  if (!inside) return { r: 0, g: 0, b: 0 };
  const light = 80 + Math.round((1 - y / 64) * 140);
  return { r: light, g: light - 20, b: light - 40 };
});

describe("color mapping", () => {
  it("parses hex colors and measures luminance", () => {
    expect(parseHex("#FFFFFF")).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHex("#000")).toEqual({ r: 0, g: 0, b: 0 });
    expect(luminance({ r: 255, g: 255, b: 255 })).toBeCloseTo(1, 5);
    expect(luminance({ r: 0, g: 0, b: 0 })).toBeCloseTo(0, 5);
    expect(luminance({ r: 0, g: 255, b: 0 })).toBeGreaterThan(luminance({ r: 255, g: 0, b: 0 }));
  });

  it("applies brightness, contrast and invert", () => {
    expect(applyTone(0.5, 0, 0, false)).toBeCloseTo(0.5, 5);
    expect(applyTone(0.2, 0, 0, true)).toBeCloseTo(0.8, 5);
    expect(applyTone(0.4, 20, 0, false)).toBeGreaterThan(0.4);
    expect(applyTone(0.2, 0, 40, false)).toBeLessThan(0.2);
  });

  it("quantizes colors to ANSI palettes", () => {
    expect(nearestAnsi16({ r: 250, g: 250, b: 250 }).index).toBe(15);
    expect(nearestAnsi16({ r: 0, g: 0, b: 0 }).index).toBe(0);
    const cube = rgbToAnsi256({ r: 255, g: 0, b: 0 });
    expect(cube.index).toBeGreaterThanOrEqual(16);
    expect(cube.color.r).toBeGreaterThan(cube.color.g);
  });
});

describe("sampling", () => {
  it("builds a denser grid when columns increase", () => {
    const sparse = sampleGrid(gradient, 16, 12);
    const dense = sampleGrid(gradient, 32, 24);
    expect(sparse).toHaveLength(16 * 12);
    expect(dense.length).toBeGreaterThan(sparse.length);
    expect(dense[0]?.color.b).toBeGreaterThan(dense[dense.length - 1]?.color.b ?? 0);
  });
});

describe("binary conversion", () => {
  it("maps luminance to 0, 1 and empty cells on dark regions", () => {
    const grid = convertImage(portraitLike, { ...DEFAULT_OPTIONS, style: "binary", columns: 32 });
    const chars = new Set(grid.cells.map((cell) => cell.char));
    expect(chars.has("0") || chars.has("1")).toBe(true);
    expect([...chars].every((char) => char === "0" || char === "1" || char === " ")).toBe(true);
    const dark = grid.cells.filter((cell) => cell.luminance < 0.04);
    expect(dark.every((cell) => cell.char === " ")).toBe(true);
    const text = exportText(grid);
    expect(text).toMatch(/[01]/);
    expect(text.includes("\u001b")).toBe(false);
  });

  it("uses the chosen foreground on bright binary glyphs", () => {
    const grid = convertImage(portraitLike, {
      ...DEFAULT_OPTIONS,
      style: "binary",
      columns: 24,
      foreground: "#39FF14",
      originalColors: false,
    });
    const lit = grid.cells.find((cell) => cell.char !== " " && cell.luminance > 0.6);
    expect(lit).toBeTruthy();
    expect(lit!.fg.g).toBeGreaterThan(lit!.fg.r);
  });
});

describe("ascii conversion", () => {
  it("maps luminance onto the selected ramp", () => {
    expect(rampChar(ASCII_RAMPS.minimal, 0)).toBe(" ");
    expect(rampChar(ASCII_RAMPS.standard, 1)).toBe("@");
    const grid = convertImage(gradient, {
      ...DEFAULT_OPTIONS,
      style: "ascii",
      asciiRamp: "standard",
      columns: 28,
    });
    const text = exportText(grid);
    expect(text.length).toBeGreaterThan(20);
    expect(/[.:\-=+*#%@]/.test(text)).toBe(true);
  });

  it("inverts the ASCII ramp mapping", () => {
    const normal = convertImage(gradient, { ...DEFAULT_OPTIONS, style: "ascii", columns: 20, invert: false });
    const inverted = convertImage(gradient, { ...DEFAULT_OPTIONS, style: "ascii", columns: 20, invert: true });
    expect(normal.cells[0]?.char).not.toBe(inverted.cells[0]?.char);
  });
});

describe("ansi conversion and export", () => {
  it("emits block and shade characters", () => {
    const shade = convertImage(gradient, {
      ...DEFAULT_OPTIONS,
      style: "ansi",
      ansiCharset: "shade",
      originalColors: true,
      columns: 24,
    });
    const shadeChars = new Set(shade.cells.map((cell) => cell.char));
    expect([...shadeChars].some((char) => " ░▒▓█".includes(char))).toBe(true);

    const blocks = convertImage(portraitLike, {
      ...DEFAULT_OPTIONS,
      style: "ansi",
      ansiCharset: "halfblock",
      originalColors: true,
      columns: 24,
    });
    const blockChars = new Set(blocks.cells.map((cell) => cell.char));
    expect([...blockChars].some((char) => "█▓▒░▀▄ ".includes(char))).toBe(true);
  });

  it("exports valid ANSI sequences for 16, 256 and truecolor", () => {
    for (const mode of ["16", "256", "truecolor"] as const) {
      const grid = convertImage(gradient, {
        ...DEFAULT_OPTIONS,
        style: "ansi",
        originalColors: true,
        ansiColorMode: mode,
        columns: 18,
      });
      const exported = gridToAnsi(grid, mode);
      expect(isValidAnsiExport(exported)).toBe(true);
      if (mode === "truecolor") expect(exported).toContain("\u001b[38;2;");
      if (mode === "256") expect(exported).toContain("\u001b[38;5;");
      if (mode === "16") expect(exported).toMatch(/\u001b\[(?:3|9)[0-7]m/);
    }
  });
});

describe("original image colors", () => {
  it("paints ASCII glyphs with sampled source colors", () => {
    const grid = convertImage(gradient, {
      ...DEFAULT_OPTIONS,
      style: "ascii",
      originalColors: true,
      columns: 16,
    });
    const colored = grid.cells.find((cell) => cell.char !== " ");
    expect(colored).toBeTruthy();
    expect(colored!.fg).toEqual(colored!.source);
  });
});
