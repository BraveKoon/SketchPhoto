// SketchPhoto filter presets — a preset is just a set of adjustment values (see adjust.js).
import { normalizeAdjustments } from './adjust.js';

/** @type {ReadonlyArray<{id: string, label: string, hint: string, values: Record<string, number>}>} */
export const PRESETS = [
  { id: 'original', label: '원본', hint: '손대지 않은 그대로', values: {} },
  { id: 'auto', label: '자동 보정', hint: '밝고 또렷하게', values: { exposure: 12, contrast: 14, shadows: 22, highlights: -14, vibrance: 22, sharpen: 25 } },
  { id: 'vivid', label: '선명한 색', hint: '색을 확 살려요', values: { contrast: 18, saturation: 28, vibrance: 28, sharpen: 30 } },
  { id: 'warm', label: '따뜻한 오후', hint: '노을빛 색감', values: { temperature: 38, tint: 6, exposure: 6, contrast: 8, vibrance: 14, vignette: 14 } },
  { id: 'cool', label: '차가운 아침', hint: '맑고 시원한 느낌', values: { temperature: -34, tint: -4, exposure: 4, contrast: 6, saturation: -6 } },
  { id: 'film', label: '필름', hint: '부드러운 필름 사진', values: { contrast: -8, fade: 38, temperature: 12, saturation: -14, vignette: 22 } },
  { id: 'cinema', label: '시네마', hint: '영화 같은 분위기', values: { contrast: 24, shadows: -12, temperature: -10, tint: 8, saturation: -10, vibrance: 14, vignette: 38 } },
  { id: 'soft', label: '몽글몽글', hint: '밝고 포근하게', values: { exposure: 16, contrast: -18, highlights: -10, shadows: 18, saturation: -8, fade: 22, temperature: 8 } },
  { id: 'mono', label: '흑백', hint: '깔끔한 흑백', values: { saturation: -100, contrast: 16, sharpen: 20 } },
  { id: 'noir', label: '진한 흑백', hint: '대비 강한 흑백', values: { saturation: -100, contrast: 52, shadows: -22, highlights: 8, vignette: 40, sharpen: 30 } },
  { id: 'vintage', label: '빛바랜 추억', hint: '오래된 사진 느낌', values: { temperature: 26, tint: 10, saturation: -24, contrast: -6, fade: 52, vignette: 34 } },
];

export function presetValues(id) {
  const p = PRESETS.find((x) => x.id === id);
  return normalizeAdjustments(p ? p.values : {});
}

/** Returns the id of the preset whose values equal `adjustments`, or null (the user has tweaked it). */
export function matchingPreset(adjustments) {
  const a = normalizeAdjustments(adjustments);
  for (const p of PRESETS) {
    const v = normalizeAdjustments(p.values);
    if (Object.keys(v).every((k) => v[k] === a[k])) return p.id;
  }
  return null;
}
