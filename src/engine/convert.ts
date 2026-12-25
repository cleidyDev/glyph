import { applyTone, mixRgb, parseHex, quantizeAnsi, scaleRgb } from "./color";
import { gridToAnsi, gridToPlainText } from "./ansiExport";
import { chooseBinaryMark, sculptBinaryTone, sculptTone } from "./binary";
import { ASCII_RAMPS, rampChar, shadeChar } from "./ramps";
import { gridSize, sampleGrid, type SampleCell } from "./sample";
import type { ConvertOptions, GlyphCell, GlyphGrid, RasterImage, Rgb } from "./types";

function toneSample(sample: SampleCell, options: ConvertOptions) {
  return {
    lum: sculptTone(applyTone(sample.luminance, options.brightness, options.contrast, options.invert)),
    topLum: sculptTone(applyTone(sample.topLum, options.brightness, options.contrast, options.invert)),
    bottomLum: sculptTone(applyTone(sample.bottomLum, options.brightness, options.contrast, options.invert)),
  };
}

function resolveSolid(options: ConvertOptions): { fg: Rgb; bg: Rgb } {
  return {
    fg: parseHex(options.foreground),
    bg: parseHex(options.background),
  };
}

function mapBinaryCell(
  sample: SampleCell,
  col: number,
  row: number,
  options: ConvertOptions,
  solid: { fg: Rgb; bg: Rgb },
): GlyphCell {
  const toned = applyTone(sample.luminance, options.brightness, options.contrast, options.invert);
  const lum = sculptBinaryTone(toned);
  const mark = chooseBinaryMark(sample, lum, col, row);
  const source = sample.color;
  let fg: Rgb;
  if (mark.char === " ") {
    fg = solid.bg;
  } else if (options.originalColors) {
    fg = mixRgb(solid.bg, source, Math.max(0.35, mark.weight));
  } else {
    fg = mixRgb(solid.bg, solid.fg, mark.weight);
  }
  return { char: mark.char, fg, bg: null, luminance: lum, source };
}

function mapAsciiCell(
  sample: SampleCell,
  options: ConvertOptions,
  solid: { fg: Rgb; bg: Rgb },
): GlyphCell {
  const { lum } = toneSample(sample, options);
  const ramp = ASCII_RAMPS[options.asciiRamp];
  const char = rampChar(ramp, lum);
  const source = sample.color;
  let fg: Rgb;
  if (char === " ") {
    fg = solid.bg;
  } else if (options.originalColors) {
    fg = source;
  } else {
    fg = mixRgb(solid.bg, solid.fg, 0.28 + 0.72 * lum);
  }
  return { char, fg, bg: null, luminance: lum, source };
}

function tintToward(color: Rgb, lum: number, invert: boolean): Rgb {
  if (!invert) return color;
  return scaleRgb(color, 0.12 + 0.88 * lum);
}

function mapAnsiCell(
  sample: SampleCell,
  options: ConvertOptions,
  solid: { fg: Rgb; bg: Rgb },
): GlyphCell {
  const tones = toneSample(sample, options);
  const source = sample.color;

  if (options.ansiCharset === "shade") {
    const char = shadeChar(tones.lum);
    let fg: Rgb;
    if (char === " ") {
      fg = solid.bg;
    } else if (options.originalColors) {
      fg = quantizeAnsi(tintToward(source, tones.lum, options.invert), options.ansiColorMode);
    } else {
      fg = mixRgb(solid.bg, solid.fg, Math.max(0.2, tones.lum));
    }
    return { char, fg, bg: null, luminance: tones.lum, source };
  }

  const delta = tones.topLum - tones.bottomLum;
  if (Math.abs(delta) >= 0.12) {
    const top = options.originalColors
      ? quantizeAnsi(tintToward(sample.top, tones.topLum, options.invert), options.ansiColorMode)
      : mixRgb(solid.bg, solid.fg, tones.topLum);
    const bottom = options.originalColors
      ? quantizeAnsi(tintToward(sample.bottom, tones.bottomLum, options.invert), options.ansiColorMode)
      : mixRgb(solid.bg, solid.fg, tones.bottomLum);
    if (delta >= 0) {
      return { char: "▀", fg: top, bg: bottom, luminance: tones.lum, source };
    }
    return { char: "▄", fg: bottom, bg: top, luminance: tones.lum, source };
  }

  const char = shadeChar(tones.lum);
  let fg: Rgb;
  if (char === " ") {
    fg = solid.bg;
  } else if (options.originalColors) {
    fg = quantizeAnsi(tintToward(source, tones.lum, options.invert), options.ansiColorMode);
  } else {
    fg = mixRgb(solid.bg, solid.fg, Math.max(0.18, tones.lum));
  }
  const bg = options.originalColors
    ? quantizeAnsi(solid.bg, options.ansiColorMode)
    : solid.bg;
  return { char, fg, bg: char === " " ? null : bg, luminance: tones.lum, source };
}

export function convertImage(image: RasterImage, options: ConvertOptions): GlyphGrid {
  const { columns, rows } = gridSize(image.width, image.height, options.columns);
  const samples = sampleGrid(image, columns, rows);
  const solid = resolveSolid(options);
  const cells: GlyphCell[] = samples.map((sample, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    if (options.style === "binary") return mapBinaryCell(sample, col, row, options, solid);
    if (options.style === "ascii") return mapAsciiCell(sample, options, solid);
    return mapAnsiCell(sample, options, solid);
  });

  if (options.style === "binary") {
    carveBinaryPits(cells, columns, rows, resolveSolid(options).bg);
  }

  return { columns, rows, cells, options };
}

function carveBinaryPits(cells: GlyphCell[], columns: number, rows: number, background: Rgb) {
  const snapshot = cells.map((cell) => cell.luminance);
  for (let row = 1; row < rows - 1; row += 1) {
    for (let col = 1; col < columns - 1; col += 1) {
      const index = row * columns + col;
      const lum = snapshot[index] ?? 0;
      if (lum < 0.08 || lum > 0.62) continue;
      let neighbor = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          neighbor += snapshot[(row + dy) * columns + (col + dx)] ?? 0;
          count += 1;
        }
      }
      const avg = neighbor / count;
      if (avg - lum > 0.17) {
        cells[index] = {
          ...cells[index]!,
          char: " ",
          fg: background,
          luminance: lum,
        };
      }
    }
  }
}

export function exportText(grid: GlyphGrid): string {
  if (grid.options.style === "ansi") {
    return gridToAnsi(grid, grid.options.ansiColorMode);
  }
  return gridToPlainText(grid);
}
