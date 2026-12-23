import { Directory, File, Paths } from 'expo-file-system';
import { normalizeAdjustments, type Adjustments } from './shared/adjust';
import { normalizeGeometry, type Geometry } from './shared/geometry';
import type { Photo } from './types';

/**
 * "Recently edited" list: the original photo is copied into the app's document folder (picker URIs live in a
 * cache that iOS may clear) and the edit (sliders + crop) is stored next to it, so a photo re-opens exactly
 * as it was left. Only the 24 most recent are kept.
 */
export interface Recent {
  id: string; name: string; file: string; width: number; height: number;
  adj: Adjustments; geom: Geometry; updatedAt: number;
}

const MAX = 24;
const dir = () => new Directory(Paths.document, 'recents');
const indexFile = () => new File(dir(), 'index.json');

export const recentUri = (r: Recent) => new File(dir(), r.file).uri;

export async function loadRecents(): Promise<Recent[]> {
  try {
    const f = indexFile();
    if (!f.exists) return [];
    const list = JSON.parse(await f.text()) as Recent[];
    return list
      .filter((r) => r && r.file && new File(dir(), r.file).exists)
      .map((r) => ({ ...r, adj: normalizeAdjustments(r.adj), geom: normalizeGeometry(r.geom) }));
  } catch { return []; }
}

export function recentToPhoto(r: Recent): Photo {
  return { id: r.id, uri: recentUri(r), width: r.width, height: r.height, name: r.name, adj: r.adj, geom: r.geom, undo: [], redo: [] };
}

let chain: Promise<unknown> = Promise.resolve();
/** Serialised so two quick saves never interleave their reads/writes of index.json. */
const queue = <T,>(fn: () => Promise<T>): Promise<T> => {
  const next = chain.then(fn, fn);
  chain = next.catch(() => {});
  return next;
};

const extOf = (uri: string) => (/\.(jpe?g|png|heic|webp)(\?|$)/i.exec(uri)?.[1] ?? 'jpg').toLowerCase();

/** Stores (or updates) these photos, newest first. Never throws: recents are a convenience. */
export function saveRecents(photos: Photo[]): Promise<Recent[]> {
  return queue(async () => {
    try {
      dir().create({ idempotent: true, intermediates: true });
      const old = await loadRecents();
      const byId = new Map(old.map((r) => [r.id, r]));
      const now = Date.now();
      const fresh: Recent[] = [];
      for (const [i, p] of photos.entries()) {
        let file = byId.get(p.id)?.file;
        if (!file) {
          file = `${p.id}.${extOf(p.uri)}`;
          new File(p.uri).copy(new File(dir(), file));
        }
        fresh.push({ id: p.id, name: p.name, file, width: p.width, height: p.height, adj: p.adj, geom: p.geom, updatedAt: now - i });
      }
      const ids = new Set(fresh.map((r) => r.id));
      const merged = [...fresh, ...old.filter((r) => !ids.has(r.id))].sort((a, b) => b.updatedAt - a.updatedAt);
      for (const r of merged.slice(MAX)) { try { new File(dir(), r.file).delete(); } catch { /* already gone */ } }
      const kept = merged.slice(0, MAX);
      const idx = indexFile();
      idx.create({ overwrite: true });
      idx.write(JSON.stringify(kept));
      return kept;
    } catch { return loadRecents(); }
  });
}

export function removeRecent(id: string): Promise<Recent[]> {
  return queue(async () => {
    const old = await loadRecents();
    const gone = old.find((r) => r.id === id);
    if (gone) { try { new File(dir(), gone.file).delete(); } catch { /* ignore */ } }
    const kept = old.filter((r) => r.id !== id);
    try { const idx = indexFile(); idx.create({ overwrite: true }); idx.write(JSON.stringify(kept)); } catch { /* ignore */ }
    return kept;
  });
}
