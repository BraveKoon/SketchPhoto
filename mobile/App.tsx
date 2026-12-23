import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { File } from 'expo-file-system';
import { pickDocumentPhotos, pickPhotos, saveToCache, saveToPhotos, shareFile } from './src/files';
import { renderForExport, tick } from './src/imaging';
import { loadRecents, recentToPhoto, removeRecent, saveRecents, type Recent } from './src/recents';
import { EditScreen, type EditActions, type Tab } from './src/screens/EditScreen';
import { ExportSheet, type ExportResult } from './src/screens/ExportSheet';
import { FilesScreen } from './src/screens/FilesScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { SearchScreen } from './src/screens/SearchScreen';
import { ToolsScreen } from './src/screens/ToolsScreen';
import { TabBar, type Section } from './src/components/TabBar';
import type { Tool } from './src/tools';
import { defaultAdjustments, normalizeAdjustments, type Adjustments } from './src/shared/adjust';
import { batchFileNames, QUALITIES, SIZES } from './src/shared/export';
import { defaultGeometry, normalizeGeometry } from './src/shared/geometry';
import { presetValues } from './src/shared/presets';
import { colors } from './src/theme';
import type { EditState, ExportSettings, Photo } from './src/types';

const sameEdit = (a: EditState, b: EditState) => JSON.stringify(a) === JSON.stringify(b);
const editOf = (p: Photo): EditState => ({ adj: p.adj, geom: p.geom });

/** Applies a change and records one undo step if something actually changed. */
function withEdit(p: Photo, patch: Partial<EditState>): Photo {
  const next: EditState = {
    adj: normalizeAdjustments(patch.adj ?? p.adj),
    geom: normalizeGeometry(patch.geom ?? p.geom),
  };
  if (sameEdit(next, editOf(p))) return p;
  return { ...p, ...next, undo: [...p.undo.slice(-59), editOf(p)], redo: [] };
}

