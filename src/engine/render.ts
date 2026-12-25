import { parseHex, rgbCss } from "./color";
import type { GlyphGrid } from "./types";

export interface RenderMetrics {
  cellWidth: number;
  cellHeight: number;
  fontSize: number;
  width: number;
  height: number;
}

const BLOCK_CHARS = new Set(["█", "▓", "▒", "░", "▀", "▄", "▌", "▐"]);

export function measureGrid(
  grid: GlyphGrid,
  fontSize: number,
  ctx?: CanvasRenderingContext2D,
  fontFamily = '"JetBrains Mono", ui-monospace, monospace',
  fontWeight = 700,
): RenderMetrics {
  let cellWidth = fontSize * 0.6;
  if (ctx) {
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    cellWidth = Math.max(1, ctx.measureText("0").width);
  }
  const cellHeight = fontSize;
  return {
    cellWidth,
    cellHeight,
    fontSize,
    width: Math.ceil(grid.columns * cellWidth),
    height: Math.ceil(grid.rows * cellHeight),
  };
}

function shadeAlpha(char: string): number {
  if (char === "█") return 1;
  if (char === "▓") return 0.78;
  if (char === "▒") return 0.52;
  if (char === "░") return 0.28;
  return 1;
}

function drawBlock(
  ctx: CanvasRenderingContext2D,
  char: string,
  x: number,
  y: number,
  cellWidth: number,
  cellHeight: number,
  fg: string,
) {
  ctx.fillStyle = fg;
  if (char === "▀") {
    ctx.fillRect(x, y, cellWidth + 0.5, cellHeight / 2 + 0.4);
    return;
  }
  if (char === "▄") {
    ctx.fillRect(x, y + cellHeight / 2, cellWidth + 0.5, cellHeight / 2 + 0.5);
    return;
  }
  if (char === "▌") {
    ctx.fillRect(x, y, cellWidth / 2 + 0.4, cellHeight + 0.5);
    return;
  }
  if (char === "▐") {
    ctx.fillRect(x + cellWidth / 2, y, cellWidth / 2 + 0.5, cellHeight + 0.5);
    return;
  }
  ctx.globalAlpha = shadeAlpha(char);
  ctx.fillRect(x, y, cellWidth + 0.5, cellHeight + 0.5);
  ctx.globalAlpha = 1;
}

export function renderGrid(
  ctx: CanvasRenderingContext2D,
  grid: GlyphGrid,
  fontSize: number,
  fontFamily = '"JetBrains Mono", ui-monospace, monospace',
): RenderMetrics {
  const fontWeight = grid.options.style === "binary" ? 700 : 500;
  const metrics = measureGrid(grid, fontSize, ctx, fontFamily, fontWeight);
  const bg = parseHex(grid.options.background);
  ctx.save();
  ctx.fillStyle = rgbCss(bg);
  ctx.fillRect(0, 0, metrics.width, metrics.height);
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.imageSmoothingEnabled = false;

  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.columns; col += 1) {
      const cell = grid.cells[row * grid.columns + col];
      if (!cell || cell.char === " ") continue;
      const x = col * metrics.cellWidth;
      const y = row * metrics.cellHeight;
      if (cell.bg) {
        ctx.fillStyle = rgbCss(cell.bg);
        ctx.fillRect(x, y, metrics.cellWidth + 0.5, metrics.cellHeight + 0.5);
      }
      if (BLOCK_CHARS.has(cell.char)) {
        drawBlock(ctx, cell.char, x, y, metrics.cellWidth, metrics.cellHeight, rgbCss(cell.fg));
        continue;
      }
      ctx.fillStyle = rgbCss(cell.fg);
      ctx.fillText(cell.char, x + metrics.cellWidth / 2, y + metrics.cellHeight / 2 + fontSize * 0.02);
    }
  }

  ctx.restore();
  return metrics;
}

export function renderToCanvas(
  canvas: HTMLCanvasElement,
  grid: GlyphGrid,
  fontSize: number,
  pixelRatio = 1,
): RenderMetrics {
  const probe = canvas.getContext("2d");
  const fontWeight = grid.options.style === "binary" ? 700 : 500;
  const metrics = measureGrid(grid, fontSize, probe ?? undefined, undefined, fontWeight);
  canvas.width = Math.max(1, Math.round(metrics.width * pixelRatio));
  canvas.height = Math.max(1, Math.round(metrics.height * pixelRatio));
  canvas.style.width = `${metrics.width}px`;
  canvas.style.height = `${metrics.height}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return metrics;
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  return renderGrid(ctx, grid, fontSize);
}

export async function exportPngBlob(grid: GlyphGrid, scale: number): Promise<Blob> {
  const fontSize = 14 * scale;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível");
  const fontWeight = grid.options.style === "binary" ? 700 : 500;
  const metrics = measureGrid(grid, fontSize, ctx, undefined, fontWeight);
  canvas.width = metrics.width;
  canvas.height = metrics.height;
  renderGrid(ctx, grid, fontSize);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Falha ao exportar PNG");
  return blob;
}
