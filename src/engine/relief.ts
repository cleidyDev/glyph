import { CHAR_ASPECT, type GlyphCell, type GlyphGrid } from "./types";
import { buildVolumeField, isOccupied, sampleField, type VolumeField } from "./volume";

export interface ReliefMeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  topIndexCount: number;
  occupied: number;
  maxHeight: number;
  width: number;
  height: number;
  radius: number;
}

const CELL_WIDTH = CHAR_ASPECT;
const CELL_HEIGHT = 1;
const SUB = 4;

export { isOccupied };

export function cellReliefHeight(luminance: number, depth: number, occupied: boolean): number {
  if (!occupied) return 0;
  const lum = Math.max(0, Math.min(1, luminance));
  return Math.max(0.08, depth) * (0.82 + lum * 0.18);
}

function cellAt(grid: GlyphGrid, col: number, row: number): GlyphCell | undefined {
  if (col < 0 || row < 0 || col >= grid.columns || row >= grid.rows) return undefined;
  return grid.cells[row * grid.columns + col];
}

function occupiedAt(grid: GlyphGrid, col: number, row: number): boolean {
  return isOccupied(cellAt(grid, col, row));
}

class MeshBuilder {
  positions: number[] = [];
  normals: number[] = [];
  uvs: number[] = [];
  colors: number[] = [];
  indices: number[] = [];

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) {
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.uvs.push(u, v);
    this.colors.push(1, 1, 1);
    return this.positions.length / 3 - 1;
  }

  tri(a: number, b: number, c: number) {
    this.indices.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number) {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }
}

function heightNormal(
  field: VolumeField,
  sx: number,
  sy: number,
  sign: 1 | -1,
): [number, number, number] {
  const step = 0.65;
  const hL = sampleField(field.height, field.sampleCols, field.sampleRows, sx - step, sy);
  const hR = sampleField(field.height, field.sampleCols, field.sampleRows, sx + step, sy);
  const hD = sampleField(field.height, field.sampleCols, field.sampleRows, sx, sy + step);
  const hU = sampleField(field.height, field.sampleCols, field.sampleRows, sx, sy - step);
  const dzdx = (hR - hL) / (2 * step * field.cellWidth);
  const dzdy = (hU - hD) / (2 * step * field.cellHeight);
  let nx = -dzdx * sign;
  let ny = -dzdy * sign;
  let nz = sign;
  const length = Math.hypot(nx, ny, nz) || 1;
  nx /= length;
  ny /= length;
  nz /= length;
  return [nx, ny, nz];
}

function equatorNormal(x: number, y: number): [number, number, number] {
  const length = Math.hypot(x, y) || 1;
  return [x / length, y / length, 0];
}

function vertexWorld(
  grid: GlyphGrid,
  i: number,
  j: number,
): { x: number; y: number; u: number; v: number; sx: number; sy: number } {
  const width = grid.columns * CELL_WIDTH;
  const height = grid.rows * CELL_HEIGHT;
  const u = i / (grid.columns * SUB);
  const v = 1 - j / (grid.rows * SUB);
  return {
    x: -width / 2 + (i / SUB) * CELL_WIDTH,
    y: height / 2 - (j / SUB) * CELL_HEIGHT,
    u,
    v,
    sx: (i / SUB) * SUB - 0.5,
    sy: (j / SUB) * SUB - 0.5,
  };
}

