import { describe, expect, it } from "vitest";
import { convertImage, createRaster, DEFAULT_OPTIONS } from "./index";
import { buildReliefMesh, fitCameraRadius, isOccupied } from "./relief";
import { buildVolumeField, fitCircularSilhouette, sphereHeight } from "./volume";
import {
  applyDrag,
  applyZoom,
  cameraOffset,
  DEFAULT_POSE,
  resetMotion,
  stepAnimation,
  DEFAULT_VIEW3D,
} from "./view3d";

const portraitLike = createRaster(48, 64, (x, y) => {
  const inside = (x - 24) ** 2 / 180 + (y - 28) ** 2 / 260 < 1;
  if (!inside) return { r: 0, g: 0, b: 0 };
  const light = 80 + Math.round((1 - y / 64) * 140);
  return { r: light, g: light - 20, b: light - 40 };
});

const circleRaster = createRaster(160, 160, (x, y) => {
  const inside = (x - 80) ** 2 + (y - 80) ** 2 <= 62 ** 2;
  return inside ? { r: 255, g: 255, b: 255 } : { r: 0, g: 0, b: 0 };
});

const strawberryLike = createRaster(160, 160, (x, y) => {
  const nx = (x - 80) / 46;
  const ny = (y - 92) / 52;
  const body = nx * nx + ny * ny * (0.86 + ny * 0.28) < 1;
  const leaf = (x - 80) ** 2 / 520 + (y - 38) ** 2 / 180 < 1;
  if (leaf) return { r: 46, g: 170, b: 42 };
  if (body) return { r: 210, g: 28, b: 36 };
  return { r: 0, g: 0, b: 0 };
});

function meshExtents(mesh: ReturnType<typeof buildReliefMesh>) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = mesh.positions[i]!;
    const y = mesh.positions[i + 1]!;
    const z = mesh.positions[i + 2]!;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

describe("spherical volume field", () => {
  it("maps silhouette distance onto a spherical profile", () => {
    expect(sphereHeight(0, 10)).toBe(0);
    expect(sphereHeight(10, 10)).toBeCloseTo(10, 5);
    expect(sphereHeight(5, 10)).toBeCloseTo(Math.sqrt(100 - 25), 5);
  });

  it("detects a circular silhouette and fits its radius", () => {
    const grid = convertImage(circleRaster, { ...DEFAULT_OPTIONS, style: "binary", columns: 48 });
    const fitted = fitCircularSilhouette(grid);
    expect(fitted).not.toBeNull();
    expect(fitted!.radius).toBeGreaterThan(6);
    const fruit = convertImage(strawberryLike, { ...DEFAULT_OPTIONS, style: "binary", columns: 48 });
    expect(fitCircularSilhouette(fruit)).toBeNull();
  });

  it("inflates a filled circle into a sphere-like height field", () => {
    const grid = convertImage(circleRaster, { ...DEFAULT_OPTIONS, style: "binary", columns: 48 });
    const field = buildVolumeField(grid, 1);
    expect(field.radius).toBeGreaterThan(4);
    expect(field.maxHeight).toBeGreaterThan(field.radius * 0.82);
    expect(field.maxHeight).toBeLessThan(field.radius * 1.12);

    let center = 0;
    let edge = Infinity;
    for (let row = 0; row < field.sampleRows; row += 1) {
      for (let col = 0; col < field.sampleCols; col += 1) {
        const index = row * field.sampleCols + col;
        if (!field.occupancy[index]) continue;
        const dist = field.distance[index]!;
        if (dist > field.radius * 0.92) center = Math.max(center, field.height[index]!);
        if (dist < field.radius * 0.12) edge = Math.min(edge, field.height[index]!);
      }
    }
    expect(center).toBeGreaterThan(edge * 3);
    expect(edge).toBeLessThan(field.radius * 0.45);
  });
});

