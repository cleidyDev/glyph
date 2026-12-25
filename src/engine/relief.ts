import { CHAR_ASPECT, type GlyphCell, type GlyphGrid, type Rgb } from "./types";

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
}

const CELL_WIDTH = CHAR_ASPECT;
const CELL_HEIGHT = 1;
const MIN_RELIEF = 0.14;

export function isOccupied(cell: GlyphCell | undefined): boolean {
  return Boolean(cell && cell.char !== " ");
}

export function cellReliefHeight(luminance: number, depth: number, occupied: boolean): number {
  if (!occupied) return 0;
  const lum = Math.max(0, Math.min(1, luminance));
  return MIN_RELIEF + lum * Math.max(0.2, depth);
}

function darken(color: Rgb, amount: number): [number, number, number] {
  return [(color.r / 255) * amount, (color.g / 255) * amount, (color.b / 255) * amount];
}

function cellAt(grid: GlyphGrid, col: number, row: number): GlyphCell | undefined {
  if (col < 0 || row < 0 || col >= grid.columns || row >= grid.rows) return undefined;
  return grid.cells[row * grid.columns + col];
}

function heightAt(grid: GlyphGrid, col: number, row: number, depth: number): number {
  const cell = cellAt(grid, col, row);
  return cellReliefHeight(cell?.luminance ?? 0, depth, isOccupied(cell));
}

class MeshBuilder {
  positions: number[] = [];
  normals: number[] = [];
  uvs: number[] = [];
  colors: number[] = [];
  indices: number[] = [];

  quad(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    dx: number,
    dy: number,
    dz: number,
    nx: number,
    ny: number,
    nz: number,
    uv: [number, number, number, number, number, number, number, number],
    color: [number, number, number],
  ) {
    const base = this.positions.length / 3;
    const verts = [
      [ax, ay, az],
      [bx, by, bz],
      [cx, cy, cz],
      [dx, dy, dz],
    ];
    for (let i = 0; i < 4; i += 1) {
      const vert = verts[i]!;
      this.positions.push(vert[0], vert[1], vert[2]);
      this.normals.push(nx, ny, nz);
      this.uvs.push(uv[i * 2]!, uv[i * 2 + 1]!);
      this.colors.push(color[0], color[1], color[2]);
    }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

export function buildReliefMesh(grid: GlyphGrid, depth: number): ReliefMeshData {
  const top = new MeshBuilder();
  const body = new MeshBuilder();
  const width = grid.columns * CELL_WIDTH;
  const height = grid.rows * CELL_HEIGHT;
  const originX = -width / 2;
  const originY = height / 2;
  let occupied = 0;
  let maxHeight = MIN_RELIEF;

  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.columns; col += 1) {
      const cell = grid.cells[row * grid.columns + col];
      if (!isOccupied(cell) || !cell) continue;
      occupied += 1;
      const h = cellReliefHeight(cell.luminance, depth, true);
      maxHeight = Math.max(maxHeight, h);
      const x0 = originX + col * CELL_WIDTH;
      const x1 = x0 + CELL_WIDTH;
      const y1 = originY - row * CELL_HEIGHT;
      const y0 = y1 - CELL_HEIGHT;
      const u0 = col / grid.columns;
      const u1 = (col + 1) / grid.columns;
      const v1 = 1 - row / grid.rows;
      const v0 = 1 - (row + 1) / grid.rows;
      const side = darken(cell.fg, 0.42);
      const bottom = darken(cell.fg, 0.18);

      top.quad(
        x0,
        y1,
        h,
        x0,
        y0,
        h,
        x1,
        y0,
        h,
        x1,
        y1,
        h,
        0,
        0,
        1,
        [u0, v1, u0, v0, u1, v0, u1, v1],
        [1, 1, 1],
      );

      body.quad(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0, 0, 0, -1, [0, 0, 0, 0, 0, 0, 0, 0], bottom);

      const leftH = heightAt(grid, col - 1, row, depth);
      if (h - leftH > 0.001) {
        body.quad(x0, y1, leftH, x0, y0, leftH, x0, y0, h, x0, y1, h, -1, 0, 0, [0, 0, 0, 0, 0, 0, 0, 0], side);
      }
      const rightH = heightAt(grid, col + 1, row, depth);
      if (h - rightH > 0.001) {
        body.quad(x1, y1, h, x1, y0, h, x1, y0, rightH, x1, y1, rightH, 1, 0, 0, [0, 0, 0, 0, 0, 0, 0, 0], side);
      }
      const upH = heightAt(grid, col, row - 1, depth);
      if (h - upH > 0.001) {
        body.quad(x0, y1, h, x1, y1, h, x1, y1, upH, x0, y1, upH, 0, 1, 0, [0, 0, 0, 0, 0, 0, 0, 0], side);
      }
      const downH = heightAt(grid, col, row + 1, depth);
      if (h - downH > 0.001) {
        body.quad(x0, y0, downH, x1, y0, downH, x1, y0, h, x0, y0, h, 0, -1, 0, [0, 0, 0, 0, 0, 0, 0, 0], side);
      }
    }
  }

  const positions = new Float32Array([...top.positions, ...body.positions]);
  const normals = new Float32Array([...top.normals, ...body.normals]);
  const uvs = new Float32Array([...top.uvs, ...body.uvs]);
  const colors = new Float32Array([...top.colors, ...body.colors]);
  const topIndexCount = top.indices.length;
  const vertexOffset = top.positions.length / 3;
  const indices = new Uint32Array([...top.indices, ...body.indices.map((index) => index + vertexOffset)]);

  return {
    positions,
    normals,
    uvs,
    colors,
    indices,
    topIndexCount,
    occupied,
    maxHeight,
    width,
    height,
  };
}

export function reliefRadius(mesh: ReliefMeshData): number {
  return Math.hypot(mesh.width, mesh.height, mesh.maxHeight) * 0.62;
}

export function fitCameraRadius(mesh: ReliefMeshData, fovDeg: number, aspect: number): number {
  const halfFov = Math.tan(((fovDeg * Math.PI) / 180) / 2);
  const safeAspect = Math.max(aspect, 0.35);
  const fitHeight = mesh.height / 2 / halfFov;
  const fitWidth = mesh.width / 2 / halfFov / safeAspect;
  return Math.max(fitHeight, fitWidth, mesh.maxHeight * 2.4) * 1.18;
}
