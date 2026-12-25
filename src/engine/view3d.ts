export type RotationMode = "spin" | "oscillate" | "orbit";
export type RotationAxis = "x" | "y" | "z";
export type RotationDirection = 1 | -1;

export interface View3DOptions {
  autoRotate: boolean;
  mode: RotationMode;
  speed: number;
  direction: RotationDirection;
  axis: RotationAxis;
  depth: number;
}

export interface ViewPose {
  yaw: number;
  pitch: number;
  zoom: number;
}

export interface MeshSpin {
  x: number;
  y: number;
  z: number;
}

export interface SceneMotion {
  pose: ViewPose;
  spin: MeshSpin;
}

export const DEFAULT_VIEW3D: View3DOptions = {
  autoRotate: true,
  mode: "spin",
  speed: 0.38,
  direction: 1,
  axis: "y",
  depth: 5.4,
};

export const DEFAULT_POSE: ViewPose = {
  yaw: 0.7,
  pitch: 0.34,
  zoom: 1,
};

export const DEFAULT_SPIN: MeshSpin = { x: 0, y: 0, z: 0 };

export const MIN_PITCH = -1.15;
export const MAX_PITCH = 1.15;
export const MIN_ZOOM = 0.45;
export const MAX_ZOOM = 2.8;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function wrapAngle(angle: number): number {
  const tau = Math.PI * 2;
  let next = angle % tau;
  if (next > Math.PI) next -= tau;
  if (next < -Math.PI) next += tau;
  return next;
}

export function resetMotion(): SceneMotion {
  return { pose: { ...DEFAULT_POSE }, spin: { ...DEFAULT_SPIN } };
}

export function applyDrag(motion: SceneMotion, dx: number, dy: number): SceneMotion {
  return {
    ...motion,
    pose: {
      ...motion.pose,
      yaw: wrapAngle(motion.pose.yaw + dx * 0.008),
      pitch: clamp(motion.pose.pitch + dy * 0.008, MIN_PITCH, MAX_PITCH),
    },
  };
}

export function applyZoom(motion: SceneMotion, delta: number): SceneMotion {
  const factor = delta > 0 ? 0.92 : 1.08;
  return {
    ...motion,
    pose: {
      ...motion.pose,
      zoom: clamp(motion.pose.zoom * factor, MIN_ZOOM, MAX_ZOOM),
    },
  };
}

export function stepAnimation(
  motion: SceneMotion,
  options: View3DOptions,
  dt: number,
  elapsed: number,
): SceneMotion {
  if (!options.autoRotate || dt <= 0) return motion;
  const speed = clamp(options.speed, 0.05, 3);
  const dir = options.direction;
  const step = speed * dt * dir;

  if (options.mode === "oscillate") {
    const wave = Math.sin(elapsed * speed * 1.35) * 0.72 * dir;
    if (options.axis === "x") return { ...motion, spin: { ...DEFAULT_SPIN, x: wave } };
    if (options.axis === "z") return { ...motion, spin: { ...DEFAULT_SPIN, z: wave } };
    return { ...motion, spin: { ...DEFAULT_SPIN, y: wave } };
  }

  if (options.mode === "orbit") {
    return {
      pose: {
        ...motion.pose,
        yaw: wrapAngle(motion.pose.yaw + step),
        pitch: clamp(DEFAULT_POSE.pitch + Math.sin(elapsed * speed * 0.85) * 0.38, MIN_PITCH, MAX_PITCH),
      },
      spin: motion.spin,
    };
  }

  if (options.axis === "x") {
    return { ...motion, spin: { ...motion.spin, x: wrapAngle(motion.spin.x + step) } };
  }
  if (options.axis === "z") {
    return { ...motion, spin: { ...motion.spin, z: wrapAngle(motion.spin.z + step) } };
  }
  return { ...motion, spin: { ...motion.spin, y: wrapAngle(motion.spin.y + step) } };
}

export function cameraOffset(pose: ViewPose, radius: number): { x: number; y: number; z: number } {
  const distance = radius / clamp(pose.zoom, MIN_ZOOM, MAX_ZOOM);
  const cosPitch = Math.cos(pose.pitch);
  return {
    x: distance * Math.sin(pose.yaw) * cosPitch,
    y: distance * Math.sin(pose.pitch),
    z: distance * Math.cos(pose.yaw) * cosPitch,
  };
}