describe("inflated volume mesh", () => {
  it("builds a closed front-and-back volume only for occupied glyph cells", () => {
    const grid = convertImage(portraitLike, { ...DEFAULT_OPTIONS, style: "binary", columns: 28 });
    const mesh = buildReliefMesh(grid, 1);
    const occupied = grid.cells.filter((cell) => isOccupied(cell)).length;
    expect(mesh.occupied).toBe(occupied);
    expect(mesh.occupied).toBeGreaterThan(20);
    expect(mesh.occupied).toBeLessThan(grid.cells.length);
    expect(mesh.topIndexCount).toBeGreaterThan(occupied * 6);
    expect(mesh.indices.length).toBeGreaterThanOrEqual(mesh.topIndexCount * 2);
    expect(mesh.maxHeight).toBeGreaterThan(0.4);
    expect(mesh.positions.length).toBeGreaterThan(occupied * 12);
  });

  it("turns a circle into a round volume whose depth matches its silhouette", () => {
    const grid = convertImage(circleRaster, { ...DEFAULT_OPTIONS, style: "binary", columns: 56 });
    const mesh = buildReliefMesh(grid, 1);
    const box = meshExtents(mesh);
    const spanX = box.maxX - box.minX;
    const spanY = box.maxY - box.minY;
    const spanZ = box.maxZ - box.minZ;
    expect(spanZ).toBeGreaterThan(spanX * 0.72);
    expect(spanZ).toBeGreaterThan(spanY * 0.72);
    expect(Math.abs(spanX - spanY) / Math.max(spanX, spanY)).toBeLessThan(0.18);
    expect(Math.abs(box.maxZ + box.minZ)).toBeLessThan(0.2);
    expect(mesh.maxHeight).toBeGreaterThan(Math.min(spanX, spanY) * 0.32);
  });

  it("keeps a uniform circle from collapsing into a constant-thickness slab", () => {
    const grid = convertImage(circleRaster, { ...DEFAULT_OPTIONS, style: "binary", columns: 40 });
    const mesh = buildReliefMesh(grid, 1);
    const heights: number[] = [];
    for (let i = 2; i < mesh.positions.length && heights.length < 400; i += 3) {
      heights.push(Math.abs(mesh.positions[i]!));
    }
    const minH = Math.min(...heights);
    const maxH = Math.max(...heights);
    expect(maxH).toBeGreaterThan(minH + 1.2);
  });

  it("changes the sculpture volume when the sphericity control changes", () => {
    const grid = convertImage(portraitLike, { ...DEFAULT_OPTIONS, style: "ascii", columns: 20 });
    const shallow = buildReliefMesh(grid, 0.45);
    const deep = buildReliefMesh(grid, 1.3);
    expect(deep.maxHeight).toBeGreaterThan(shallow.maxHeight);
  });

  it("fits the camera far enough to frame the whole sculpture", () => {
    const grid = convertImage(portraitLike, { ...DEFAULT_OPTIONS, style: "binary", columns: 28 });
    const mesh = buildReliefMesh(grid, 1);
    const radius = fitCameraRadius(mesh, 38, 1.2);
    expect(radius).toBeGreaterThan(mesh.height);
    expect(radius).toBeGreaterThan(mesh.width);
  });
});

describe("3d camera and animation", () => {
  it("orbits the camera from the default pose", () => {
    const offset = cameraOffset(DEFAULT_POSE, 20);
    expect(offset.z).toBeGreaterThan(0);
    expect(Math.hypot(offset.x, offset.y, offset.z)).toBeCloseTo(20, 5);
  });

  it("spins continuously on the chosen axis and can reset", () => {
    const start = resetMotion();
    const spun = stepAnimation(start, { ...DEFAULT_VIEW3D, autoRotate: true, mode: "spin", axis: "y" }, 0.5, 0.5);
    expect(spun.spin.y).not.toBe(0);
    const paused = stepAnimation(spun, { ...DEFAULT_VIEW3D, autoRotate: false }, 0.5, 1);
    expect(paused.spin.y).toBe(spun.spin.y);
    expect(resetMotion().spin.y).toBe(0);
    expect(resetMotion().pose).toEqual(DEFAULT_POSE);
  });

  it("oscillates and orbits without leaving a usable camera range", () => {
    const oscillated = stepAnimation(
      resetMotion(),
      { ...DEFAULT_VIEW3D, mode: "oscillate", axis: "y" },
      0.2,
      0.8,
    );
    expect(Math.abs(oscillated.spin.y)).toBeGreaterThan(0);
    const orbited = stepAnimation(resetMotion(), { ...DEFAULT_VIEW3D, mode: "orbit" }, 0.4, 1.2);
    expect(orbited.pose.yaw).not.toBe(DEFAULT_POSE.yaw);
    expect(orbited.pose.pitch).toBeGreaterThan(-1.2);
    expect(orbited.pose.pitch).toBeLessThan(1.2);
  });

  it("lets the pointer drag and zoom the camera", () => {
    const dragged = applyDrag(resetMotion(), 40, -20);
    expect(dragged.pose.yaw).not.toBe(DEFAULT_POSE.yaw);
    expect(dragged.pose.pitch).toBeLessThan(DEFAULT_POSE.pitch);
    const zoomed = applyZoom(resetMotion(), -80);
    expect(zoomed.pose.zoom).toBeGreaterThan(DEFAULT_POSE.zoom);
  });
});
