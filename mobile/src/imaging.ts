import { FlipType, ImageManipulator } from 'expo-image-manipulator';
import type { ImageRef } from 'expo-image-manipulator';
import { toByteArray as decodeBase64, fromByteArray as encodeBase64 } from 'base64-js';
import * as jpeg from 'jpeg-js';
import { applyAdjustments, isNeutral, type Adjustments } from './shared/adjust';
import { cropRect, normalizeGeometry, rotatedSize, type Geometry } from './shared/geometry';
import type { Photo } from './types';

export interface Pixels { data: Uint8Array; width: number; height: number }

export const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** Longest edge of the live preview. The exported photo is always rendered from the original. */
export const PREVIEW_EDGE = 720;
/** Smaller preview used only while a slider is being dragged (about 2.5x fewer pixels to process). */
export const LITE_EDGE = 450;

/**
 * Rotates, flips, crops and resizes the original (same order as desktop: rotate → flip → crop → resize)
 * and returns it as JPEG base64. `edge` = longest edge limit (0 = keep size). Never upscales.
 */
export async function renderGeometry(
  photo: Pick<Photo, 'uri' | 'width' | 'height'>,
  geometry: Geometry,
  edge: number,
  compress: number,
): Promise<{ base64: string; width: number; height: number }> {
  const g = normalizeGeometry(geometry);
  const rs = rotatedSize(photo.width, photo.height, g.rotation);
  const cropGuess = cropRect(rs.width, rs.height, g.aspect);
  const longestGuess = Math.max(cropGuess.width, cropGuess.height);
  // Resize first (cheaper) so that, after cropping, the longest edge lands on `edge`.
  const target = edge && longestGuess > edge ? Math.round(edge * (Math.max(rs.width, rs.height) / longestGuess)) : 0;
  const resizeTo = target && target < Math.max(rs.width, rs.height)
    ? (rs.width >= rs.height ? { width: target } : { height: target })
    : null;

  const ctx = ImageManipulator.manipulate(photo.uri);
  if (g.rotation) ctx.rotate(g.rotation);
  if (g.flipH) ctx.flip(FlipType.Horizontal);
  if (resizeTo) ctx.resize(resizeTo);

  let ref: ImageRef | null = null;
  if (g.aspect !== 'original') {
    // Crop from the *real* size of the transformed image, not the size the picker reported.
    ref = await ctx.renderAsync();
    const c = cropRect(ref.width, ref.height, g.aspect);
    const out = await ImageManipulator.manipulate(ref)
      .crop({ originX: c.x, originY: c.y, width: c.width, height: c.height })
      .renderAsync();
    ref = out;
  } else {
    ref = await ctx.renderAsync();
  }
  const res = await ref.saveAsync({ format: 'jpeg' as never, compress, base64: true });
  return { base64: res.base64 ?? '', width: res.width, height: res.height };
}

export function decodeJpeg(base64: string): Pixels {
  const raw = jpeg.decode(decodeBase64(base64), { useTArray: true, formatAsRGBA: true });
  return { data: raw.data as unknown as Uint8Array, width: raw.width, height: raw.height };
}

export function encodeJpeg(px: Pixels, quality01: number): Uint8Array {
  return new Uint8Array(jpeg.encode({ data: px.data, width: px.width, height: px.height }, Math.round(quality01 * 100)).data);
}

export const toDataUri = (bytes: Uint8Array) => `data:image/jpeg;base64,${encodeBase64(bytes)}`;

/** Applies adjustments to a copy of `base` and returns a JPEG data URI for display. */
export function previewUri(base: Pixels, adj: Adjustments, quality01 = 0.82): string {
  const data = new Uint8Array(base.data);
  if (!isNeutral(adj)) applyAdjustments(adj, data, base.width, base.height);
  return toDataUri(encodeJpeg({ data, width: base.width, height: base.height }, quality01));
}

/** Nearest-neighbour downscale — plenty for 100px filter thumbnails. */
export function downscale(src: Pixels, edge: number): Pixels {
  const s = Math.min(1, edge / Math.max(src.width, src.height));
  const w = Math.max(1, Math.round(src.width * s)), h = Math.max(1, Math.round(src.height * s));
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(src.height - 1, Math.floor(y / s));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(src.width - 1, Math.floor(x / s));
      const si = (sy * src.width + sx) * 4, di = (y * w + x) * 4;
      out[di] = src.data[si]; out[di + 1] = src.data[si + 1]; out[di + 2] = src.data[si + 2]; out[di + 3] = 255;
    }
  }
  return { data: out, width: w, height: h };
}

/** Renders one photo for export: geometry from the original file, then adjustments, as JPEG bytes. */
export async function renderForExport(photo: Photo, edge: number, quality01: number): Promise<Uint8Array> {
  if (isNeutral(photo.adj)) {
    const r = await renderGeometry(photo, photo.geom, edge, quality01);
    return decodeBase64(r.base64);
  }
  const r = await renderGeometry(photo, photo.geom, edge, 1);   // near-lossless intermediate, filtered below
  const px = decodeJpeg(r.base64);
  await tick();
  applyAdjustments(photo.adj, px.data, px.width, px.height);
  return encodeJpeg(px, quality01);
}
