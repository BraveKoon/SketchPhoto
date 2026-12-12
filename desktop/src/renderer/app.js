import { ADJUSTMENTS, ADJUSTMENT_GROUPS, applyAdjustments, defaultAdjustments, histogram, isNeutral, normalizeAdjustments } from '../shared/adjust.js';
import { PRESETS, matchingPreset, presetValues } from '../shared/presets.js';
import { ASPECTS, defaultGeometry, normalizeGeometry, outputSize, rotatedSize } from '../shared/geometry.js';
import { FORMATS, QUALITIES, SIZES, batchFileNames, defaultName, safeBaseName } from '../shared/export.js';

const $ = (id) => document.getElementById(id);

const SRC_EDGE = 1600;      // decoded working copy kept in memory per photo
const PREVIEW_EDGE = 1100;  // what the big preview is computed at
const THUMB_EDGE = 160;
const PRESET_EDGE = 120;
const EXPORT_SIZES = [...SIZES, { id: 'full', label: '원본 크기', hint: '줄이지 않고 그대로', edge: 0 }];

/**
 * @typedef {{id:number,name:string,file:File,src:HTMLCanvasElement,width:number,height:number,
 *   adj:Record<string,number>,geom:{rotation:number,flipH:boolean,aspect:string},
 *   undo:any[],redo:any[],thumb:HTMLCanvasElement}} Photo
 */
const state = {
  /** @type {Photo[]} */ photos: [],
  cur: -1,
  nextId: 1,
  clip: null,
  comparing: false,
  tab: 'filters',
  exp: { scope: 'current', format: 'jpeg', quality: 'high', size: 'full' },
};
const cur = () => state.photos[state.cur];
const modalOpen = () => document.querySelector('dialog[open]') !== null;

function toast(msg) {
  const el = $('toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.hidden = true; }, 2600);
}
const formatSize = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

// ---------- geometry → canvas ----------
/** Rotates, flips, crops and resizes `source` (canvas or bitmap) into a new canvas no larger than maxEdge. */
function drawGeometry(source, geom, maxEdge, opaque = true) {
  const g = normalizeGeometry(geom);
  const sw = source.width, sh = source.height;
  const o = outputSize(sw, sh, g, maxEdge);
  const rs = rotatedSize(sw, sh, g.rotation);
  const s = o.width / o.crop.width;
  const c = document.createElement('canvas');
  c.width = o.width; c.height = o.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  if (opaque) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.translate(-o.crop.x * s, -o.crop.y * s);
  ctx.translate((rs.width * s) / 2, (rs.height * s) / 2);
  ctx.scale(g.flipH ? -1 : 1, 1);
  ctx.rotate((g.rotation * Math.PI) / 180);
  ctx.drawImage(source, (-sw * s) / 2, (-sh * s) / 2, sw * s, sh * s);
  return c;
}

const imageDataOf = (canvas) => canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);

/** Copy of base pixels with the adjustments applied. */
function adjusted(base, adj) {
  const out = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height);
  if (!isNeutral(adj)) applyAdjustments(adj, out.data, out.width, out.height);
  return out;
}

// ---------- preview ----------
let baseCache = { key: '', data: null };
function previewBase(p) {
  const key = `${p.id}|${p.geom.rotation}|${p.geom.flipH}|${p.geom.aspect}`;
  if (baseCache.key !== key) baseCache = { key, data: imageDataOf(drawGeometry(p.src, p.geom, PREVIEW_EDGE)) };
  return baseCache.data;
}

let rafId = 0;
function scheduleRender() {
  if (rafId) return;
  rafId = requestAnimationFrame(() => { rafId = 0; renderStage(); });
}

function renderStage() {
  const p = cur();
  if (!p) return;
  const base = previewBase(p);
  const out = state.comparing ? base : adjusted(base, p.adj);
  const canvas = $('canvas');
  if (canvas.width !== out.width || canvas.height !== out.height) { canvas.width = out.width; canvas.height = out.height; }
  canvas.getContext('2d').putImageData(out, 0, 0);
  $('badge').hidden = !state.comparing;
  drawHistogram(out.data);
}

