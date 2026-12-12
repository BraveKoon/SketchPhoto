import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADJUSTMENTS, applyAdjustments, defaultAdjustments, histogram, isNeutral, normalizeAdjustments, toneLut,
} from '../src/shared/adjust.js';
import { PRESETS, matchingPreset, presetValues } from '../src/shared/presets.js';
import { ASPECTS, cropRect, defaultGeometry, isDefaultGeometry, normalizeGeometry, outputSize, rotatedSize } from '../src/shared/geometry.js';
import { batchFileNames, defaultName, safeBaseName, safeFileName } from '../src/shared/export.js';

/** Solid-colour RGBA image. */
function solid(r, g, b, w = 8, h = 8) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < d.length; i += 4) { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; }
  return { d, w, h };
}
const px = (d, i = 0) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
const adj = (patch) => ({ ...defaultAdjustments(), ...patch });

test('defaults are neutral and untouched pixels stay identical', () => {
  assert.ok(isNeutral(defaultAdjustments()));
  const { d, w, h } = solid(120, 80, 200);
  const before = Uint8ClampedArray.from(d);
  applyAdjustments(defaultAdjustments(), d, w, h);
  assert.deepEqual(d, before);
});

test('normalizeAdjustments fills, rounds and clamps', () => {
  const n = normalizeAdjustments({ exposure: 250, fade: -40, sharpen: 12.6, junk: 5 });
  assert.equal(n.exposure, 100);
  assert.equal(n.fade, 0);            // fade is 0..100
  assert.equal(n.sharpen, 13);
  assert.equal(n.contrast, 0);
  assert.equal('junk' in n, false);
  assert.equal(Object.keys(n).length, ADJUSTMENTS.length);
});

test('brightness: + brightens, − darkens, black and white stay put', () => {
  const up = solid(100, 100, 100), down = solid(100, 100, 100);
  applyAdjustments(adj({ exposure: 60 }), up.d, up.w, up.h);
  applyAdjustments(adj({ exposure: -60 }), down.d, down.w, down.h);
  assert.ok(px(up.d)[0] > 100 && px(down.d)[0] < 100);
  const lut = toneLut(adj({ exposure: 80 }));
  assert.equal(lut[0], 0);
});

test('contrast spreads tones around mid grey', () => {
  const lut = toneLut(adj({ contrast: 70 }));
  assert.ok(lut[60] < 60 && lut[200] > 200);
  const flat = toneLut(adj({ contrast: -70 }));
  assert.ok(flat[60] > 60 && flat[200] < 200);
});

test('every tone curve is monotonic (no tonal inversions)', () => {
  for (const id of ['exposure', 'contrast', 'highlights', 'shadows', 'fade']) {
    for (const v of [-100, -50, 50, 100]) {
      if (id === 'fade' && v < 0) continue;
      const lut = toneLut(adj({ [id]: v }));
      for (let i = 1; i < 256; i++) assert.ok(lut[i] >= lut[i - 1], `${id}=${v} dips at ${i}`);
    }
  }
});

test('shadows lifts darks but barely touches highlights; highlights does the reverse', () => {
  const s = toneLut(adj({ shadows: 100 }));
  assert.ok(s[40] - 40 > 20);
  assert.ok(Math.abs(s[240] - 240) <= 2);
  const h = toneLut(adj({ highlights: -100 }));
  assert.ok(220 - h[220] > 12);
  assert.ok(Math.abs(h[30] - 30) <= 2);
});

test('temperature: warm adds red / removes blue, cool does the opposite', () => {
  const warm = solid(128, 128, 128), cool = solid(128, 128, 128);
  applyAdjustments(adj({ temperature: 80 }), warm.d, warm.w, warm.h);
  applyAdjustments(adj({ temperature: -80 }), cool.d, cool.w, cool.h);
  const [wr, , wb] = px(warm.d), [cr, , cb] = px(cool.d);
  assert.ok(wr > 128 && wb < 128);
  assert.ok(cr < 128 && cb > 128);
});

test('tint: positive tint (magenta) lowers green', () => {
  const m = solid(128, 128, 128);
  applyAdjustments(adj({ tint: 80 }), m.d, m.w, m.h);
  assert.ok(px(m.d)[1] < 128);
});

test('saturation −100 gives grey, +100 moves channels apart', () => {
  const g = solid(200, 80, 40);
  applyAdjustments(adj({ saturation: -100 }), g.d, g.w, g.h);
  const [r, gr, b] = px(g.d);
  assert.ok(Math.abs(r - gr) <= 1 && Math.abs(gr - b) <= 1);
  const v = solid(150, 110, 100);
  applyAdjustments(adj({ saturation: 100 }), v.d, v.w, v.h);
  assert.ok(px(v.d)[0] - px(v.d)[2] > 50);
});

test('vibrance boosts dull colours more than vivid ones', () => {
  const dull = solid(140, 120, 110), vivid = solid(250, 40, 20);
  const spread = (c) => Math.max(...c) - Math.min(...c);
  const dBefore = spread(px(dull.d)), vBefore = spread(px(vivid.d));
  applyAdjustments(adj({ vibrance: 100 }), dull.d, dull.w, dull.h);
  applyAdjustments(adj({ vibrance: 100 }), vivid.d, vivid.w, vivid.h);
  assert.ok(spread(px(dull.d)) / dBefore > spread(px(vivid.d)) / vBefore);
});

test('fade raises pure black; clamping keeps values in 0..255', () => {
  const k = solid(0, 0, 0);
  applyAdjustments(adj({ fade: 100 }), k.d, k.w, k.h);
  assert.ok(px(k.d)[0] > 20);
  const x = solid(250, 250, 250);
  applyAdjustments(adj({ exposure: 100, contrast: 100, saturation: 100, sharpen: 100 }), x.d, x.w, x.h);
  assert.ok(x.d.every((v) => v >= 0 && v <= 255));
});

