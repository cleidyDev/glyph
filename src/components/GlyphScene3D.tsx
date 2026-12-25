import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react";
import * as THREE from "three";
import { parseHex, renderGrid, type GlyphGrid } from "../engine";
import { buildReliefMesh, fitCameraRadius, type ReliefMeshData } from "../engine/relief";
import {
  applyDrag,
  applyZoom,
  cameraOffset,
  resetMotion,
  stepAnimation,
  type SceneMotion,
  type View3DOptions,
} from "../engine/view3d";

export interface GlyphScene3DHandle {
  exportPng: (scale: number) => Promise<Blob>;
}

interface GlyphScene3DProps {
  grid: GlyphGrid | null;
  view: View3DOptions;
}

interface SceneRuntime {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  mesh: THREE.Mesh | null;
  surfaceMaterial: THREE.MeshStandardMaterial;
  texture: THREE.CanvasTexture | null;
  radius: number;
  meshSize: ReliefMeshData | null;
  motion: SceneMotion;
  dragging: boolean;
  lastX: number;
  lastY: number;
  elapsed: number;
  frame: number;
  view: View3DOptions;
}

function paintTexture(grid: GlyphGrid): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível");
  const fontSize = 36;
  const fontWeight = grid.options.style === "binary" ? 700 : 500;
  ctx.font = `${fontWeight} ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
  const cellWidth = Math.max(1, ctx.measureText("0").width);
  canvas.width = Math.max(1, Math.ceil(grid.columns * cellWidth));
  canvas.height = Math.max(1, Math.ceil(grid.rows * fontSize));
  renderGrid(ctx, grid, fontSize);

  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const bg = parseHex(grid.options.background);
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.columns; col += 1) {
      const cell = grid.cells[row * grid.columns + col];
      if (!cell || cell.char === " ") continue;
      const x0 = Math.floor(col * cellWidth);
      const y0 = Math.floor(row * fontSize);
      const x1 = Math.min(canvas.width, Math.ceil((col + 1) * cellWidth));
      const y1 = Math.min(canvas.height, Math.ceil((row + 1) * fontSize));
      const fillR = Math.round(bg.r * 0.55 + cell.fg.r * 0.2);
      const fillG = Math.round(bg.g * 0.55 + cell.fg.g * 0.2);
      const fillB = Math.round(bg.b * 0.55 + cell.fg.b * 0.2);
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const i = (y * canvas.width + x) * 4;
          const dr = Math.abs((image.data[i] ?? 0) - bg.r);
          const dg = Math.abs((image.data[i + 1] ?? 0) - bg.g);
          const db = Math.abs((image.data[i + 2] ?? 0) - bg.b);
          if (dr + dg + db < 28) {
            image.data[i] = fillR;
            image.data[i + 1] = fillG;
            image.data[i + 2] = fillB;
          }
        }
      }
    }
  }
  ctx.putImageData(image, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function disposeMesh(runtime: SceneRuntime) {
  if (runtime.mesh) {
    runtime.scene.remove(runtime.mesh);
    runtime.mesh.geometry.dispose();
    runtime.mesh = null;
  }
  if (runtime.texture) {
    runtime.texture.dispose();
    runtime.texture = null;
  }
}

function rebuildMesh(runtime: SceneRuntime, grid: GlyphGrid, depth: number) {
  disposeMesh(runtime);
  const data = buildReliefMesh(grid, depth);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(data.normals, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(data.uvs, 2));
  geometry.setAttribute("color", new THREE.BufferAttribute(data.colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geometry.computeBoundingSphere();

  runtime.texture = paintTexture(grid);
  runtime.surfaceMaterial.map = runtime.texture;
  runtime.surfaceMaterial.emissiveMap = runtime.texture;
  runtime.surfaceMaterial.needsUpdate = true;

  const mesh = new THREE.Mesh(geometry, runtime.surfaceMaterial);
  mesh.rotation.set(runtime.motion.spin.x, runtime.motion.spin.y, runtime.motion.spin.z);
  runtime.mesh = mesh;
  runtime.meshSize = data;
  runtime.radius = Math.max(8, fitCameraRadius(data, runtime.camera.fov, runtime.camera.aspect));
  runtime.scene.add(mesh);

  const bg = parseHex(grid.options.background);
  runtime.scene.background = new THREE.Color(bg.r / 255, bg.g / 255, bg.b / 255);
}

function placeCamera(runtime: SceneRuntime) {
  const offset = cameraOffset(runtime.motion.pose, runtime.radius);
  runtime.camera.position.set(offset.x, offset.y, offset.z);
  runtime.camera.up.set(0, 1, 0);
  runtime.camera.lookAt(0, 0, 0);
  runtime.camera.updateProjectionMatrix();
}

export const GlyphScene3D = forwardRef<GlyphScene3DHandle, GlyphScene3DProps>(function GlyphScene3D(
  { grid, view },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runtimeRef = useRef<SceneRuntime | null>(null);
  const viewRef = useRef(view);

  useImperativeHandle(ref, () => ({
    async exportPng(scale: number) {
      const runtime = runtimeRef.current;
      const host = hostRef.current;
      if (!runtime || !host) throw new Error("Cena 3D indisponível");
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      const previousRatio = runtime.renderer.getPixelRatio();
      runtime.renderer.setPixelRatio(Math.max(1, scale));
      runtime.renderer.setSize(width, height, false);
      runtime.renderer.render(runtime.scene, runtime.camera);
      const blob = await new Promise<Blob | null>((resolve) =>
        runtime.renderer.domElement.toBlob(resolve, "image/png"),
      );
      runtime.renderer.setPixelRatio(previousRatio);
      runtime.renderer.setSize(width, height, false);
      runtime.renderer.render(runtime.scene, runtime.camera);
      if (!blob) throw new Error("Falha ao exportar PNG");
      return blob;
    },
  }));

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
    scene.add(new THREE.AmbientLight(0xffffff, 0.16));
    scene.add(new THREE.HemisphereLight(0xf4f7ff, 0x120c0c, 0.28));
    const key = new THREE.DirectionalLight(0xffffff, 1.85);
    key.position.set(-4.5, 6.5, 11);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xc5dcff, 0.48);
    fill.position.set(9, -2, 6);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 0.62);
    rim.position.set(2, 3, -10);
    scene.add(rim);
    const highlight = new THREE.PointLight(0xffffff, 18, 80, 1.6);
    highlight.position.set(-3.2, 3.4, 14);
    scene.add(highlight);

    const runtime: SceneRuntime = {
      renderer,
      scene,
      camera,
      mesh: null,
      surfaceMaterial: new THREE.MeshStandardMaterial({
        roughness: 0.38,
        metalness: 0.08,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.1,
      }),
      texture: null,
      radius: 18,
      meshSize: null,
      motion: resetMotion(),
      dragging: false,
      lastX: 0,
      lastY: 0,
      elapsed: 0,
      frame: 0,
      view: viewRef.current,
    };
    runtimeRef.current = runtime;

    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (runtime.meshSize) {
        runtime.radius = Math.max(8, fitCameraRadius(runtime.meshSize, camera.fov, camera.aspect));
      }
    };
    resize();

    const observer = new ResizeObserver(resize);
    observer.observe(host);

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      runtime.elapsed += dt;
      if (!runtime.dragging) {
        runtime.motion = stepAnimation(runtime.motion, runtime.view, dt, runtime.elapsed);
      }
      if (runtime.mesh) {
        runtime.mesh.rotation.set(runtime.motion.spin.x, runtime.motion.spin.y, runtime.motion.spin.z);
      }
      placeCamera(runtime);
      renderer.render(scene, camera);
      canvas.dataset.yaw = runtime.motion.pose.yaw.toFixed(3);
      canvas.dataset.pitch = runtime.motion.pose.pitch.toFixed(3);
      canvas.dataset.spinY = runtime.motion.spin.y.toFixed(3);
      runtime.frame = requestAnimationFrame(tick);
    };
    runtime.frame = requestAnimationFrame(tick);

    const onReset = () => {
      runtime.motion = resetMotion();
      runtime.elapsed = 0;
    };
    canvas.addEventListener("glyph-reset-view", onReset);

    return () => {
      cancelAnimationFrame(runtime.frame);
      observer.disconnect();
      canvas.removeEventListener("glyph-reset-view", onReset);
      disposeMesh(runtime);
      runtime.surfaceMaterial.dispose();
      renderer.dispose();
      runtimeRef.current = null;
    };
  }, []);

  useEffect(() => {
    viewRef.current = view;
    const runtime = runtimeRef.current;
    if (runtime) runtime.view = view;
  }, [view]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime || !grid) return;
    let cancelled = false;
    const draw = () => {
      if (cancelled || runtimeRef.current !== runtime) return;
      rebuildMesh(runtime, grid, view.depth);
    };
    if (document.fonts?.ready) {
      void document.fonts.ready.then(draw);
    } else {
      draw();
    }
    return () => {
      cancelled = true;
    };
  }, [grid, view.depth]);

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    runtime.dragging = true;
    runtime.lastX = event.clientX;
    runtime.lastY = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const runtime = runtimeRef.current;
    if (!runtime?.dragging) return;
    const dx = event.clientX - runtime.lastX;
    const dy = event.clientY - runtime.lastY;
    runtime.lastX = event.clientX;
    runtime.lastY = event.clientY;
    runtime.motion = applyDrag(runtime.motion, dx, dy);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    runtime.dragging = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      const runtime = runtimeRef.current;
      if (!runtime) return;
      event.preventDefault();
      runtime.motion = applyZoom(runtime.motion, event.deltaY);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <div ref={hostRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        data-canvas="preview"
        data-view="3d"
        className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
    </div>
  );
});
