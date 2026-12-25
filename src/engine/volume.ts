import { CHAR_ASPECT, type GlyphCell, type GlyphGrid } from "./types";

export function isOccupied(cell: GlyphCell | undefined): boolean {
  return Boolean(cell && cell.char !== " ");
}

export interface VolumeField {
  columns: number;
  rows: number;
  sampleCols: number;
  sampleRows: number;
  occupancy: Float32Array;
  distance: Float32Array;
  height: Float32Array;
  luminance: Float32Array;
  radius: number;
  maxHeight: number;
  cellWidth: number;
  cellHeight: number;
}

const INF = 1e20;
const MICRO_RELIEF = 0.055;
const UPSAMPLE = 4;

export function sphereHeight(distance: number, radius: number): number {
  if (radius <= 1e-6 || distance <= 0) return 0;
  const clamped = Math.min(distance, radius);
  const radial = radius - clamped;
  return Math.sqrt(Math.max(0, radius * radius - radial * radial));
}

function edt1d(source: Float64Array, dest: Float64Array, n: number, scale: number) {
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const scale2 = scale * scale;
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;

  for (let q = 1; q < n; q += 1) {
    let s =
      (source[q]! + scale2 * q * q - (source[v[k]!]! + scale2 * v[k]! * v[k]!)) /
      (2 * scale2 * (q - v[k]!));
    while (s <= z[k]!) {
      k -= 1;
      s =
        (source[q]! + scale2 * q * q - (source[v[k]!]! + scale2 * v[k]! * v[k]!)) /
        (2 * scale2 * (q - v[k]!));
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }

  k = 0;
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1]! < q) k += 1;
    const delta = scale * (q - v[k]!);
    dest[q] = delta * delta + source[v[k]!]!;
  }
}

export function euclideanDistanceTransform(
  inside: Uint8Array,
  width: number,
  height: number,
  dx: number,
  dy: number,
): Float32Array {
  const squared = new Float64Array(width * height);
  for (let i = 0; i < inside.length; i += 1) {
    squared[i] = inside[i] ? INF : 0;
  }

  const rowSrc = new Float64Array(width);
  const rowDst = new Float64Array(width);
  for (let y = 0; y < height; y += 1) {
    const offset = y * width;
    for (let x = 0; x < width; x += 1) rowSrc[x] = squared[offset + x]!;
    edt1d(rowSrc, rowDst, width, dx);
    for (let x = 0; x < width; x += 1) squared[offset + x] = rowDst[x]!;
  }

  const colSrc = new Float64Array(height);
  const colDst = new Float64Array(height);
  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height; y += 1) colSrc[y] = squared[y * width + x]!;
    edt1d(colSrc, colDst, height, dy);
    for (let y = 0; y < height; y += 1) squared[y * width + x] = colDst[y]!;
  }

  const distance = new Float32Array(width * height);
  for (let i = 0; i < distance.length; i += 1) {
    distance[i] = inside[i] ? Math.sqrt(squared[i]!) : 0;
  }
  return distance;
}

function sampleIndex(cols: number, col: number, row: number): number {
  return row * cols + col;
}

function smoothOccupancy(source: Float32Array, cols: number, rows: number): Float32Array {
  let current = source;
  for (let pass = 0; pass < 4; pass += 1) {
    const next = new Float32Array(current.length);
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        let sum = 0;
        let count = 0;
        for (let oy = -1; oy <= 1; oy += 1) {
          for (let ox = -1; ox <= 1; ox += 1) {
            const x = col + ox;
            const y = row + oy;
            if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
            sum += current[y * cols + x]!;
            count += 1;
          }
        }
        next[row * cols + col] = sum / count;
      }
    }
    current = next;
  }
  return current;
}

