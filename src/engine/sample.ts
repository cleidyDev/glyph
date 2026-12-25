import { CHAR_ASPECT, type RasterImage, type Rgb } from "./types";
import { glyphBrightness } from "./color";

export interface SampleCell {
  color: Rgb;
  luminance: number;
  minLum: number;
  maxLum: number;
  top: Rgb;
  bottom: Rgb;
  topLum: number;
  bottomLum: number;
}

export function gridSize(
  imageWidth: number,
  imageHeight: number,
  columns: number,
  charAspect = CHAR_ASPECT,
): { columns: number; rows: number } {
  const cols = Math.max(8, Math.round(columns));
  const rows = Math.max(4, Math.round((imageHeight / imageWidth) * cols * charAspect));
  return { columns: cols, rows };
}

function readPixel(image: RasterImage, x: number, y: number): Rgb {
  const ix = Math.max(0, Math.min(image.width - 1, x));
  const iy = Math.max(0, Math.min(image.height - 1, y));
  const i = (iy * image.width + ix) * 4;
  return {
    r: image.data[i] ?? 0,
    g: image.data[i + 1] ?? 0,
    b: image.data[i + 2] ?? 0,
  };
}

interface RegionSample {
  color: Rgb;
  minLum: number;
  maxLum: number;
}

function averageRegion(
  image: RasterImage,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): RegionSample {
  const left = Math.max(0, Math.floor(x0));
  const top = Math.max(0, Math.floor(y0));
  const right = Math.min(image.width, Math.max(left + 1, Math.ceil(x1)));
  const bottom = Math.min(image.height, Math.max(top + 1, Math.ceil(y1)));
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  let minLum = 1;
  let maxLum = 0;
  const stepX = Math.max(1, Math.floor((right - left) / 8));
  const stepY = Math.max(1, Math.floor((bottom - top) / 8));
  for (let y = top; y < bottom; y += stepY) {
    for (let x = left; x < right; x += stepX) {
      const px = readPixel(image, x, y);
      const lum = glyphBrightness(px);
      r += px.r;
      g += px.g;
      b += px.b;
      minLum = Math.min(minLum, lum);
      maxLum = Math.max(maxLum, lum);
      count += 1;
    }
  }
  if (count === 0) {
    return { color: { r: 0, g: 0, b: 0 }, minLum: 0, maxLum: 0 };
  }
  return {
    color: {
      r: Math.round(r / count),
      g: Math.round(g / count),
      b: Math.round(b / count),
    },
    minLum,
    maxLum,
  };
}

export function sampleGrid(image: RasterImage, columns: number, rows: number): SampleCell[] {
  const cells: SampleCell[] = [];
  const cellW = image.width / columns;
  const cellH = image.height / rows;

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      const x0 = col * cellW;
      const x1 = (col + 1) * cellW;
      const y0 = row * cellH;
      const y1 = (row + 1) * cellH;
      const mid = (y0 + y1) / 2;
      const region = averageRegion(image, x0, y0, x1, y1);
      const top = averageRegion(image, x0, y0, x1, mid);
      const bottom = averageRegion(image, x0, mid, x1, y1);
      cells.push({
        color: region.color,
        luminance: glyphBrightness(region.color),
        minLum: region.minLum,
        maxLum: region.maxLum,
        top: top.color,
        bottom: bottom.color,
        topLum: glyphBrightness(top.color),
        bottomLum: glyphBrightness(bottom.color),
      });
    }
  }

  return cells;
}

export function createRaster(
  width: number,
  height: number,
  fill: (x: number, y: number) => Rgb,
): RasterImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const color = fill(x, y);
      const i = (y * width + x) * 4;
      data[i] = color.r;
      data[i + 1] = color.g;
      data[i + 2] = color.b;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}