function drawHistogram(data) {
  const c = $('histo');
  if (!c.offsetParent) return;                 // only when the 조정 tab is visible
  const { r, g, b } = histogram(data);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  let peak = 1;
  for (let i = 1; i < 255; i++) peak = Math.max(peak, r[i], g[i], b[i]);
  ctx.globalCompositeOperation = 'multiply';
  [[r, '#f08a8a'], [g, '#7fcf8f'], [b, '#80a8f0']].forEach(([h, color]) => {
    ctx.fillStyle = color;
    for (let i = 0; i < 256; i++) {
      const v = Math.min(1, h[i] / peak) * (c.height - 4);
      ctx.fillRect(i, c.height - v, 1, v);
    }
  });
  ctx.globalCompositeOperation = 'source-over';
}

// ---------- thumbnails (filmstrip + filter presets) ----------
const thumbTimers = new Map();
function refreshThumb(p, delay = 200) {
  clearTimeout(thumbTimers.get(p.id));
  thumbTimers.set(p.id, setTimeout(() => {
    const base = imageDataOf(drawGeometry(p.src, p.geom, THUMB_EDGE));
    const out = adjusted(base, p.adj);
    p.thumb.width = out.width; p.thumb.height = out.height;
    p.thumb.getContext('2d').putImageData(out, 0, 0);
  }, delay));
}

let presetKey = '';
function buildPresetThumbs() {
  const p = cur();
  if (!p) return;
  const key = `${p.id}|${p.geom.rotation}|${p.geom.flipH}|${p.geom.aspect}`;
  if (key === presetKey) return;
  presetKey = key;
  const base = imageDataOf(drawGeometry(p.src, p.geom, PRESET_EDGE));
  for (const pr of PRESETS) {
    const c = $('presets').querySelector(`[data-id="${pr.id}"] canvas`);
    const out = adjusted(base, presetValues(pr.id));
    c.width = out.width; c.height = out.height;
    c.getContext('2d').putImageData(out, 0, 0);
  }
}

// ---------- history ----------
const snap = (p) => ({ adj: { ...p.adj }, geom: { ...p.geom } });
const sameSnap = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function pushUndo(p, s) {
  p.undo.push(s); if (p.undo.length > 60) p.undo.shift();
  p.redo.length = 0;
  updateUndoButtons();
}
/** Runs `fn` on the current photo and records one undo step if anything changed. */
function mutate(fn) {
  const p = cur(); if (!p) return;
  const before = snap(p);
  fn(p);
  p.adj = normalizeAdjustments(p.adj); p.geom = normalizeGeometry(p.geom);
  if (!sameSnap(before, snap(p))) pushUndo(p, before);
  refreshAll();
}
function restore(p, s) { p.adj = { ...s.adj }; p.geom = { ...s.geom }; }
function undo() {
  const p = cur(); if (!p || !p.undo.length) return;
  p.redo.push(snap(p)); restore(p, p.undo.pop()); refreshAll();
}
function redo() {
  const p = cur(); if (!p || !p.redo.length) return;
  p.undo.push(snap(p)); restore(p, p.redo.pop()); refreshAll();
}
function updateUndoButtons() {
  const p = cur();
  $('btnUndo').disabled = !p || !p.undo.length;
  $('btnRedo').disabled = !p || !p.redo.length;
}

// ---------- UI refresh ----------
function refreshAll() {
  const p = cur();
  if (!p) return;
  scheduleRender();
  refreshControls();
  buildPresetThumbs();
  refreshThumb(p);
  updateUndoButtons();
  $('photoInfo').textContent = `${p.name} · ${p.width}×${p.height}px`;
}

function refreshControls() {
  const p = cur();
  const match = matchingPreset(p.adj);
  $('presets').querySelectorAll('.preset').forEach((el) => el.setAttribute('aria-checked', String(el.dataset.id === match)));
  for (const d of ADJUSTMENTS) syncSlider(d.id, p.adj[d.id]);
  $('aspects').querySelectorAll('.chip').forEach((el) => el.setAttribute('aria-checked', String(el.dataset.id === p.geom.aspect)));
  $('btnPaste').disabled = !state.clip;
}

function syncSlider(id, value) {
  const input = $('s-' + id); if (!input) return;
  input.value = value;
  const val = $('v-' + id);
  val.textContent = value > 0 && id !== 'fade' && id !== 'sharpen' ? `+${value}` : String(value);
  val.classList.toggle('on', value !== 0);
}

