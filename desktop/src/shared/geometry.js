// SketchPhoto geometry — rotate / flip / aspect-ratio crop maths shared by iOS and desktop.
// Order of operations everywhere: rotate → flip → crop → resize → adjustments.

export const ASPECTS = [
  { id: 'original', label: '원본', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:5', label: '4:5', ratio: 4 / 5 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
  { id: '2:3', label: '2:3', ratio: 2 / 3 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '3:2', label: '3:2', ratio: 3 / 2 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
];

export function defaultGeometry() {
  return { rotation: 0, flipH: false, aspect: 'original' };
}

export function normalizeGeometry(g) {
  const rotation = ((Math.round((Number(g && g.rotation) || 0) / 90) * 90) % 360 + 360) % 360;
  const aspect = ASPECTS.some((a) => a.id === (g && g.aspect)) ? g.aspect : 'original';
  return { rotation, flipH: !!(g && g.flipH), aspect };
}

export function isDefaultGeometry(g) {
  const n = normalizeGeometry(g);
  return n.rotation === 0 && !n.flipH && n.aspect === 'original';
}

/** Size of the picture after rotation (90° steps swap width and height). */
export function rotatedSize(width, height, rotation) {
  return rotation % 180 === 0 ? { width, height } : { width: height, height: width };
}

/** Largest centred rectangle of the wanted aspect ratio inside a (rotated) image. */
export function cropRect(width, height, aspectId) {
  const a = ASPECTS.find((x) => x.id === aspectId);
  if (!a || !a.ratio) return { x: 0, y: 0, width, height };
  let w = width, h = Math.round(width / a.ratio);
  if (h > height) { h = height; w = Math.round(height * a.ratio); }
  w = Math.max(1, Math.min(width, w)); h = Math.max(1, Math.min(height, h));
  return { x: Math.floor((width - w) / 2), y: Math.floor((height - h) / 2), width: w, height: h };
}

/** Final pixel size after geometry and a longest-edge limit (`maxEdge` 0 / null = keep full size). */
export function outputSize(srcWidth, srcHeight, geometry, maxEdge) {
  const g = normalizeGeometry(geometry);
  const rs = rotatedSize(srcWidth, srcHeight, g.rotation);
  const c = cropRect(rs.width, rs.height, g.aspect);
  const longest = Math.max(c.width, c.height);
  if (!maxEdge || longest <= maxEdge) return { width: c.width, height: c.height, crop: c };
  const s = maxEdge / longest;
  return { width: Math.max(1, Math.round(c.width * s)), height: Math.max(1, Math.round(c.height * s)), crop: c };
}
