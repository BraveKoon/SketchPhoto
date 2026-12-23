import React from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, LogoMark } from '../components/ui';
import { colors, radius } from '../theme';
import { recentUri, type Recent } from '../recents';

const PERKS = ['밝기·대비·색온도 모두 무료', '필터 11종', '여러 장 한 번에 보정', '워터마크·광고·로그인 없음', '기기 안에서만 처리'];
const STEPS = [
  ['1', '사진 고르기', '앨범에서 한 장 또는 여러 장을 고르세요.'],
  ['2', '보정하기', '필터를 누르거나 슬라이더로 밝기·색을 맞추세요.'],
  ['3', '저장하기', '사진 앱에 저장하거나 바로 공유하세요.'],
] as const;

export function HomeScreen({ onPick, onPickDoc, recents, onOpenRecent, onForgetRecent }: {
  onPick: () => void; onPickDoc: () => void; recents: Recent[]; onOpenRecent: (r: Recent) => void; onForgetRecent: (id: string) => void;
}) {
  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.body} bounces={false}>
        <View style={styles.hero}>
          <LogoMark size={84} />
          <Text style={styles.title}>SketchPhoto</Text>
          <Text style={styles.lead}>쉽게 보정하는 내 사진</Text>
        </View>

        <Button big label="🖼  사진 고르기" onPress={onPick} />
        <Button variant="secondary" label="📄 한글 문서(HWP·HWPX)에서 사진 꺼내기" onPress={onPickDoc} style={{ marginTop: 10 }} />

        {recents.length > 0 && (
          <View style={styles.recents}>
            <Text style={styles.recentsTitle}>최근에 편집한 사진 · 이어서 작업</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentsRow}>
              {recents.map((r) => (
                <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={`${r.name} 이어서 편집`}
                  accessibilityHint="길게 누르면 목록에서 지워요"
                  onPress={() => onOpenRecent(r)}
                  onLongPress={() => Alert.alert('목록에서 지울까요?', '원본 사진은 그대로예요.', [
                    { text: '취소', style: 'cancel' },
                    { text: '지우기', style: 'destructive', onPress: () => onForgetRecent(r.id) },
                  ])}
                  style={styles.recent}>
                  <Image source={{ uri: recentUri(r) }} style={styles.recentImg} resizeMode="cover" />
                  <Text style={styles.recentName} numberOfLines={1}>{r.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={styles.card}>
          {STEPS.map(([n, t, d]) => (
            <View key={n} style={styles.step}>
              <View style={styles.stepNum}><Text style={styles.stepNumText}>{n}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>{t}</Text>
                <Text style={styles.stepDesc}>{d}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.perks}>
          {PERKS.map((p) => (
            <View key={p} style={styles.perk}><Text style={styles.perkText}>✓ {p}</Text></View>
          ))}
        </View>
        <Text style={styles.foot}>모든 기능이 무료예요</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 24, paddingBottom: 36 },
  hero: { alignItems: 'center', marginTop: 20, marginBottom: 30 },
  title: { marginTop: 16, fontSize: 32, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  lead: { marginTop: 4, fontSize: 17, color: colors.sub },
  recents: { marginTop: 24 },
  recentsTitle: { fontSize: 15, fontWeight: '800', color: colors.text, marginBottom: 10 },
  recentsRow: { gap: 10 },
  recent: { width: 96 },
  recentImg: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: colors.sunken, borderWidth: 1, borderColor: colors.border },
  recentName: { marginTop: 5, fontSize: 13, fontWeight: '700', color: colors.sub },
  card: { marginTop: 28, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 18, gap: 16, borderWidth: 1, borderColor: colors.border },
  step: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  stepNum: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { color: colors.accentPress, fontWeight: '800', fontSize: 16 },
  stepTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  stepDesc: { marginTop: 2, fontSize: 14, color: colors.sub, lineHeight: 20 },
  perks: { marginTop: 22, flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  perk: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 12 },
  perkText: { color: colors.sub, fontSize: 13, fontWeight: '600' },
  foot: { marginTop: 16, textAlign: 'center', color: colors.accentPress, fontWeight: '700' },
});