function upsampleOccupancy(grid: GlyphGrid, factor: number) {
  const sampleCols = grid.columns * factor;
  const sampleRows = grid.rows * factor;
  const occupancy = new Float32Array(sampleCols * sampleRows);
  const luminance = new Float32Array(sampleCols * sampleRows);
  const inside = new Uint8Array(sampleCols * sampleRows);

  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.columns; col += 1) {
      const cell = grid.cells[row * grid.columns + col];
      const occupied = isOccupied(cell);
      const lum = occupied ? (cell?.luminance ?? 0) : 0;
      for (let oy = 0; oy < factor; oy += 1) {
        for (let ox = 0; ox < factor; ox += 1) {
          const index = sampleIndex(sampleCols, col * factor + ox, row * factor + oy);
          occupancy[index] = occupied ? 1 : 0;
          luminance[index] = lum;
          inside[index] = occupied ? 1 : 0;
        }
      }
    }
  }

  return { sampleCols, sampleRows, occupancy, luminance, inside };
}

interface FittedCircle {
  cx: number;
  cy: number;
  radius: number;
}

export function fitCircularSilhouette(grid: GlyphGrid): FittedCircle | null {
  const points: Array<{ x: number; y: number }> = [];
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.columns; col += 1) {
      if (!isOccupied(grid.cells[row * grid.columns + col])) continue;
      points.push({
        x: (col + 0.5) * CHAR_ASPECT,
        y: (row + 0.5) * 1,
      });
    }
  }
  if (points.length < 24) return null;

  let cx = 0;
  let cy = 0;
  for (const point of points) {
    cx += point.x;
    cy += point.y;
  }
  cx /= points.length;
  cy /= points.length;

  const radii = points.map((point) => Math.hypot(point.x - cx, point.y - cy));
  radii.sort((a, b) => a - b);
  const radius = radii[Math.floor(radii.length * 0.92)] ?? 0;
  if (radius < 2) return null;

  let edgeCount = 0;
  let edgeError = 0;
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.columns; col += 1) {
      if (!isOccupied(grid.cells[row * grid.columns + col])) continue;
      const border =
        !isOccupied(grid.cells[row * grid.columns + col - 1]) ||
        !isOccupied(grid.cells[row * grid.columns + (col + 1)]) ||
        col === 0 ||
        col === grid.columns - 1 ||
        row === 0 ||
        row === grid.rows - 1 ||
        !isOccupied(grid.cells[(row - 1) * grid.columns + col]) ||
        !isOccupied(grid.cells[(row + 1) * grid.columns + col]);
      if (!border) continue;
      const x = (col + 0.5) * CHAR_ASPECT;
      const y = (row + 0.5) * 1;
      edgeError += Math.abs(Math.hypot(x - cx, y - cy) - radius);
      edgeCount += 1;
    }
  }
  if (edgeCount < 12) return null;
  if (edgeError / edgeCount / radius > 0.045) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }
  const spanX = Math.max(0.001, maxX - minX);
  const spanY = Math.max(0.001, maxY - minY);
  const aspect = spanX / spanY;
  if (aspect < 0.9 || aspect > 1.12) return null;

  const cellArea = CHAR_ASPECT * 1;
  const circleArea = Math.PI * radius * radius;
  const fill = (points.length * cellArea) / circleArea;
  if (fill < 0.86 || fill > 1.12) return null;

  const width = grid.columns * CHAR_ASPECT;
  const height = grid.rows;
  if (cx - radius < -0.4 || cy - radius < -0.4 || cx + radius > width + 0.4 || cy + radius > height + 0.4) {
    return null;
  }
  return { cx, cy, radius };
}

