import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LogoMark } from '../components/ui';
import { Empty, RecentRow, SCREEN_PAD, TAB_SPACE } from '../components/lists';
import type { Recent } from '../recents';
import type { Tab } from './EditScreen';
import { colors, radius } from '../theme';

const GUIDE = [
  ['🖼', '사진 고르기', '앨범에서 한 장 또는 여러 장을 골라 바로 보정을 시작하세요.'],
  ['🎚', '슬라이더로 보정', '밝기·대비·색온도를 점을 끌어 맞추세요. 모두 무료예요.'],
  ['💾', '저장하고 공유', '사진 앱에 저장하거나 바로 공유하세요. 워터마크는 없어요.'],
] as const;

const QUICK: ReadonlyArray<{ id: string; icon: string; label: string; tab?: Tab; doc?: boolean }> = [
  { id: 'pick', icon: '🖼', label: '사진 고르기' },
  { id: 'filters', icon: '✨', label: '필터', tab: 'filters' },
  { id: 'adjust', icon: '🎚', label: '보정', tab: 'adjust' },
  { id: 'crop', icon: '✂️', label: '자르기', tab: 'crop' },
  { id: 'hwp', icon: '📄', label: '한글 문서', doc: true },
];

export function HomeScreen({ recents, onPick, onPickDoc, onOpenRecent, onForgetRecent }: {
  recents: Recent[]; onPick: (tab?: Tab) => void; onPickDoc: () => void; onOpenRecent: (r: Recent) => void; onForgetRecent: (id: string) => void;
}) {
  const [tab, setTab] = useState<'recent'>('recent');
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: TAB_SPACE }} showsVerticalScrollIndicator={false}>
        <View style={styles.brand}><LogoMark size={34} /><Text style={styles.brandName}>SketchPhoto</Text></View>
        <Text style={styles.welcome}>환영합니다</Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={296} decelerationRate="fast"
          contentContainerStyle={{ paddingHorizontal: SCREEN_PAD, gap: 12 }} style={{ marginTop: 18 }}>
          {GUIDE.map(([icon, t, d]) => (
            <View key={t} style={styles.guide}>
              <View style={styles.guideArt}><Text style={{ fontSize: 34 }}>{icon}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.guideTitle}>{t}</Text>
                <Text style={styles.guideBody}>{d}</Text>
              </View>
            </View>
          ))}
        </ScrollView>

        <Text style={styles.section}>무엇을 하시겠습니까?</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SCREEN_PAD, gap: 12 }}>
          {QUICK.map((q) => (
            <Pressable key={q.id} accessibilityRole="button" accessibilityLabel={q.label}
              onPress={() => (q.doc ? onPickDoc() : onPick(q.tab))}
              style={({ pressed }) => [styles.tile, pressed && { backgroundColor: colors.sunken }]}>
              <Text style={{ fontSize: 28 }}>{q.icon}</Text>
              <Text style={styles.tileLabel} numberOfLines={1}>{q.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.tabs}>
          <Pressable onPress={() => setTab('recent')} style={[styles.tabItem, styles.tabOn]}><Text style={styles.tabText}>최근 작업</Text></Pressable>
        </View>
        <View style={{ paddingHorizontal: SCREEN_PAD, marginTop: 8 }}>
          {recents.length === 0
            ? <Empty text={'아직 편집한 사진이 없어요.\n사진을 골라 보정을 시작해 보세요.'} />
            : recents.map((r) => <RecentRow key={r.id} item={r} onOpen={() => onOpenRecent(r)} onForget={() => onForgetRecent(r.id)} />)}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: SCREEN_PAD, paddingTop: 10 },
  brandName: { fontSize: 17, fontWeight: '800', color: colors.text },
  welcome: { marginTop: 14, paddingHorizontal: SCREEN_PAD, fontSize: 34, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  guide: { width: 284, flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  guideArt: { width: 74, height: 96, borderRadius: radius.md - 4, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  guideTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  guideBody: { marginTop: 6, fontSize: 13, lineHeight: 19, color: colors.sub },
  section: { marginTop: 26, marginBottom: 12, paddingHorizontal: SCREEN_PAD, fontSize: 20, fontWeight: '700', color: colors.text },
  tile: { width: 76, height: 76, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', gap: 4 },
  tileLabel: { fontSize: 13, fontWeight: '600', color: colors.text },
  tabs: { flexDirection: 'row', marginTop: 28, paddingHorizontal: SCREEN_PAD, borderBottomWidth: 1, borderBottomColor: colors.border },
  tabItem: { paddingBottom: 8, marginBottom: -1 },
  tabOn: { borderBottomWidth: 3, borderBottomColor: colors.accent },
  tabText: { fontSize: 17, fontWeight: '800', color: colors.text },
});