function renderFilmstrip() {
  const film = $('film');
  film.replaceChildren();
  state.photos.forEach((p, i) => {
    const b = document.createElement('button');
    b.className = 'thumb' + (i === state.cur ? ' sel' : '');
    b.setAttribute('aria-label', `${i + 1}번째 사진 ${p.name}`);
    b.title = p.name;
    b.appendChild(p.thumb);
    b.addEventListener('click', () => select(i));
    film.appendChild(b);
  });
  film.children[state.cur]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function select(i) {
  state.cur = i;
  state.comparing = false;
  renderFilmstrip();
  refreshAll();
}

function showWorkspace(has) {
  $('empty').hidden = has; $('workspace').hidden = !has; $('topActions').hidden = !has;
}

function setTab(tab) {
  state.tab = tab;
  document.querySelectorAll('.tab').forEach((t) => { const on = t.dataset.tab === tab; t.classList.toggle('on', on); t.setAttribute('aria-selected', String(on)); });
  for (const id of ['filters', 'adjust', 'crop']) $('pane-' + id).hidden = id !== tab;
  if (tab === 'adjust') scheduleRender();
}

// ---------- building the static controls ----------
function buildPresets() {
  const wrap = $('presets');
  for (const pr of PRESETS) {
    const b = document.createElement('button');
    b.className = 'preset'; b.dataset.id = pr.id; b.title = pr.hint;
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');
    b.append(document.createElement('canvas'));
    const s = document.createElement('span'); s.textContent = pr.label; b.append(s);
    b.addEventListener('click', () => mutate((p) => { p.adj = presetValues(pr.id); }));
    wrap.append(b);
  }
}

let sliderStart = null;
function buildSliders() {
  const root = $('sliders');
  for (const g of ADJUSTMENT_GROUPS) {
    const t = document.createElement('div'); t.className = 'group-title'; t.textContent = g.label; root.append(t);
    for (const d of ADJUSTMENTS.filter((a) => a.group === g.id)) {
      const row = document.createElement('div'); row.className = 'slider';
      const label = document.createElement('label'); label.htmlFor = 's-' + d.id; label.textContent = d.label;
      const val = document.createElement('span'); val.className = 'val'; val.id = 'v-' + d.id; val.title = '눌러서 0으로 되돌리기';
      const input = document.createElement('input');
      input.type = 'range'; input.id = 's-' + d.id; input.min = d.min; input.max = d.max; input.step = 1; input.value = 0;
      input.addEventListener('input', () => {
        const p = cur(); if (!p) return;
        if (!sliderStart) sliderStart = snap(p);
        p.adj[d.id] = Number(input.value);
        syncSlider(d.id, p.adj[d.id]);
        scheduleRender();
        refreshControlsLight();
      });
      input.addEventListener('change', () => {
        const p = cur();
        if (p && sliderStart && !sameSnap(sliderStart, snap(p))) pushUndo(p, sliderStart);
        sliderStart = null;
        if (p) { refreshThumb(p); }
      });
      input.addEventListener('dblclick', () => mutate((p) => { p.adj[d.id] = 0; }));
      val.addEventListener('click', () => mutate((p) => { p.adj[d.id] = 0; }));
      row.append(label, val, input);
      root.append(row);
    }
  }
}

/** While dragging we only refresh what is cheap: preset highlight and undo buttons. */
function refreshControlsLight() {
  const p = cur(); const match = matchingPreset(p.adj);
  $('presets').querySelectorAll('.preset').forEach((el) => el.setAttribute('aria-checked', String(el.dataset.id === match)));
  updateUndoButtons();
}

function buildAspects() {
  for (const a of ASPECTS) {
    const b = document.createElement('button');
    b.className = 'chip'; b.dataset.id = a.id; b.textContent = a.label;
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');
    b.addEventListener('click', () => mutate((p) => { p.geom.aspect = a.id; }));
    $('aspects').append(b);
  }
}

// ---------- adding / removing photos ----------
async function loadPhoto(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, SRC_EDGE / Math.max(bmp.width, bmp.height));
    const src = document.createElement('canvas');
    src.width = Math.max(1, Math.round(bmp.width * scale)); src.height = Math.max(1, Math.round(bmp.height * scale));
    const ctx = src.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, src.width, src.height);
    ctx.drawImage(bmp, 0, 0, src.width, src.height);
    return /** @type {Photo} */ ({
      id: state.nextId++, name: file.name, file, src, width: bmp.width, height: bmp.height,
      adj: defaultAdjustments(), geom: defaultGeometry(), undo: [], redo: [], thumb: document.createElement('canvas'),
    });
  } finally { bmp.close(); }
}