export function buildVolumeField(grid: GlyphGrid, volume: number): VolumeField {
  const factor = UPSAMPLE;
  const upsampled = upsampleOccupancy(grid, factor);
  const { sampleCols, sampleRows, luminance } = upsampled;
  const occupancy = smoothOccupancy(upsampled.occupancy, sampleCols, sampleRows);
  const inside = new Uint8Array(sampleCols * sampleRows);
  for (let i = 0; i < occupancy.length; i += 1) {
    inside[i] = occupancy[i]! >= 0.5 ? 1 : 0;
    occupancy[i] = inside[i]!;
  }
  const cellWidth = CHAR_ASPECT / factor;
  const cellHeight = 1 / factor;
  const circle = fitCircularSilhouette(grid);
  if (circle) {
    for (let row = 0; row < sampleRows; row += 1) {
      for (let col = 0; col < sampleCols; col += 1) {
        const x = ((col + 0.5) / factor) * CHAR_ASPECT;
        const y = (row + 0.5) / factor;
        const radial = Math.hypot(x - circle.cx, y - circle.cy);
        const index = row * sampleCols + col;
        inside[index] = radial <= circle.radius ? 1 : 0;
        occupancy[index] = inside[index]!;
      }
    }
  }
  const distance = euclideanDistanceTransform(inside, sampleCols, sampleRows, cellWidth, cellHeight);

  let radius = circle?.radius ?? 0;
  if (!circle) {
    for (let i = 0; i < distance.length; i += 1) {
      if (inside[i]) radius = Math.max(radius, distance[i]!);
    }
  }
  if (radius < Math.max(cellWidth, cellHeight)) {
    radius = Math.max(cellWidth, cellHeight);
  }

  const amplitude = Math.max(0.2, volume);
  const height = new Float32Array(sampleCols * sampleRows);
  let maxHeight = 0;
  let lumSum = 0;
  let lumCount = 0;
  for (let i = 0; i < luminance.length; i += 1) {
    if (!inside[i]) continue;
    lumSum += luminance[i]!;
    lumCount += 1;
  }
  const lumMean = lumCount > 0 ? lumSum / lumCount : 0.5;

  for (let i = 0; i < height.length; i += 1) {
    if (!inside[i]) {
      height[i] = 0;
      continue;
    }
    let base: number;
    if (circle) {
      const col = i % sampleCols;
      const row = Math.floor(i / sampleCols);
      const x = ((col + 0.5) / factor) * CHAR_ASPECT;
      const y = (row + 0.5) / factor;
      const radial = Math.hypot(x - circle.cx, y - circle.cy);
      base = Math.sqrt(Math.max(0, circle.radius * circle.radius - radial * radial)) * amplitude;
    } else {
      const edgeFade = Math.min(1, distance[i]! / Math.max(cellWidth, cellHeight) / 1.15);
      base = sphereHeight(distance[i]!, radius) * amplitude * edgeFade;
    }
    const micro = 1 + MICRO_RELIEF * ((luminance[i]! - lumMean) * 2);
    const value = Math.max(0, base * micro);
    height[i] = value;
    maxHeight = Math.max(maxHeight, value);
  }

  const smoothed = new Float32Array(height);
  for (let row = 1; row < sampleRows - 1; row += 1) {
    for (let col = 1; col < sampleCols - 1; col += 1) {
      const index = sampleIndex(sampleCols, col, row);
      if (!inside[index]) continue;
      let sum = height[index]! * 2;
      let weight = 2;
      for (let oy = -1; oy <= 1; oy += 1) {
        for (let ox = -1; ox <= 1; ox += 1) {
          if (ox === 0 && oy === 0) continue;
          const neighbor = sampleIndex(sampleCols, col + ox, row + oy);
          sum += height[neighbor]!;
          weight += 1;
        }
      }
      smoothed[index] = sum / weight;
    }
  }
  maxHeight = 0;
  for (let i = 0; i < height.length; i += 1) {
    height[i] = inside[i] ? smoothed[i]! : 0;
    maxHeight = Math.max(maxHeight, height[i]!);
  }

  return {
    columns: grid.columns,
    rows: grid.rows,
    sampleCols,
    sampleRows,
    occupancy,
    distance,
    height,
    luminance,
    radius,
    maxHeight,
    cellWidth,
    cellHeight,
  };
}

export function sampleField(
  field: Float32Array,
  cols: number,
  rows: number,
  x: number,
  y: number,
): number {
  const cx = Math.max(0, Math.min(cols - 1, x));
  const cy = Math.max(0, Math.min(rows - 1, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(cols - 1, x0 + 1);
  const y1 = Math.min(rows - 1, y0 + 1);
  const tx = cx - x0;
  const ty = cy - y0;
  const v00 = field[sampleIndex(cols, x0, y0)] ?? 0;
  const v10 = field[sampleIndex(cols, x1, y0)] ?? 0;
  const v01 = field[sampleIndex(cols, x0, y1)] ?? 0;
  const v11 = field[sampleIndex(cols, x1, y1)] ?? 0;
  const a = v00 + (v10 - v00) * tx;
  const b = v01 + (v11 - v01) * tx;
  return a + (b - a) * ty;
}