export default function App() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [index, setIndex] = useState(0);
  const [clip, setClip] = useState<Adjustments | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [section, setSection] = useState<Section>('home');
  const [startTab, setStartTab] = useState<Tab>('filters');
  const [recents, setRecents] = useState<Recent[]>([]);
  const files = useRef<File[]>([]);
  const dragStart = useRef<EditState | null>(null);

  const update = useCallback((fn: (p: Photo) => Photo, at?: number) => {
    setPhotos((ps) => ps.map((p, i) => (i === (at ?? index) ? fn(p) : p)));
  }, [index]);

  const pick = useCallback(async (tab?: Tab) => {
    const added = await pickPhotos();
    if (!added.length) return;
    setStartTab(tab ?? 'filters');
    setPhotos((ps) => {
      setIndex(ps.length);            // jump to the first newly added photo
      return [...ps, ...added];
    });
  }, []);

  useEffect(() => { loadRecents().then(setRecents); }, []);

  // Keep the "recently edited" list in step with the photos being edited (debounced, after the edit settles).
  useEffect(() => {
    if (!photos.length) return;
    const t = setTimeout(() => { saveRecents(photos).then(setRecents); }, 800);
    return () => clearTimeout(t);
  }, [photos]);

  const openRecent = useCallback((r: Recent) => { setPhotos([recentToPhoto(r)]); setIndex(0); }, []);
  const forgetRecent = useCallback((id: string) => { removeRecent(id).then(setRecents); }, []);

  const pickDoc = useCallback(async () => {
    try {
      const added = await pickDocumentPhotos();
      if (!added.length) return;
      setPhotos((ps) => { setIndex(ps.length); return [...ps, ...added]; });
    } catch (e) {
      Alert.alert('한글 문서를 열 수 없어요', e instanceof Error && e.message ? e.message : '다시 시도해 주세요.');
    }
  }, []);

  const openTool = useCallback((t: Tool) => { if (t.doc) pickDoc(); else pick(t.tab); }, [pick, pickDoc]);

  const reset = () => { setPhotos([]); setIndex(0); setResult(null); setSheetOpen(false); files.current = []; };

  const actions: EditActions = {
    onPreset: (id) => update((p) => withEdit(p, { adj: presetValues(id) })),
    onAdjust: (id, value) => update((p) => ({ ...p, adj: { ...p.adj, [id]: value } })),
    onAdjustStart: () => { const p = photos[index]; if (p && !dragStart.current) dragStart.current = editOf(p); },
    onAdjustEnd: () => {
      const start = dragStart.current; dragStart.current = null;
      if (!start) return;
      update((p) => (sameEdit(start, editOf(p)) ? p : { ...p, undo: [...p.undo.slice(-59), start], redo: [] }));
    },
    onReset: (id) => update((p) => withEdit(p, { adj: { ...p.adj, [id]: 0 } })),
    onAspect: (aspect) => update((p) => withEdit(p, { geom: { ...p.geom, aspect } })),
    onRotate: (d) => update((p) => withEdit(p, { geom: { ...p.geom, rotation: ((p.geom.rotation + d + 360) % 360) as 0 | 90 | 180 | 270 } })),
    onFlip: () => update((p) => withEdit(p, { geom: { ...p.geom, flipH: !p.geom.flipH } })),
    onUndo: () => update((p) => {
      const prev = p.undo[p.undo.length - 1];
      return prev ? { ...p, ...prev, undo: p.undo.slice(0, -1), redo: [...p.redo, editOf(p)] } : p;
    }),
    onRedo: () => update((p) => {
      const next = p.redo[p.redo.length - 1];
      return next ? { ...p, ...next, redo: p.redo.slice(0, -1), undo: [...p.undo, editOf(p)] } : p;
    }),
    onCopy: () => { const p = photos[index]; if (p) { setClip({ ...p.adj }); Alert.alert('복사했어요', '다른 사진에서 "붙여넣기"를 누르세요.'); } },
    onPaste: () => { if (clip) update((p) => withEdit(p, { adj: clip })); },
    onApplyAll: () => {
      const src = photos[index]; if (!src) return;
      setPhotos((ps) => ps.map((p) => (p.id === src.id ? p : withEdit(p, { adj: src.adj }))));
      Alert.alert('적용했어요', `다른 사진 ${photos.length - 1}장에도 같은 보정을 적용했어요.`);
    },
    onRestore: () => update((p) => withEdit(p, { adj: defaultAdjustments(), geom: defaultGeometry() })),
    onRemove: () => {
      const next = photos.filter((_, i) => i !== index);
      if (!next.length) return reset();
      setPhotos(next); setIndex(Math.min(index, next.length - 1));
    },
    onExport: () => { setResult(null); setError(null); setNotice(null); setSheetOpen(true); },
    onBack: () => Alert.alert('처음으로 돌아갈까요?', `보정 중인 사진 ${photos.length}장의 작업이 사라져요.`, [
      { text: '계속 편집', style: 'cancel' },
      { text: '나가기', style: 'destructive', onPress: reset },
    ]),
    onAdd: () => pick(),
    onIndex: setIndex,
  };

  const create = async (s: ExportSettings) => {
    const list = s.scope === 'all' ? photos : [photos[index]];
    const edge = SIZES.find((x) => x.id === s.size)?.edge ?? 3072;
    const q = QUALITIES.find((x) => x.id === s.quality)?.value ?? 0.92;
    const names = batchFileNames(s.name, list.length, 'jpg');
    setError(null); setNotice(null); setProgress({ done: 0, total: list.length });
    try {
      const out: File[] = []; let total = 0;
      for (let i = 0; i < list.length; i++) {
        setProgress({ done: i, total: list.length });
        await tick();
        const bytes = await renderForExport(list[i], edge, q);
        out.push(saveToCache(names[i], bytes)); total += bytes.length;
      }
      files.current = out;
      setResult({ count: out.length, size: total });
    } catch (e) {
      setError(`사진을 만들지 못했어요. ${e instanceof Error ? e.message : ''}`.trim());
    } finally { setProgress(null); }
  };

  return (
    <GestureHandlerRootView style={styles.root}>
    <SafeAreaProvider>
      <View style={styles.root}>
        <StatusBar style="dark" />
        {!photos.length ? (
          <>
            {section === 'home' && <HomeScreen recents={recents} onPick={pick} onPickDoc={pickDoc} onOpenRecent={openRecent} onForgetRecent={forgetRecent} />}
            {section === 'files' && <FilesScreen recents={recents} onPick={() => pick()} onPickDoc={pickDoc} onOpenRecent={openRecent} onForgetRecent={forgetRecent} />}
            {section === 'search' && <SearchScreen recents={recents} onTool={openTool} onOpenRecent={openRecent} onForgetRecent={forgetRecent} />}
            {section === 'tools' && <ToolsScreen onTool={openTool} />}
            <TabBar value={section} onChange={setSection} />
          </>
        ) : <EditScreen photos={photos} index={Math.min(index, photos.length - 1)} canPaste={!!clip} actions={actions} initialTab={startTab} />}
        <ExportSheet
          visible={sheetOpen} photoCount={photos.length}
          defaultBase={photos[index]?.name ? `${photos[index].name} 보정` : ''}
          progress={progress} result={result} error={error} notice={notice}
          onCreate={create}
          onSaveToPhotos={async () => {
            setError(null);
            try {
              const ok = await saveToPhotos(files.current);
              if (ok) setNotice('사진 앱에 저장했어요');
              else setError('사진 저장 권한이 꺼져 있어요. 설정 앱에서 허용해 주세요.');
            } catch { setError('사진 앱에 저장하지 못했어요'); }
          }}
          onShare={() => { const f = files.current[0]; if (f) shareFile(f).catch(() => setError('공유 창을 열지 못했어요')); }}
          onNew={reset}
          onClose={() => setSheetOpen(false)}
        />
      </View>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bg } });