async function addFiles(fileList) {
  const files = [...fileList].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name));
  if (!files.length) { toast('사진 파일(JPG, PNG, WebP)만 추가할 수 있어요'); return; }
  const firstNew = state.photos.length;
  let failed = 0;
  for (const f of files) {
    try {
      const p = await loadPhoto(f);
      state.photos.push(p);
      refreshThumb(p, 0);
    } catch { failed++; }
  }
  if (failed) toast(`${failed}장은 열 수 없었어요 (iPhone의 HEIC 사진은 JPG로 바꿔 주세요)`);
  if (state.photos.length > firstNew) {
    showWorkspace(true);
    select(state.cur < 0 ? 0 : firstNew);
    if (!failed) toast(`${state.photos.length - firstNew}장을 불러왔어요`);
  }
}

function removeCurrent() {
  if (state.cur < 0) return;
  state.photos.splice(state.cur, 1);
  if (!state.photos.length) { state.cur = -1; showWorkspace(false); return; }
  state.cur = Math.min(state.cur, state.photos.length - 1);
  renderFilmstrip(); refreshAll();
  toast('사진을 목록에서 뺐어요 (원본 파일은 그대로예요)');
}

// ---------- export ----------
function seg(id, options, key, onPick) {
  const root = $(id); root.replaceChildren();
  for (const o of options) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = o.label; b.title = o.hint || '';
    b.className = state.exp[key] === o.id ? 'on' : '';
    b.addEventListener('click', () => { state.exp[key] = o.id; seg(id, options, key, onPick); onPick?.(); });
    root.append(b);
  }
}

function buildExportDialog() {
  const many = state.photos.length > 1;
  const scopes = [{ id: 'current', label: '이 사진' }, ...(many ? [{ id: 'all', label: `모든 사진 (${state.photos.length}장)` }] : [])];
  if (!many) state.exp.scope = 'current';
  seg('exScope', scopes, 'scope');
  seg('exFormat', FORMATS, 'format', () => { $('exQualityField').hidden = state.exp.format === 'png'; });
  seg('exQuality', QUALITIES, 'quality');
  seg('exSize', EXPORT_SIZES, 'size');
  $('exQualityField').hidden = state.exp.format === 'png';
  $('exName').value = safeBaseName(cur().name.replace(/\.[^.]+$/, '') ? `${cur().name.replace(/\.[^.]+$/, '')} 보정` : defaultName());
  $('exStatus').textContent = '';
}

/** Renders one photo at full quality (decodes the original file again, so the output is not limited by the preview). */
async function renderExport(p, { format, quality, edge }) {
  const fmt = FORMATS.find((f) => f.id === format);
  const bmp = await createImageBitmap(p.file, { imageOrientation: 'from-image' });
  try {
    const canvas = drawGeometry(bmp, p.geom, edge, format !== 'png');
    if (!isNeutral(p.adj)) {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      applyAdjustments(p.adj, img.data, img.width, img.height);
      ctx.putImageData(img, 0, 0);
    }
    const q = QUALITIES.find((x) => x.id === quality).value;
    const blob = await new Promise((res) => canvas.toBlob(res, fmt.mime, q));
    if (!blob) throw new Error('이미지를 만들지 못했어요');
    return new Uint8Array(await blob.arrayBuffer());
  } finally { bmp.close(); }
}

let exporting = false;
async function runExport() {
  if (exporting) return;
  const { scope, format, quality, size } = state.exp;
  const list = scope === 'all' ? state.photos : [cur()];
  const fmt = FORMATS.find((f) => f.id === format);
  const names = batchFileNames($('exName').value, list.length, fmt.ext);
  const edge = EXPORT_SIZES.find((s) => s.id === size).edge;
  exporting = true; $('exGo').disabled = true;
  try {
    const t = await window.sketchphoto.chooseTarget({ count: list.length, defaultName: $('exName').value, ext: fmt.ext });
    if (!t.ok) { $('exStatus').textContent = ''; return; }
    let last = null, total = 0;
    for (let i = 0; i < list.length; i++) {
      $('exStatus').textContent = `${i + 1} / ${list.length}장 만드는 중…`;
      await new Promise((r) => setTimeout(r, 0));          // let the status paint before the heavy step
      const bytes = await renderExport(list[i], { format, quality, edge });
      const res = await window.sketchphoto.writeFile({ name: names[i], bytes });
      last = res.path; total += res.size;
    }
    $('exportDialog').close();
    $('doneInfo').textContent = `${list.length}장 · ${formatSize(total)}`;
    $('doneReveal').onclick = () => window.sketchphoto.revealFile(last);
    $('doneDialog').showModal();
  } catch (e) {
    $('exStatus').textContent = `저장하지 못했어요. ${e && e.message ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : ''}`.trim();
  } finally { exporting = false; $('exGo').disabled = false; }
}

