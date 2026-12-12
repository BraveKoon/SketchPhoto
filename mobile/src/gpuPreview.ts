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
 *   + orange/blue, overlay           → colour temperature           (backgroundColor, opacity)
 *   + magenta/green, overlay         → tint                         (backgroundColor, opacity)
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
  warmColor: string;
  warmOpacity: number;
  tintColor: string;
  tintOpacity: number;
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

  const t = a.temperature / 100;
  const tn = a.tint / 100;
  return {
    dupOpacity: dup,
    multiplyColor: gray(gain < 1 ? gain : 1),
    screenColor: gray(screen),
    flattenOpacity: Math.max(0, -c) * 0.5,
    desatOpacity: Math.min(1, Math.max(0, -sat)),
    warmColor: t >= 0 ? 'rgb(255,150,40)' : 'rgb(50,120,255)',
    warmOpacity: Math.abs(t) * 0.3,
    tintColor: tn >= 0 ? 'rgb(255,60,200)' : 'rgb(60,200,90)',
    tintOpacity: Math.abs(tn) * 0.2,
  };
}
