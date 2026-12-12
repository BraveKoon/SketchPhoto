import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { PerformanceMonitor, useAnimatedStyle, useDerivedValue, useSharedValue } from 'react-native-reanimated';
import { Button, Chip, Slider } from '../components/ui';
import { gpuLayers } from '../gpuPreview';
import { adjKeyOf, usePreview } from '../usePreview';
import { ADJUSTMENTS, ADJUSTMENT_GROUPS, defaultAdjustments, type AdjustmentGroupId, type AdjustmentId } from '../shared/adjust';
import { ASPECTS, type AspectId } from '../shared/geometry';
import { PRESETS, matchingPreset } from '../shared/presets';
import { colors, radius } from '../theme';
import type { Photo } from '../types';

type Tab = 'filters' | 'adjust' | 'crop' | 'more';
const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: 'filters', label: '필터' }, { id: 'adjust', label: '조정' }, { id: 'crop', label: '자르기' }, { id: 'more', label: '더보기' },
];

export interface EditActions {
  onPreset: (id: string) => void;
  onAdjust: (id: AdjustmentId, value: number) => void;
  onAdjustStart: () => void;
  onAdjustEnd: () => void;
  onReset: (id: AdjustmentId) => void;
  onAspect: (a: AspectId) => void;
  onRotate: (delta: 90 | -90) => void;
  onFlip: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onApplyAll: () => void;
  onRestore: () => void;
  onRemove: () => void;
  onExport: () => void;
  onBack: () => void;
  onAdd: () => void;
  onIndex: (i: number) => void;
}

