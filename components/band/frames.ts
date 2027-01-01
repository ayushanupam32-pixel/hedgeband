/** Where the camera stands in each scene. Shared by the live 3D and the script that makes the still pictures. */
export type View = "hero" | "peak";
type Triple = [number, number, number];
export interface Frame {
  /** Size of the still picture this scene was composed in */
  width: number; height: number;
  /** Same meaning as object-fit */
  fit: "cover" | "contain";
  fov: number; from: Triple; to: Triple;
  /** Which part stays when the picture is cropped. Same meaning as object-position. */
  anchor: [number, number];
  /** Moves the whole picture sideways and down, as a share of its size */
  shift: [number, number];
}

/** Narrow screens get their own composition, with its own still. Keep in step with the media queries in globals.css. */
export const TALL: Record<View, string> = {
  hero: "(max-aspect-ratio: 65/100)",
  peak: "(max-aspect-ratio: 85/100), (max-width: 767px)",
};

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);

export function frames(view: View, tall: boolean, ratio: number, p: number): Frame {
  if (view === "hero") {
    const k = ease(Math.min(Math.max(p, 0), 1));
    const x = -5.06; // where the ball starts, at 7.8 shares
    return tall
      ? { width: 390, height: 844, fit: "cover", fov: 34, from: [x - 5.2 + 1.5 * k, 4.6, 8.6], to: [x + 0.35 + 1.5 * k, 0.45, 0], anchor: [0.5, 0], shift: [0.07, mix(-0.175, -0.08, k)] }
      : { width: 1440, height: 900, fit: "cover", fov: mix(23, 21.6, k), from: [x - 5.2 + 0.7 * k, 4.6, 8.6], to: [x + 0.35 + 0.9 * k, 0.45, 0], anchor: [ratio < 1 ? 0.8 : 1, 0.35], shift: [mix(0.21, 0.12, k), mix(-0.11, -0.04, k)] };
  }
  return tall
    ? { width: 390, height: 690, fit: "contain", fov: 33.6, from: [-23.8, 10.9, 0], to: [2.95, 0.2, 0], anchor: [0.5, 0.5], shift: [0, 0] }
    : { width: 1440, height: 900, fit: "contain", fov: 24.9, from: [-3.2, 10.4, 24.5], to: [1.05, 1.1, 0], anchor: [0.5, 0.5], shift: [-0.021, -0.07] };
}
