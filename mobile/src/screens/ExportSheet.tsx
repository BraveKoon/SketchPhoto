import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Segmented } from '../components/ui';
import { QUALITIES, SIZES, defaultName } from '../shared/export';
import { colors, radius, shadow } from '../theme';
import type { ExportSettings } from '../types';

export interface ExportResult { count: number; size: number }

export function ExportSheet({ visible, photoCount, defaultBase, progress, result, error, notice, onCreate, onSaveToPhotos, onShare, onNew, onClose }: {
  visible: boolean; photoCount: number; defaultBase: string;
  progress: { done: number; total: number } | null; result: ExportResult | null; error: string | null; notice: string | null;
  onCreate: (s: ExportSettings) => void; onSaveToPhotos: () => void; onShare: () => void; onNew: () => void; onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [scope, setScope] = useState<ExportSettings['scope']>('current');
  const [size, setSize] = useState<ExportSettings['size']>('large');
  const [quality, setQuality] = useState<ExportSettings['quality']>('high');
  useEffect(() => { if (visible) { setName(defaultBase || defaultName()); if (photoCount < 2) setScope('current'); } }, [visible, defaultBase, photoCount]);
  const busy = !!progress;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => { if (!busy) onClose(); }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
        <Pressable style={styles.backdrop} onPress={() => { if (!busy) onClose(); }} accessibilityLabel="닫기" />
        <View style={styles.sheet}>
          <View style={styles.grab} />
          {result ? (
            <View style={styles.done}>
              <View style={styles.check}><Text style={styles.checkText}>✓</Text></View>
              <Text style={styles.h2}>사진을 만들었어요</Text>
              <Text style={styles.sub}>{result.count}장 · {result.size < 1024 * 1024 ? `${Math.max(1, Math.round(result.size / 1024))} KB` : `${(result.size / 1024 / 1024).toFixed(1)} MB`}</Text>
              {!!notice && <Text style={styles.notice}>{notice}</Text>}
              {!!error && <Text style={styles.error}>{error}</Text>}
              <Button big label="사진 앱에 저장" onPress={onSaveToPhotos} style={{ alignSelf: 'stretch', marginTop: 14 }} />
              {result.count === 1 && <Button variant="secondary" label="공유 · 파일에 저장" onPress={onShare} style={{ alignSelf: 'stretch', marginTop: 10 }} />}
              <Button variant="ghost" label="계속 편집" onPress={onClose} style={{ alignSelf: 'stretch', marginTop: 6 }} />
              <Button variant="ghost" label="새 사진 고르기" onPress={onNew} style={{ alignSelf: 'stretch' }} />
            </View>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
              <Text style={styles.h2}>내보내기</Text>
              <Text style={styles.label}>파일 이름</Text>
              <TextInput value={name} onChangeText={setName} style={styles.input} maxLength={80} autoCorrect={false} returnKeyType="done" editable={!busy} accessibilityLabel="파일 이름" />
              {photoCount > 1 && (<>
                <Text style={styles.label}>저장할 사진</Text>
                <Segmented value={scope} onChange={setScope} options={[{ value: 'current', label: '이 사진' }, { value: 'all', label: `모두 (${photoCount}장)` }]} />
              </>)}
              <Text style={styles.label}>크기</Text>
              <Segmented value={size} onChange={setSize} options={SIZES.map((s) => ({ value: s.id, label: s.label }))} />
              <Text style={styles.hint}>{SIZES.find((s) => s.id === size)?.hint} · 클수록 만드는 데 오래 걸려요</Text>
              <Text style={styles.label}>화질</Text>
              <Segmented value={quality} onChange={setQuality} options={QUALITIES.map((q) => ({ value: q.id, label: q.label }))} />
              <Text style={styles.free}>모든 기능이 무료예요. 워터마크가 없고 장수 제한도 없어요.</Text>
              {busy && (
                <View style={styles.progress}>
                  <ActivityIndicator color={colors.accent} />
                  <Text style={styles.progressText}>{progress.done + 1 > progress.total ? progress.total : progress.done + 1} / {progress.total}장 만드는 중…</Text>
                </View>
              )}
              {!!error && <Text style={styles.error}>{error}</Text>}
              <View style={styles.actions}>
                <Button variant="ghost" label="닫기" disabled={busy} onPress={onClose} style={{ flex: 1 }} />
                <Button label="만들기" disabled={busy} onPress={() => onCreate({ name, scope, size, quality })} style={{ flex: 2 }} />
              </View>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6, padding: 20, paddingBottom: 34, maxHeight: '88%', ...shadow },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 12 },
  h2: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: 6, textAlign: 'left' },
  label: { marginTop: 14, marginBottom: 6, fontSize: 13, fontWeight: '800', color: colors.sub },
  input: { borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, borderRadius: radius.md - 2, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.text },
  hint: { marginTop: 6, fontSize: 13, color: colors.sub },
  free: { marginTop: 16, fontSize: 13, color: colors.accentPress, fontWeight: '700' },
  progress: { marginTop: 14, flexDirection: 'row', gap: 10, alignItems: 'center' },
  progressText: { fontSize: 15, fontWeight: '700', color: colors.accentPress },
  error: { marginTop: 12, color: colors.danger, fontWeight: '700', fontSize: 14 },
  notice: { marginTop: 10, color: colors.accentPress, fontWeight: '700', fontSize: 14, textAlign: 'center' },
  actions: { marginTop: 18, flexDirection: 'row', gap: 10 },
  done: { alignItems: 'center', paddingTop: 6 },
  check: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  checkText: { color: '#fff', fontSize: 34, fontWeight: '800' },
  sub: { color: colors.sub, fontSize: 15, marginTop: 2 },
});
