// SketchPhoto adjustments — pure pixel math on RGBA buffers (no DOM / React Native deps).
// Source of truth lives in /shared; scripts/sync-shared.sh copies it into mobile/ and desktop/.

/** Every slider. All range -100..100 unless `min` says otherwise; 0 means "untouched". */
export const ADJUSTMENTS = [
  { id: 'exposure', label: '밝기', group: 'light', min: -100, max: 100 },
  { id: 'contrast', label: '대비', group: 'light', min: -100, max: 100 },
  { id: 'highlights', label: '밝은 영역', group: 'light', min: -100, max: 100 },
  { id: 'shadows', label: '어두운 영역', group: 'light', min: -100, max: 100 },
  { id: 'temperature', label: '색온도', group: 'color', min: -100, max: 100 },
  { id: 'tint', label: '색조', group: 'color', min: -100, max: 100 },
  { id: 'saturation', label: '채도', group: 'color', min: -100, max: 100 },
  { id: 'vibrance', label: '생동감', group: 'color', min: -100, max: 100 },
  { id: 'fade', label: '페이드', group: 'effect', min: 0, max: 100 },
  { id: 'sharpen', label: '선명도', group: 'effect', min: 0, max: 100 },
  { id: 'vignette', label: '비네팅', group: 'effect', min: -100, max: 100 },
];

export const ADJUSTMENT_GROUPS = [
  { id: 'light', label: '빛' },
  { id: 'color', label: '색' },
  { id: 'effect', label: '효과' },
];

export function defaultAdjustments() {
  const a = {};
  for (const d of ADJUSTMENTS) a[d.id] = 0;
  return a;
}

/** Fills missing keys with 0 and clamps every value into its slider range. */
export function normalizeAdjustments(partial) {
  const a = defaultAdjustments();
  for (const d of ADJUSTMENTS) {
    const v = Number(partial && partial[d.id]);
    if (Number.isFinite(v)) a[d.id] = Math.min(d.max, Math.max(d.min, Math.round(v)));
  }
  return a;
}

export function isNeutral(adj) {
  return ADJUSTMENTS.every((d) => !(adj && adj[d.id]));
}

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** One 256-entry tone curve for brightness, contrast, highlights, shadows and fade (applied per channel). */
export function toneLut(adj) {
  const ev = (adj.exposure / 100) * 1.5;           // ±1.5 stops
  const gain = Math.pow(2, ev);
  const c = adj.contrast / 100;
  const k = c >= 0 ? 1 + c * 1.1 : 1 + c * 0.8;    // contrast slope around mid grey
  const sh = adj.shadows / 100;
  const hi = adj.highlights / 100;
  const fade = (adj.fade / 100) * 0.14;
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    let x = i / 255;
    x = clamp01(Math.pow(Math.pow(x, 2.2) * gain, 1 / 2.2));      // exposure in (approx.) linear light
    x = clamp01(0.5 + (x - 0.5) * k);                               // contrast
    x += sh * 0.3 * (1 - smoothstep(0, 0.5, x));                    // lift / deepen shadows
    x += hi * 0.3 * smoothstep(0.5, 1, x);                          // recover / boost highlights
    x = fade + x * (1 - fade);                                      // raise the black point
    lut[i] = Math.round(clamp01(x) * 255);
  }
  return lut;
}

/** 3x3 box blur of one RGBA buffer (alpha ignored). Used by sharpen. */
function boxBlur(src, w, h) {
  const out = new Uint8ClampedArray(src.length);
  const tmp = new Uint16Array(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const x0 = x > 0 ? x - 1 : 0, x1 = x < w - 1 ? x + 1 : w - 1;
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) tmp[o + c] = src[(y * w + x0) * 4 + c] + src[o + c] + src[(y * w + x1) * 4 + c];
    }
  }
  for (let y = 0; y < h; y++) {
    const y0 = y > 0 ? y - 1 : 0, y1 = y < h - 1 ? y + 1 : h - 1;
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = (tmp[(y0 * w + x) * 4 + c] + tmp[o + c] + tmp[(y1 * w + x) * 4 + c]) / 9;
      out[o + 3] = 255;
    }
  }
  return out;
}