test('sharpen increases local contrast at an edge; flat areas stay flat', () => {
  const w = 16, h = 8, d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = x < 8 ? 90 : 170; d[i + 3] = 255; }
  applyAdjustments(adj({ sharpen: 100 }), d, w, h);
  assert.ok(d[(4 * w + 7) * 4] < 90, 'dark side of the edge gets darker');
  assert.ok(d[(4 * w + 8) * 4] > 170, 'bright side gets brighter');
  assert.equal(d[(4 * w + 2) * 4], 90, 'flat area unchanged');
});

test('vignette darkens corners but not the centre; negative vignette lightens corners', () => {
  const dark = solid(150, 150, 150, 41, 41);
  applyAdjustments(adj({ vignette: 100 }), dark.d, dark.w, dark.h);
  const centre = px(dark.d, 20 * 41 + 20)[0], corner = px(dark.d, 0)[0];
  assert.equal(centre, 150);
  assert.ok(corner < 90);
  const light = solid(150, 150, 150, 41, 41);
  applyAdjustments(adj({ vignette: -100 }), light.d, light.w, light.h);
  assert.ok(px(light.d, 0)[0] > 150);
});

test('alpha channel is never modified', () => {
  const { d, w, h } = solid(100, 100, 100);
  d[3] = 77;
  applyAdjustments(adj({ exposure: 50, vignette: 50, sharpen: 50, saturation: 20 }), d, w, h);
  assert.equal(d[3], 77);
});

test('histogram counts every pixel per channel', () => {
  const { d, w, h } = solid(10, 20, 30);
  const hg = histogram(d);
  assert.equal(hg.r[10], w * h); assert.equal(hg.g[20], w * h); assert.equal(hg.b[30], w * h);
});

test('presets: unique ids, valid values, original is neutral, lookup round-trips', () => {
  const ids = PRESETS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(isNeutral(presetValues('original')));
  for (const p of PRESETS) {
    for (const [k, v] of Object.entries(p.values)) {
      const def = ADJUSTMENTS.find((a) => a.id === k);
      assert.ok(def, `${p.id}: unknown adjustment ${k}`);
      assert.ok(v >= def.min && v <= def.max, `${p.id}.${k} out of range`);
    }
    assert.equal(matchingPreset(presetValues(p.id)), p.id);
  }
  assert.equal(matchingPreset({ ...presetValues('warm'), exposure: 99 }), null);
  assert.ok(!isNeutral(presetValues('auto')));
});

test('mono presets really produce grey output', () => {
  const c = solid(220, 90, 40);
  applyAdjustments(presetValues('mono'), c.d, c.w, c.h);
  const [r, g, b] = px(c.d);
  assert.ok(Math.abs(r - g) <= 1 && Math.abs(g - b) <= 1);
});

test('geometry: normalise, rotated size, crop rects', () => {
  assert.ok(isDefaultGeometry(defaultGeometry()));
  assert.deepEqual(normalizeGeometry({ rotation: 450, aspect: 'nope' }), { rotation: 90, flipH: false, aspect: 'original' });
  assert.deepEqual(normalizeGeometry({ rotation: -90 }).rotation, 270);
  assert.deepEqual(rotatedSize(400, 300, 90), { width: 300, height: 400 });
  assert.deepEqual(cropRect(400, 300, 'original'), { x: 0, y: 0, width: 400, height: 300 });
  assert.deepEqual(cropRect(400, 300, '1:1'), { x: 50, y: 0, width: 300, height: 300 });
  const wide = cropRect(400, 400, '16:9');
  assert.equal(wide.width, 400); assert.equal(wide.height, 225); assert.equal(wide.y, 87);
  for (const a of ASPECTS) {
    const r = cropRect(4032, 3024, a.id);
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= 4032 && r.y + r.height <= 3024);
    if (a.ratio) assert.ok(Math.abs(r.width / r.height - a.ratio) < 0.01, a.id);
  }
});

test('outputSize combines rotation, crop and the longest-edge limit', () => {
  assert.deepEqual(outputSize(4000, 3000, defaultGeometry(), 0), { width: 4000, height: 3000, crop: { x: 0, y: 0, width: 4000, height: 3000 } });
  const o = outputSize(4000, 3000, { rotation: 90 }, 2000);
  assert.equal(o.width, 1500); assert.equal(o.height, 2000);
  const sq = outputSize(4000, 3000, { aspect: '1:1' }, 1080);
  assert.equal(sq.width, 1080); assert.equal(sq.height, 1080);
  assert.equal(outputSize(800, 600, defaultGeometry(), 4096).width, 800, 'never upscales');
});

test('file names are safe, keep unicode, and number batches', () => {
  assert.equal(safeBaseName('여행: 제주/바다?.JPG'), '여행 제주바다');
  assert.equal(safeFileName('a.png', 'png'), 'a.png');
  assert.match(safeBaseName('   '), /^사진 \d{4}-\d{2}-\d{2} \d{2}-\d{2}$/);
  assert.match(defaultName(new Date(2026, 11, 5, 9, 7)), /^사진 2026-12-05 09-07$/);
  assert.deepEqual(batchFileNames('휴가', 1), ['휴가.jpg']);
  assert.deepEqual(batchFileNames('휴가', 3, 'png'), ['휴가-1.png', '휴가-2.png', '휴가-3.png']);
  assert.equal(batchFileNames('x', 12)[0], 'x-01.jpg');
});