export function buildReliefMesh(grid: GlyphGrid, depth: number): ReliefMeshData {
  const field = buildVolumeField(grid, depth);
  const front = new MeshBuilder();
  const back = new MeshBuilder();
  const rim = new MeshBuilder();
  const width = grid.columns * CELL_WIDTH;
  const height = grid.rows * CELL_HEIGHT;
  const vertsX = grid.columns * SUB + 1;
  const vertsY = grid.rows * SUB + 1;
  const frontIndex = new Int32Array(vertsX * vertsY).fill(-1);
  const backIndex = new Int32Array(vertsX * vertsY).fill(-1);
  let occupied = 0;

  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.columns; col += 1) {
      if (occupiedAt(grid, col, row)) occupied += 1;
    }
  }

  const sampleOccupied = (col: number, row: number) => {
    if (col < 0 || row < 0 || col >= field.sampleCols || row >= field.sampleRows) return false;
    return (field.occupancy[row * field.sampleCols + col] ?? 0) >= 0.5;
  };

  const vertexHeight = (i: number, j: number) => {
    const neighbors = [
      [i - 1, j - 1],
      [i, j - 1],
      [i - 1, j],
      [i, j],
    ] as const;
    if (neighbors.some(([col, row]) => !sampleOccupied(col, row))) return 0;
    const world = vertexWorld(grid, i, j);
    return sampleField(field.height, field.sampleCols, field.sampleRows, world.sx, world.sy);
  };

  const ensureFront = (i: number, j: number) => {
    const key = j * vertsX + i;
    if (frontIndex[key]! >= 0) return frontIndex[key]!;
    const world = vertexWorld(grid, i, j);
    const h = vertexHeight(i, j);
    const [nx, ny, nz] = h < 0.02 ? equatorNormal(world.x, world.y) : heightNormal(field, world.sx, world.sy, 1);
    const id = front.vertex(world.x, world.y, h, nx, ny, nz, world.u, world.v);
    frontIndex[key] = id;
    return id;
  };

  const ensureBack = (i: number, j: number) => {
    const key = j * vertsX + i;
    if (backIndex[key]! >= 0) return backIndex[key]!;
    const world = vertexWorld(grid, i, j);
    const h = vertexHeight(i, j);
    const [nx, ny, nz] = h < 0.02 ? equatorNormal(world.x, world.y) : heightNormal(field, world.sx, world.sy, -1);
    const id = back.vertex(world.x, world.y, -h, nx, ny, nz, world.u, world.v);
    backIndex[key] = id;
    return id;
  };

  const emitRim = (iA: number, jA: number, iB: number, jB: number, nx: number, ny: number) => {
    const wa = vertexWorld(grid, iA, jA);
    const wb = vertexWorld(grid, iB, jB);
    const ha = vertexHeight(iA, jA);
    const hb = vertexHeight(iB, jB);
    if (ha < 0.02 && hb < 0.02) return;
    const a = rim.vertex(wa.x, wa.y, ha, nx, ny, 0, wa.u, wa.v);
    const b = rim.vertex(wb.x, wb.y, hb, nx, ny, 0, wb.u, wb.v);
    const c = rim.vertex(wb.x, wb.y, -hb, nx, ny, 0, wb.u, wb.v);
    const d = rim.vertex(wa.x, wa.y, -ha, nx, ny, 0, wa.u, wa.v);
    const ax = rim.positions[a * 3]!;
    const ay = rim.positions[a * 3 + 1]!;
    const az = rim.positions[a * 3 + 2]!;
    const bx = rim.positions[b * 3]!;
    const by = rim.positions[b * 3 + 1]!;
    const bz = rim.positions[b * 3 + 2]!;
    const cx = rim.positions[c * 3]!;
    const cy = rim.positions[c * 3 + 1]!;
    const cz = rim.positions[c * 3 + 2]!;
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    const fx = uy * vz - uz * vy;
    const fy = uz * vx - ux * vz;
    if (fx * nx + fy * ny >= 0) rim.quad(a, b, c, d);
    else rim.quad(a, d, c, b);
  };

  for (let row = 0; row < field.sampleRows; row += 1) {
    for (let col = 0; col < field.sampleCols; col += 1) {
      if (!sampleOccupied(col, row)) continue;
      const i0 = col;
      const j0 = row;
      const i1 = col + 1;
      const j1 = row + 1;
      const f00 = ensureFront(i0, j0);
      const f10 = ensureFront(i1, j0);
      const f01 = ensureFront(i0, j1);
      const f11 = ensureFront(i1, j1);
      front.quad(f00, f01, f11, f10);

      const b00 = ensureBack(i0, j0);
      const b10 = ensureBack(i1, j0);
      const b01 = ensureBack(i0, j1);
      const b11 = ensureBack(i1, j1);
      back.quad(b00, b10, b11, b01);

      if (!sampleOccupied(col - 1, row)) emitRim(i0, j0, i0, j1, -1, 0);
      if (!sampleOccupied(col + 1, row)) emitRim(i1, j0, i1, j1, 1, 0);
      if (!sampleOccupied(col, row - 1)) emitRim(i0, j0, i1, j0, 0, 1);
      if (!sampleOccupied(col, row + 1)) emitRim(i0, j1, i1, j1, 0, -1);
    }
  }

  const positions = new Float32Array([...front.positions, ...back.positions, ...rim.positions]);
  const normals = new Float32Array([...front.normals, ...back.normals, ...rim.normals]);
  const uvs = new Float32Array([...front.uvs, ...back.uvs, ...rim.uvs]);
  const colors = new Float32Array([...front.colors, ...back.colors, ...rim.colors]);
  const topIndexCount = front.indices.length;
  const backOffset = front.positions.length / 3;
  const rimOffset = backOffset + back.positions.length / 3;
  const indices = new Uint32Array([
    ...front.indices,
    ...back.indices.map((index) => index + backOffset),
    ...rim.indices.map((index) => index + rimOffset),
  ]);

  return {
    positions,
    normals,
    uvs,
    colors,
    indices,
    topIndexCount,
    occupied,
    maxHeight: Math.max(field.maxHeight, 0.08),
    width,
    height,
    radius: field.radius,
  };
}

export function reliefRadius(mesh: ReliefMeshData): number {
  return Math.hypot(mesh.width, mesh.height, mesh.maxHeight * 2) * 0.62;
}

export function fitCameraRadius(mesh: ReliefMeshData, fovDeg: number, aspect: number): number {
  const halfFov = Math.tan(((fovDeg * Math.PI) / 180) / 2);
  const safeAspect = Math.max(aspect, 0.35);
  const fitHeight = mesh.height / 2 / halfFov;
  const fitWidth = mesh.width / 2 / halfFov / safeAspect;
  const fitDepth = (mesh.maxHeight * 2.2) / halfFov;
  return Math.max(fitHeight, fitWidth, fitDepth, mesh.maxHeight * 2.8) * 1.16;
}

export type { VolumeField };
export { buildVolumeField, sphereHeight } from "./volume";
