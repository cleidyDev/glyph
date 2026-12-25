import { describe, expect, it } from "vitest";
import { convertImage, createRaster, DEFAULT_OPTIONS } from "./index";
import { buildReliefMesh, cellReliefHeight, fitCameraRadius, isOccupied } from "./relief";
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

describe("relief mesh", () => {
  it("raises brighter occupied cells above darker ones", () => {
    expect(cellReliefHeight(0.9, 3, true)).toBeGreaterThan(cellReliefHeight(0.2, 3, true));
    expect(cellReliefHeight(0.9, 3, false)).toBe(0);
    expect(cellReliefHeight(0.5, 6, true)).toBeGreaterThan(cellReliefHeight(0.5, 2, true));
  });

  it("builds a solid volume only for occupied glyph cells", () => {
    const grid = convertImage(portraitLike, { ...DEFAULT_OPTIONS, style: "binary", columns: 28 });
    const mesh = buildReliefMesh(grid, 3.4);
    const occupied = grid.cells.filter((cell) => isOccupied(cell)).length;
    expect(mesh.occupied).toBe(occupied);
    expect(mesh.occupied).toBeGreaterThan(20);
    expect(mesh.occupied).toBeLessThan(grid.cells.length);
    expect(mesh.topIndexCount).toBe(occupied * 6);
    expect(mesh.indices.length).toBeGreaterThan(mesh.topIndexCount);
    expect(mesh.maxHeight).toBeGreaterThan(1);
    expect(mesh.positions.length).toBeGreaterThan(occupied * 12);
  });

  it("changes the sculpture height when relief depth changes", () => {
    const grid = convertImage(portraitLike, { ...DEFAULT_OPTIONS, style: "ascii", columns: 20 });
    const shallow = buildReliefMesh(grid, 1.2);
    const deep = buildReliefMesh(grid, 5.5);
    expect(deep.maxHeight).toBeGreaterThan(shallow.maxHeight);
  });

  it("fits the camera far enough to frame the whole sculpture", () => {
    const grid = convertImage(portraitLike, { ...DEFAULT_OPTIONS, style: "binary", columns: 28 });
    const mesh = buildReliefMesh(grid, 5.4);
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
