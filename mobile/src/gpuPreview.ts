import type { Adjustments } from './shared/adjust';

/**
 * Cheap GPU approximation of the adjustments, used only while a slider is being dragged.
 * Everything here is a worklet, so it runs on the UI thread every frame with no JS involved.
 * The exact result (shared/adjust.js) replaces it as soon as the finger lifts.
 * Approximated: brightness, contrast, highlights/shadows, saturation, vibrance, fade, temperature, tint.
 * Not shown while dragging: sharpen and vignette.
 */
export function gpuFilter(a: Adjustments): string {
  'worklet';
  const ev = (a.exposure / 100) * 1.5;
  const brightness = Math.max(0, Math.pow(2, ev / 2.2) * (1 + 0.1 * (a.shadows / 100) + 0.06 * (a.highlights / 100)));
  const slope = a.contrast >= 0 ? 1 + (a.contrast / 100) * 1.1 : 1 + (a.contrast / 100) * 0.8;
  const contrast = Math.max(0, slope * (1 - 0.14 * (a.fade / 100)));
  const saturate = Math.max(0, (1 + a.saturation / 100) * (1 + 0.45 * (a.vibrance / 100)));
  return `brightness(${brightness.toFixed(3)}) contrast(${contrast.toFixed(3)}) saturate(${saturate.toFixed(3)})`;
}

/** Colour and opacity of the warm/cool overlay that stands in for the colour-temperature slider. */
export function temperatureOverlay(a: Adjustments): { color: string; opacity: number } {
  'worklet';
  const t = a.temperature / 100;
  return { color: t >= 0 ? 'rgb(255,150,40)' : 'rgb(50,120,255)', opacity: Math.abs(t) * 0.3 };
}

/** Same for the tint slider (positive = magenta, negative = green). */
export function tintOverlay(a: Adjustments): { color: string; opacity: number } {
  'worklet';
  const t = a.tint / 100;
  return { color: t >= 0 ? 'rgb(255,60,200)' : 'rgb(60,200,90)', opacity: Math.abs(t) * 0.2 };
}
