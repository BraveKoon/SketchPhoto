import { useCallback, useEffect, useRef, useState } from 'react';
import { ADJUSTMENTS, type Adjustments } from './shared/adjust';
import { PRESETS, presetValues } from './shared/presets';
import { downscale, decodeJpeg, PREVIEW_EDGE, previewUri, renderGeometry, tick, type Pixels } from './imaging';
import type { Photo } from './types';

/** Stable key for a set of adjustments (independent of property order). */
export const adjKeyOf = (a: Adjustments) => ADJUSTMENTS.map((d) => a[d.id]).join(',');

/**
 * Live preview for the photo being edited. The photo's geometry (rotate / flip / crop) is rendered once at
 * preview size; every slider change then runs the shared pixel maths on that small copy, so what you see
 * is the same code that produces the final file. Updates are coalesced: while one is being computed, only
 * the newest request is kept.
 */
export function usePreview(photo: Photo | undefined) {
  const [uri, setUri] = useState<string | null>(null);
  const [baseUri, setBaseUri] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [uriKey, setUriKey] = useState('');                 // adjustments the shown `uri` was computed from
  const [baseSize, setBaseSize] = useState<{ width: number; height: number } | null>(null);
  const base = useRef<Pixels | null>(null);
  const interactive = useRef(false);
  const adj = useRef<Adjustments | null>(null);
  const busy = useRef(false);
  const dirty = useRef(false);
  const alive = useRef(true);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  adj.current = photo ? photo.adj : null;

  const run = useCallback(async () => {
    if (busy.current) { dirty.current = true; return; }
    busy.current = true;
    try {
      do {
        dirty.current = false;
        await tick();
        if (!base.current || !adj.current || !alive.current) break;
        if (interactive.current) break;                 // the GPU preview covers dragging; the exact one runs after
        const used = adjKeyOf(adj.current);
        const next = previewUri(base.current, adj.current);
        if (alive.current) { setUri(next); setUriKey(used); }
      } while (dirty.current);
    } finally { busy.current = false; }
  }, []);

  const geomKey = photo ? `${photo.id}|${photo.geom.rotation}|${photo.geom.flipH}|${photo.geom.aspect}` : '';
  useEffect(() => {
    if (!photo) { base.current = null; setUri(null); setBaseUri(null); return; }
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const r = await renderGeometry(photo, photo.geom, PREVIEW_EDGE, 0.85);
        if (cancelled) return;
        base.current = decodeJpeg(r.base64);
        setBaseSize({ width: base.current.width, height: base.current.height });
        setBaseUri(`data:image/jpeg;base64,${r.base64}`);
        run();
        // filter thumbnails: tiny, so all of them are cheap
        const small = downscale(base.current, 110);
        const out: Record<string, string> = {};
        for (const p of PRESETS) {
          await tick();
          if (cancelled) return;
          out[p.id] = previewUri(small, presetValues(p.id), 0.8);
        }
        if (!cancelled) setThumbs(out);
      } catch { /* leave the previous preview in place */ }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geomKey]);

  const adjKey = photo ? adjKeyOf(photo.adj) : '';
  useEffect(() => { if (base.current) run(); }, [adjKey, run]);

  /** While true the exact preview is paused (a slider is being dragged); setting it back to false renders it. */
  const setInteractive = useCallback((on: boolean) => {
    interactive.current = on;
    if (!on) run();
  }, [run]);

  return { uri, uriKey, baseUri, baseSize, thumbs, loading, setInteractive };
}