// ---------- wiring ----------
function bind() {
  buildPresets(); buildSliders(); buildAspects();
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => setTab(t.dataset.tab)));

  const pick = () => $('fileInput').click();
  $('btnPick').addEventListener('click', pick);
  $('btnAdd').addEventListener('click', pick);
  $('fileInput').addEventListener('change', async (e) => { const f = [...e.target.files]; e.target.value = ''; await addFiles(f); });

  $('btnUndo').addEventListener('click', undo);
  $('btnRedo').addEventListener('click', redo);
  $('btnReset').addEventListener('click', () => mutate((p) => { p.adj = defaultAdjustments(); p.geom = defaultGeometry(); }));
  $('btnRotL').addEventListener('click', () => mutate((p) => { p.geom.rotation = (p.geom.rotation + 270) % 360; }));
  $('btnRotR').addEventListener('click', () => mutate((p) => { p.geom.rotation = (p.geom.rotation + 90) % 360; }));
  $('btnFlip').addEventListener('click', () => mutate((p) => { p.geom.flipH = !p.geom.flipH; }));
  $('btnRemove').addEventListener('click', removeCurrent);

  $('btnCopy').addEventListener('click', () => { const p = cur(); if (!p) return; state.clip = { ...p.adj }; $('btnPaste').disabled = false; toast('보정값을 복사했어요'); });
  $('btnPaste').addEventListener('click', () => { if (!state.clip) return; mutate((p) => { p.adj = { ...state.clip }; }); toast('붙여넣었어요'); });
  $('btnAll').addEventListener('click', () => {
    const p = cur(); if (!p) return;
    let n = 0;
    for (const other of state.photos) {
      if (other === p) continue;
      const before = snap(other);
      other.adj = { ...p.adj };
      if (!sameSnap(before, snap(other))) { pushUndo(other, before); n++; }
      refreshThumb(other, 0);
    }
    toast(n ? `다른 사진 ${n}장에도 같은 보정을 적용했어요` : '적용할 다른 사진이 없어요');
  });

  const cmp = $('btnCompare');
  const hold = (on) => { if (state.comparing === on || !cur()) return; state.comparing = on; cmp.classList.toggle('holding', on); scheduleRender(); };
  cmp.addEventListener('pointerdown', () => hold(true));
  window.addEventListener('pointerup', () => hold(false));
  cmp.addEventListener('pointerleave', () => hold(false));

  $('btnExport').addEventListener('click', () => { if (!cur()) return; buildExportDialog(); $('exportDialog').showModal(); });
  $('exCancel').addEventListener('click', () => { if (!exporting) $('exportDialog').close(); });
  $('exGo').addEventListener('click', runExport);
  $('doneClose').addEventListener('click', () => $('doneDialog').close());

  window.addEventListener('keydown', (e) => {
    if (modalOpen() || !cur()) return;
    const typing = e.target instanceof HTMLInputElement && e.target.type !== 'range';
    if (typing) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? redo : undo)(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    else if (e.key === '\\') hold(true);
    else if (!(e.target instanceof HTMLInputElement) && e.key === 'ArrowLeft' && state.cur > 0) select(state.cur - 1);
    else if (!(e.target instanceof HTMLInputElement) && e.key === 'ArrowRight' && state.cur < state.photos.length - 1) select(state.cur + 1);
  });
  window.addEventListener('keyup', (e) => { if (e.key === '\\') hold(false); });

  // drag & drop images anywhere
  const zone = $('dropzone');
  const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  window.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); zone.classList.add('over'); } });
  window.addEventListener('dragleave', (e) => { if (e.target === document.documentElement || e.relatedTarget === null) zone.classList.remove('over'); });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); zone.classList.remove('over');
    addFiles(e.dataTransfer.files);
  });
}

bind();
