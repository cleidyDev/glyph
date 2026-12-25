import { applyTone, luminance, mixRgb, parseHex, quantizeAnsi, scaleRgb } from "./color";
import { gridToAnsi, gridToPlainText } from "./ansiExport";
import { binarySourceLuminance, chooseBinaryMark, sculptBinaryTone, sculptTone } from "./binary";
import { ASCII_RAMPS, rampChar, shadeChar } from "./ramps";
import { gridSize, sampleGrid, type SampleCell } from "./sample";
import type { ConvertOptions, GlyphCell, GlyphGrid, RasterImage, Rgb } from "./types";

function crushBlack(lum: number, maxLum: number, invert: boolean): number {
  if (!invert && (lum < 0.042 || maxLum < 0.07 || (lum < 0.12 && maxLum < 0.13))) return 0;
  return lum;
}

function toneSample(sample: SampleCell, options: ConvertOptions) {
  return {
    lum: sculptTone(
      applyTone(
        crushBlack(sample.luminance, sample.maxLum, options.invert),
        options.brightness,
        options.contrast,
        options.invert,
      ),
    ),
    topLum: sculptTone(
      applyTone(
        crushBlack(sample.topLum, sample.maxLum, options.invert),
        options.brightness,
        options.contrast,
        options.invert,
      ),
    ),
    bottomLum: sculptTone(
      applyTone(
        crushBlack(sample.bottomLum, sample.maxLum, options.invert),
        options.brightness,
        options.contrast,
        options.invert,
      ),
    ),
  };
}

function liftOriginal(color: Rgb, lum: number): Rgb {
  const sourceLum = luminance(color);
  if (sourceLum >= 0.42) return color;
  const gain = 1.12 + (0.42 - sourceLum) * 1.15 + (1 - lum) * 0.1;
  return scaleRgb(color, gain);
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
  const sourceLum = binarySourceLuminance(sample, options.invert);
  const toned = applyTone(sourceLum, options.brightness, options.contrast, options.invert);
  const lum = sculptBinaryTone(toned);
  const mark = chooseBinaryMark(sample, lum, col, row);
  const source = sample.color;
  let fg: Rgb;
  if (mark.char === " ") {
    fg = solid.bg;
  } else if (options.originalColors) {
    fg = mixRgb(solid.bg, liftOriginal(source, lum), Math.max(0.35, mark.weight));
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
    fg = liftOriginal(source, lum);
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
      fg = quantizeAnsi(tintToward(liftOriginal(source, tones.lum), tones.lum, options.invert), options.ansiColorMode);
    } else {
      fg = mixRgb(solid.bg, solid.fg, Math.max(0.2, tones.lum));
    }
    return { char, fg, bg: null, luminance: tones.lum, source };
  }

  const delta = tones.topLum - tones.bottomLum;
  if (Math.abs(delta) >= 0.12) {
    const top = options.originalColors
      ? quantizeAnsi(tintToward(liftOriginal(sample.top, tones.topLum), tones.topLum, options.invert), options.ansiColorMode)
      : mixRgb(solid.bg, solid.fg, tones.topLum);
    const bottom = options.originalColors
      ? quantizeAnsi(
          tintToward(liftOriginal(sample.bottom, tones.bottomLum), tones.bottomLum, options.invert),
          options.ansiColorMode,
        )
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
    fg = quantizeAnsi(tintToward(liftOriginal(source, tones.lum), tones.lum, options.invert), options.ansiColorMode);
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
    fillBinaryPinholes(cells, samples, columns, rows, solid, options);
  }

  return { columns, rows, cells, options };
}

function carveBinaryPits(cells: GlyphCell[], columns: number, rows: number, background: Rgb) {
  const snapshot = cells.map((cell) => cell.luminance);
  for (let row = 1; row < rows - 1; row += 1) {
    for (let col = 1; col < columns - 1; col += 1) {
      const index = row * columns + col;
      const lum = snapshot[index] ?? 0;
      if (lum < 0.1 || lum > 0.5) continue;
      let neighbor = 0;
      let count = 0;
      let darkNeighbors = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const value = snapshot[(row + dy) * columns + (col + dx)] ?? 0;
          neighbor += value;
          count += 1;
          if (value < 0.08) darkNeighbors += 1;
        }
      }
      if (darkNeighbors >= 3) continue;
      const avg = neighbor / count;
      if (avg - lum > 0.26) {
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

function fillBinaryPinholes(
  cells: GlyphCell[],
  samples: SampleCell[],
  columns: number,
  rows: number,
  solid: { fg: Rgb; bg: Rgb },
  options: ConvertOptions,
) {
  const occupied = cells.map((cell) => cell.char !== " ");
  for (let row = 1; row < rows - 1; row += 1) {
    for (let col = 1; col < columns - 1; col += 1) {
      const index = row * columns + col;
      if (occupied[index]) continue;
      const sample = samples[index];
      if (!sample || sample.maxLum < 0.28 || sample.luminance < 0.16) continue;
      let neighbors = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          if (occupied[(row + dy) * columns + (col + dx)]) neighbors += 1;
        }
      }
      if (neighbors < 6) continue;
      const lum = Math.max(cells[index]?.luminance ?? 0, 0.24);
      cells[index] = {
        char: lum >= 0.5 ? "0" : "1",
        fg: options.originalColors
          ? mixRgb(solid.bg, liftOriginal(sample.color, lum), 0.55 + lum * 0.35)
          : mixRgb(solid.bg, solid.fg, 0.42 + lum * 0.4),
        bg: null,
        luminance: lum,
        source: sample.color,
      };
    }
  }
}

export function exportText(grid: GlyphGrid): string {
  if (grid.options.style === "ansi") {
    return gridToAnsi(grid, grid.options.ansiColorMode);
  }
  return gridToPlainText(grid);
}