/**
 * Applies the adjustments to `data` (RGBA, modified in place).
 * Order: white balance → tone curve → saturation/vibrance → sharpen → vignette.
 */
export function applyAdjustments(adjustments, data, w, h) {
  const adj = normalizeAdjustments(adjustments);
  if (isNeutral(adj)) return data;

  const t = adj.temperature / 100, tn = adj.tint / 100;
  const rGain = 1 + 0.28 * t, bGain = 1 - 0.28 * t, gGain = 1 - 0.16 * tn;
  const rbTint = 1 + 0.08 * tn;                 // magenta tint also nudges red/blue up a touch
  const wb = adj.temperature !== 0 || adj.tint !== 0;
  const toneOn = adj.exposure || adj.contrast || adj.shadows || adj.highlights || adj.fade;
  const lut = toneOn ? toneLut(adj) : null;
  const sat = 1 + adj.saturation / 100;
  const vib = adj.vibrance / 100;
  const colorOn = adj.saturation !== 0 || adj.vibrance !== 0;

  if (wb || lut || colorOn) {
    for (let i = 0; i < data.length; i += 4) {
      let r = data[i], g = data[i + 1], b = data[i + 2];
      if (wb) { r = clamp255(r * rGain * rbTint); g = clamp255(g * gGain); b = clamp255(b * bGain * rbTint); }
      if (lut) { r = lut[Math.round(r)]; g = lut[Math.round(g)]; b = lut[Math.round(b)]; }
      if (colorOn) {
        const y = 0.299 * r + 0.587 * g + 0.114 * b;
        let f = sat;
        if (vib !== 0) {
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          const s = mx === 0 ? 0 : (mx - mn) / mx;          // 0 = grey, 1 = fully saturated
          f *= 1 + vib * (1 - s) * (vib > 0 ? 1 : 0.6);       // boost dull colours more than vivid ones
        }
        r = clamp255(y + (r - y) * f); g = clamp255(y + (g - y) * f); b = clamp255(y + (b - y) * f);
      }
      data[i] = r; data[i + 1] = g; data[i + 2] = b;
    }
  }

  if (adj.sharpen > 0) {
    const blur = boxBlur(data, w, h);
    const amount = (adj.sharpen / 100) * 1.4;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = clamp255(data[i] + (data[i] - blur[i]) * amount);
      data[i + 1] = clamp255(data[i + 1] + (data[i + 1] - blur[i + 1]) * amount);
      data[i + 2] = clamp255(data[i + 2] + (data[i + 2] - blur[i + 2]) * amount);
    }
  }

  if (adj.vignette !== 0) {
    const v = adj.vignette / 100;
    const cx = (w - 1) / 2, cy = (h - 1) / 2;
    const norm = Math.hypot(cx, cy) || 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const d = Math.hypot(x - cx, y - cy) / norm;           // 0 centre … 1 corner
        const edge = smoothstep(0.3, 1.05, d);
        const m = v > 0 ? 1 - v * 0.85 * edge : 1 + -v * 0.6 * edge;
        const i = (y * w + x) * 4;
        if (v > 0) { data[i] *= m; data[i + 1] *= m; data[i + 2] *= m; }
        else { data[i] = clamp255(data[i] * m + 255 * (m - 1) * 0.5); data[i + 1] = clamp255(data[i + 1] * m + 255 * (m - 1) * 0.5); data[i + 2] = clamp255(data[i + 2] * m + 255 * (m - 1) * 0.5); }
      }
    }
  }
  return data;
}

/** 256-bin luminance histogram plus per-channel peaks, for the editor's histogram widget. */
export function histogram(data) {
  const r = new Uint32Array(256), g = new Uint32Array(256), b = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) { r[data[i]]++; g[data[i + 1]]++; b[data[i + 2]]++; }
  return { r, g, b };
}