export function EditScreen({ photos, index, canPaste, actions }: {
  photos: Photo[]; index: number; canPaste: boolean; actions: EditActions;
}) {
  const photo = photos[index];
  const { height: winH } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('filters');
  const [group, setGroup] = useState<AdjustmentGroupId>('light');
  const [comparing, setComparing] = useState(false);
  const { uri, uriKey, baseUri, baseSize, thumbs, loading, setInteractive } = usePreview(photo);

  // While a slider is dragged the UI thread shows a GPU-filtered copy of the photo (`live` holds the values);
  // once the exact preview for the final values has been computed, the GPU layer is switched off again.
  const live = useSharedValue(photo ? photo.adj : defaultAdjustments());
  const gpuOn = useSharedValue(false);
  const draggingRef = useRef(false);
  const [dragTick, setDragTick] = useState(0);        // bumps when a drag ends, so the check below re-runs
  const [box, setBox] = useState({ width: 0, height: 0 });
  const adjKey = photo ? adjKeyOf(photo.adj) : '';
  useEffect(() => { if (photo && !draggingRef.current) live.value = photo.adj; }, [adjKey, photo?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!draggingRef.current && uriKey === adjKey) gpuOn.value = false; }, [uriKey, adjKey, dragTick, gpuOn]);
  const layers = useDerivedValue(() => gpuLayers(live.value));
  const gpuLayer = useAnimatedStyle(() => ({ opacity: gpuOn.value ? 1 : 0 }));
  const dupStyle = useAnimatedStyle(() => ({ opacity: layers.value.dupOpacity }));
  const mulStyle = useAnimatedStyle(() => ({ backgroundColor: layers.value.multiplyColor }));
  const scrStyle = useAnimatedStyle(() => ({ backgroundColor: layers.value.screenColor }));
  const flatStyle = useAnimatedStyle(() => ({ opacity: layers.value.flattenOpacity }));
  const desatStyle = useAnimatedStyle(() => ({ opacity: layers.value.desatOpacity }));
  const warm = useAnimatedStyle(() => ({ backgroundColor: layers.value.warmColor, opacity: layers.value.warmOpacity }));
  const tint = useAnimatedStyle(() => ({ backgroundColor: layers.value.tintColor, opacity: layers.value.tintOpacity }));
  const [showFps, setShowFps] = useState(false);
  const fit = (() => {                       // where the photo sits inside the preview box (resizeMode "contain")
    if (!baseSize || !box.width || !box.height) return null;
    const k = Math.min(box.width / baseSize.width, box.height / baseSize.height);
    const width = baseSize.width * k, height = baseSize.height * k;
    return { left: (box.width - width) / 2, top: (box.height - height) / 2, width, height };
  })();
  if (!photo) return null;
  const shown = comparing ? baseUri ?? uri : uri;
  const current = matchingPreset(photo.adj);
  const confirmRemove = () => Alert.alert('이 사진을 목록에서 뺄까요?', '앨범의 원본 사진은 그대로 남아요.', [
    { text: '취소', style: 'cancel' },
    { text: '빼기', style: 'destructive', onPress: actions.onRemove },
  ]);

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="처음으로" onPress={actions.onBack} hitSlop={10}><Text style={styles.back}>‹ 처음</Text></Pressable>
        <View style={styles.headRight}>
          <Pressable accessibilityRole="button" accessibilityLabel="되돌리기" disabled={!photo.undo.length} onPress={actions.onUndo} hitSlop={8}>
            <Text style={[styles.icon, !photo.undo.length && styles.dim]}>↶</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="다시 실행" disabled={!photo.redo.length} onPress={actions.onRedo} hitSlop={8}>
            <Text style={[styles.icon, !photo.redo.length && styles.dim]}>↷</Text></Pressable>
          <Button small label="내보내기" onPress={actions.onExport} />
        </View>
      </View>

      {showFps && <View style={styles.fps} pointerEvents="none"><PerformanceMonitor /></View>}
      <View style={[styles.preview, { height: Math.round(winH * 0.4) }]} onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
        {shown ? <Image source={{ uri: shown }} resizeMode="contain" style={StyleSheet.absoluteFill} fadeDuration={0} /> : null}
        {baseUri && fit && !comparing ? (
          <Animated.View pointerEvents="none" style={[styles.gpu, fit, gpuLayer]}>
            <Image source={{ uri: baseUri }} resizeMode="stretch" style={StyleSheet.absoluteFill} fadeDuration={0} />
            <Animated.Image source={{ uri: baseUri }} resizeMode="stretch" style={[StyleSheet.absoluteFill, { mixBlendMode: 'soft-light' }, dupStyle]} fadeDuration={0} />
            <Animated.View style={[StyleSheet.absoluteFill, { mixBlendMode: 'multiply' }, mulStyle]} />
            <Animated.View style={[StyleSheet.absoluteFill, { mixBlendMode: 'screen' }, scrStyle]} />
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgb(128,128,128)' }, flatStyle]} />
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgb(128,128,128)', mixBlendMode: 'saturation' }, desatStyle]} />
            <Animated.View style={[StyleSheet.absoluteFill, styles.blend, warm]} />
            <Animated.View style={[StyleSheet.absoluteFill, styles.blend, tint]} />
          </Animated.View>
        ) : null}
        {loading && <View style={styles.spin}><ActivityIndicator color={colors.accent} /></View>}
        {comparing && <View style={styles.badge}><Text style={styles.badgeText}>원본</Text></View>}
        <Pressable
          accessibilityRole="button" accessibilityLabel="누르고 있으면 원본 보기"
          onPressIn={() => setComparing(true)} onPressOut={() => setComparing(false)}
          style={styles.compare}
        ><Text style={styles.compareText}>👁 누르면 원본</Text></Pressable>
      </View>

      <ScrollView style={styles.page} stickyHeaderIndices={[1]} showsVerticalScrollIndicator={false} contentContainerStyle={styles.pageBody}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.film} contentContainerStyle={styles.filmBody}>
        {photos.map((p, i) => (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${i + 1}번째 사진`} onPress={() => actions.onIndex(i)}
            style={[styles.thumb, i === index && styles.thumbOn]}>
            <Image source={{ uri: p.uri }} style={styles.thumbImg} resizeMode="cover" />
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="사진 더 추가" onPress={actions.onAdd} style={[styles.thumb, styles.add]}>
          <Text style={styles.addText}>＋</Text>
        </Pressable>
      </ScrollView>

      <View style={styles.tabs} accessibilityRole="tablist">
        {TABS.map((t) => (
          <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: tab === t.id }} onPress={() => setTab(t.id)} style={[styles.tab, tab === t.id && styles.tabOn]}>
            <Text style={[styles.tabText, tab === t.id && { color: colors.accentPress }]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.panel}>
        {tab === 'filters' && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presets}>
            {PRESETS.map((p) => {
              const on = current === p.id;
              return (
                <Pressable key={p.id} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={p.label} accessibilityHint={p.hint}
                  onPress={() => actions.onPreset(p.id)} style={[styles.preset, on && styles.presetOn]}>
                  {thumbs[p.id] ? <Image source={{ uri: thumbs[p.id] }} style={styles.presetImg} resizeMode="cover" /> : <View style={[styles.presetImg, { backgroundColor: colors.sunken }]} />}
                  <Text style={[styles.presetText, on && { color: colors.accentPress }]} numberOfLines={1}>{p.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {tab === 'adjust' && (
          <>
            <View style={styles.groups}>
              {ADJUSTMENT_GROUPS.map((g) => <Chip key={g.id} label={g.label} selected={group === g.id} onPress={() => setGroup(g.id)} />)}
            </View>
            <View style={{ paddingBottom: 8 }}>
              {ADJUSTMENTS.filter((a) => a.group === group).map((a) => (
                <Slider key={a.id} id={a.id} label={a.label} min={a.min} max={a.max} value={photo.adj[a.id]} live={live} gpuOn={gpuOn}
                  onChange={(v) => actions.onAdjust(a.id, v)}
                  onStart={() => { draggingRef.current = true; setInteractive(true); actions.onAdjustStart(); }}
                  onEnd={() => { draggingRef.current = false; actions.onAdjustEnd(); setInteractive(false); setDragTick((n) => n + 1); }}
                  onReset={() => actions.onReset(a.id)} />
              ))}
            </View>
          </>
        )}

        {tab === 'crop' && (
          <View style={styles.cropBody}>
            <Text style={styles.label}>비율 (가운데 기준으로 잘라요)</Text>
            <View style={styles.wrap}>
              {ASPECTS.map((a) => <Chip key={a.id} label={a.label} selected={photo.geom.aspect === a.id} onPress={() => actions.onAspect(a.id)} />)}
            </View>
            <Text style={styles.label}>회전·뒤집기</Text>
            <View style={styles.row}>
              <Button small variant="secondary" label="↺ 왼쪽" onPress={() => actions.onRotate(-90)} style={styles.flex} />
              <Button small variant="secondary" label="↻ 오른쪽" onPress={() => actions.onRotate(90)} style={styles.flex} />
              <Button small variant="secondary" label="⇋ 좌우" onPress={actions.onFlip} style={styles.flex} />
            </View>
          </View>
        )}

        {tab === 'more' && (
          <View style={styles.cropBody}>
            <View style={styles.row}>
              <Button small variant="secondary" label="보정값 복사" onPress={actions.onCopy} style={styles.flex} />
              <Button small variant="secondary" label="붙여넣기" disabled={!canPaste} onPress={actions.onPaste} style={styles.flex} />
            </View>
            <Button small variant="secondary" label="이 보정을 모든 사진에 적용" disabled={photos.length < 2} onPress={actions.onApplyAll} />
            <Button small variant="secondary" label="처음 상태로 되돌리기" onPress={actions.onRestore} />
            <Button small variant="danger" label="🗑 이 사진 빼기" onPress={confirmRemove} />
            <Button small variant="ghost" label={showFps ? '성능(FPS) 표시 끄기' : '성능(FPS) 표시 켜기'} onPress={() => setShowFps((v) => !v)} />
          </View>
        )}
      </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 4 },
  back: { fontSize: 17, fontWeight: '700', color: colors.accentPress },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  icon: { fontSize: 26, color: colors.text, fontWeight: '700' },
  dim: { opacity: 0.25 },
  preview: { marginHorizontal: 12, marginTop: 4, borderRadius: radius.md, backgroundColor: colors.sunken, overflow: 'hidden' },
  fps: { position: 'absolute', top: 40, left: 12, zIndex: 20 },
  gpu: { position: 'absolute', overflow: 'hidden' },
  blend: { mixBlendMode: 'overlay' },
  spin: { position: 'absolute', top: 10, right: 10, backgroundColor: colors.surface, borderRadius: radius.pill, padding: 6 },
  badge: { position: 'absolute', top: 10, left: 10, backgroundColor: 'rgba(43,38,35,0.8)', borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 4 },
  badgeText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  compare: { position: 'absolute', left: 10, bottom: 10, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: colors.border },
  compareText: { fontSize: 14, fontWeight: '700', color: colors.text },
  film: { flexGrow: 0, marginTop: 8 },
  filmBody: { paddingHorizontal: 12, gap: 8 },
  thumb: { width: 52, height: 52, borderRadius: 10, overflow: 'hidden', borderWidth: 2.5, borderColor: colors.border, backgroundColor: colors.sunken },
  thumbOn: { borderColor: colors.accent },
  thumbImg: { width: '100%', height: '100%' },
  add: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  addText: { fontSize: 24, color: colors.accentPress, fontWeight: '700' },
  tabs: { flexDirection: 'row', paddingTop: 8, paddingHorizontal: 12, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.border },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 11, borderBottomWidth: 3, borderBottomColor: 'transparent', marginBottom: -1 },
  tabOn: { borderBottomColor: colors.accent },
  tabText: { fontSize: 16, fontWeight: '800', color: colors.sub },
  panel: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 24 },
  page: { flex: 1 },
  pageBody: { paddingBottom: 16 },
  presets: { gap: 10, paddingRight: 8 },
  preset: { width: 92, alignItems: 'center', padding: 4, borderRadius: radius.md - 2, borderWidth: 2, borderColor: 'transparent' },
  presetOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  presetImg: { width: 80, height: 80, borderRadius: radius.sm },
  presetText: { marginTop: 6, fontSize: 14, fontWeight: '700', color: colors.text },
  groups: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  cropBody: { gap: 10, paddingBottom: 12 },
  label: { fontSize: 13, fontWeight: '800', color: colors.sub },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
});
