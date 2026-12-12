import type { Adjustments } from './shared/adjust';

/**
 * GPU stand-in for the exact preview while a slider is being dragged.
 *
 * Why not a `filter` style: Reanimated only writes a short list of props (opacity, backgroundColor,
 * transform, …) straight to the native view on the UI thread. Anything else (filter, width, left…) goes
 * through a Fabric shadow-tree commit on every frame. So the stand-in is built ONLY from layers whose
 * animated props are `opacity` / `backgroundColor`, composited by static blend modes:
 *
 *   base photo
 *   + copy of the photo, soft-light  → more contrast / saturation   (opacity)
 *   + gray, multiply                 → darker                       (backgroundColor)
 *   + gray, screen                   → brighter, faded blacks       (backgroundColor)
 *   + mid gray, normal               → less contrast                (opacity)
 *   + gray, saturation               → less saturation              (opacity)
 *   white balance = multiply by gains/max, then colour-dodge by 1-1/max, i.e. exactly x·gain per channel
 *   (same gains as shared/adjust.js), placed right above the base photo so it comes first like the exact path
 *
 * All functions are worklets (UI thread). The exact result (shared/adjust.js) replaces this when the finger lifts.
 * Sharpen and vignette are not shown while dragging.
 */
export interface GpuLayers {
  dupOpacity: number;
  multiplyColor: string;
  screenColor: string;
  flattenOpacity: number;
  desatOpacity: number;
  wbMulColor: string;   // multiply by (r,g,b gains / max gain)
  wbDodgeColor: string; // colour-dodge by 1-1/max gain, restoring the brightness lost above
}

const gray = (x: number) => {
  'worklet';
  const v = Math.round(255 * Math.min(1, Math.max(0, x)));
  return `rgb(${v},${v},${v})`;
};

export function gpuLayers(a: Adjustments): GpuLayers {
  'worklet';
  const ev = (a.exposure / 100) * 1.5;
  const gain = Math.max(0.05, Math.pow(2, ev / 2.2) * (1 + 0.1 * (a.shadows / 100) + 0.06 * (a.highlights / 100)));
  const lift = gain > 1 ? Math.min(1, gain - 1) : 0;                       // screen amount
  const fade = 0.14 * (a.fade / 100);
  const screen = 1 - (1 - lift) * (1 - fade);

  const c = a.contrast / 100;
  const sat = a.saturation / 100 + 0.45 * (a.vibrance / 100);
  const dup = Math.min(1, Math.max(0, c) * 0.9 + Math.max(0, sat) * 0.7);

  // Same gains as applyAdjustments: positive temperature = warmer (red up, blue down).
  const t = a.temperature / 100;
  const tn = a.tint / 100;
  const rbTint = 1 + 0.08 * tn;
  const rg = (1 + 0.28 * t) * rbTint, gg = 1 - 0.16 * tn, bg = (1 - 0.28 * t) * rbTint;
  const m = Math.max(rg, gg, bg, 1);
  const ch = (x: number) => Math.round(255 * Math.min(1, Math.max(0, x / m)));
  return {
    dupOpacity: dup,
    multiplyColor: gray(gain < 1 ? gain : 1),
    screenColor: gray(screen),
    flattenOpacity: Math.max(0, -c) * 0.5,
    desatOpacity: Math.min(1, Math.max(0, -sat)),
    wbMulColor: `rgb(${ch(rg)},${ch(gg)},${ch(bg)})`,
    wbDodgeColor: gray(1 - 1 / m),
  };
}
