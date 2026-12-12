import { useCallback, useEffect, useRef, useState } from 'react';
import type { Adjustments } from './shared/adjust';
import { PRESETS, presetValues } from './shared/presets';
import { downscale, decodeJpeg, LITE_EDGE, PREVIEW_EDGE, previewUri, renderGeometry, tick, type Pixels } from './imaging';
import type { Photo } from './types';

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
  const base = useRef<Pixels | null>(null);
  const lite = useRef<Pixels | null>(null);       // smaller copy used while a slider is being dragged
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
        const useLite = interactive.current && lite.current;
        const next = useLite ? previewUri(lite.current as Pixels, adj.current, 0.7) : previewUri(base.current, adj.current);
        if (alive.current) setUri(next);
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
        lite.current = downscale(base.current, LITE_EDGE);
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

  const adjKey = photo ? JSON.stringify(photo.adj) : '';
  useEffect(() => { if (base.current) run(); }, [adjKey, run]);

  /** While true, previews are computed on a smaller copy; setting it back to false re-renders at full size. */
  const setInteractive = useCallback((on: boolean) => {
    interactive.current = on;
    if (!on) run();
  }, [run]);

  return { uri, baseUri, thumbs, loading, setInteractive };
}
