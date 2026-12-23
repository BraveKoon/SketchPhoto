import { unzipSync, inflateSync } from 'fflate';
import * as CFB from 'cfb';

/**
 * Pulls the pictures out of a Korean word-processor file so they can be edited like any photo.
 *  - .hwpx : a ZIP; pictures are in BinData/
 *  - .hwp  : OLE/CFB (HWP 5.x); pictures are in the BinData storage, raw-deflated when the file says so
 * Password-protected or DRM files are refused (we cannot read them).
 */
export interface DocImage { name: string; bytes: Uint8Array; mime: 'image/jpeg' | 'image/png' }

const KIND: Record<string, DocImage['mime']> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };
const extOf = (n: string) => (/\.([a-z0-9]+)$/i.exec(n)?.[1] ?? '').toLowerCase();
const baseOf = (n: string) => n.split('/').pop() ?? n;

export class DocError extends Error {}

export function isHwpName(name: string) { return /\.(hwp|hwpx)$/i.test(name); }

export function extractHwpx(data: Uint8Array): DocImage[] {
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(data, { filter: (f) => /^bindata\//i.test(f.name) }); }
  catch { throw new DocError('한글(HWPX) 파일을 열지 못했어요'); }
  const out: DocImage[] = [];
  for (const name of Object.keys(files).sort()) {
    const mime = KIND[extOf(name)];
    if (mime && files[name].length) out.push({ name: baseOf(name), bytes: files[name], mime });
  }
  return out;
}

export function extractHwp(data: Uint8Array): DocImage[] {
  let book: CFB.CFB$Container;
  try { book = CFB.read(data, { type: 'array' }); }
  catch { throw new DocError('한글(HWP) 파일을 열지 못했어요'); }
  const header = CFB.find(book, '/FileHeader');
  const content = header?.content as Uint8Array | undefined;
  if (!content || content.length < 40) throw new DocError('한글(HWP) 파일이 아니에요');
  const flags = content[36] | (content[37] << 8) | (content[38] << 16) | (content[39] << 24);
  if (flags & 0x2 || flags & 0x10) throw new DocError('암호가 걸린 한글 파일은 열 수 없어요');
  const compressed = !!(flags & 0x1);

  const out: DocImage[] = [];
  for (let i = 0; i < book.FileIndex.length; i++) {
    const entry = book.FileIndex[i];
    const path = book.FullPaths[i] ?? '';
    if (entry.type !== 2 || !/\/BinData\//i.test(path)) continue;
    const mime = KIND[extOf(entry.name)];
    if (!mime) continue;
    let bytes = Uint8Array.from(entry.content as ArrayLike<number>);
    if (compressed) { try { bytes = inflateSync(bytes); } catch { continue; } }
    if (bytes.length) out.push({ name: entry.name, bytes, mime });
  }
  return out;
}

export function extractDocImages(fileName: string, data: Uint8Array): DocImage[] {
  const list = /\.hwpx$/i.test(fileName) ? extractHwpx(data) : extractHwp(data);
  if (!list.length) throw new DocError('이 문서에는 꺼낼 수 있는 사진(JPG·PNG)이 없어요');
  return list;
}
