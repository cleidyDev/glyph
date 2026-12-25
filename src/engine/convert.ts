import { applyTone, mixRgb, parseHex, quantizeAnsi, scaleRgb } from "./color";
import { gridToAnsi, gridToPlainText } from "./ansiExport";
import { ASCII_RAMPS, BINARY_DARK_THRESHOLD, rampChar, shadeChar } from "./ramps";
import { gridSize, sampleGrid, type SampleCell } from "./sample";
import type { ConvertOptions, GlyphCell, GlyphGrid, RasterImage, Rgb } from "./types";

function toneSample(sample: SampleCell, options: ConvertOptions) {
  return {
    lum: applyTone(sample.luminance, options.brightness, options.contrast, options.invert),
    topLum: applyTone(sample.topLum, options.brightness, options.contrast, options.invert),
    bottomLum: applyTone(sample.bottomLum, options.brightness, options.contrast, options.invert),
  };
}

function resolveSolid(options: ConvertOptions): { fg: Rgb; bg: Rgb } {
  return {
    fg: parseHex(options.foreground),
    bg: parseHex(options.background),
  };
}

function binaryChar(col: number, row: number, lum: number): string {
  const bit = (col * 17 + row * 31 + Math.round(lum * 11)) & 1;
  return bit === 0 ? "0" : "1";
}

function mapBinaryCell(
  sample: SampleCell,
  col: number,
  row: number,
  options: ConvertOptions,
  solid: { fg: Rgb; bg: Rgb },
): GlyphCell {
  const { lum } = toneSample(sample, options);
  const visible = lum >= BINARY_DARK_THRESHOLD;
  const char = visible ? binaryChar(col, row, lum) : " ";
  const source = sample.color;
  let fg: Rgb;
  if (!visible) {
    fg = solid.bg;
  } else if (options.originalColors) {
    fg = mixRgb(solid.bg, source, Math.max(0.22, lum));
  } else {
    fg = mixRgb(solid.bg, solid.fg, 0.22 + 0.78 * Math.pow(lum, 0.72));
  }
  return { char, fg, bg: null, luminance: lum, source };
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

  return { columns, rows, cells, options };
}

export function exportText(grid: GlyphGrid): string {
  if (grid.options.style === "ansi") {
    return gridToAnsi(grid, grid.options.ansiColorMode);
  }
  return gridToPlainText(grid);
}
