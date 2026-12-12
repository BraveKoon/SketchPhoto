// SketchPhoto export options and file naming — shared by iOS and desktop.

/** Longest-edge choices. `edge: 0` keeps the full resolution (desktop only; iOS caps at 4096). */
export const SIZES = [
  { id: 'small', label: '작게', hint: '긴 변 1080px · SNS용', edge: 1080 },
  { id: 'medium', label: '보통', hint: '긴 변 2048px', edge: 2048 },
  { id: 'large', label: '크게', hint: '긴 변 3072px', edge: 3072 },
  { id: 'max', label: '최대', hint: '긴 변 4096px', edge: 4096 },
];

export const QUALITIES = [
  { id: 'good', label: '보통', value: 0.82 },
  { id: 'high', label: '선명', value: 0.92 },
  { id: 'best', label: '최고', value: 0.98 },
];

export const FORMATS = [
  { id: 'jpeg', label: 'JPG', ext: 'jpg', mime: 'image/jpeg' },
  { id: 'png', label: 'PNG', ext: 'png', mime: 'image/png' },
  { id: 'webp', label: 'WebP', ext: 'webp', mime: 'image/webp' },
];

const pad = (n) => String(n).padStart(2, '0');

/** "사진 2026-12-11 14-05" — default base name for an export. */
export function defaultName(date = new Date()) {
  return `사진 ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}-${pad(date.getMinutes())}`;
}

/** Strips characters that are illegal in file names and any image extension the user typed. */
export function safeBaseName(name) {
  const cleaned = String(name || '')
    .replace(/\.(jpe?g|png|webp)$/i, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 80)
    .trim();
  return cleaned || defaultName();
}

export function safeFileName(name, ext = 'jpg') {
  return `${safeBaseName(name)}.${ext}`;
}

/** File names for a batch: one photo keeps the name, several get -1, -2, … */
export function batchFileNames(baseName, count, ext = 'jpg') {
  const base = safeBaseName(baseName);
  if (count <= 1) return [`${base}.${ext}`];
  const width = String(count).length;
  return Array.from({ length: count }, (_, i) => `${base}-${String(i + 1).padStart(width, '0')}.${ext}`);
}
