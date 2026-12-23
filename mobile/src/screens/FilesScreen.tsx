import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Empty, RecentRow, SCREEN_PAD, TAB_SPACE } from '../components/lists';
import type { Recent } from '../recents';
import { colors } from '../theme';

export function FilesScreen({ recents, onPick, onPickDoc, onOpenRecent, onForgetRecent }: {
  recents: Recent[]; onPick: () => void; onPickDoc: () => void; onOpenRecent: (r: Recent) => void; onForgetRecent: (id: string) => void;
}) {
  const Place = ({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.place, pressed && { backgroundColor: colors.sunken }]}>
      <Text style={{ fontSize: 22 }}>{icon}</Text><Text style={styles.placeText}>{label}</Text><Text style={styles.chev}>›</Text>
    </Pressable>
  );
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: TAB_SPACE }} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>파일 위치</Text>
        <View style={{ marginTop: 14 }}>
          <Place icon="🖼" label="사진 앨범" onPress={onPick} />
          <Place icon="📄" label="한글 문서 (HWP·HWPX)" onPress={onPickDoc} />
        </View>
        <Text style={styles.sub}>이 앱에 저장된 사진</Text>
        <View style={{ paddingHorizontal: SCREEN_PAD }}>
          {recents.length === 0
            ? <Empty text="아직 이어서 작업할 사진이 없어요." />
            : recents.map((r) => <RecentRow key={r.id} item={r} onOpen={() => onOpenRecent(r)} onForget={() => onForgetRecent(r.id)} />)}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  title: { paddingHorizontal: SCREEN_PAD, paddingTop: 14, fontSize: 34, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  place: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 18, paddingHorizontal: SCREEN_PAD, borderBottomWidth: 1, borderBottomColor: colors.border },
  placeText: { flex: 1, fontSize: 18, color: colors.text },
  chev: { fontSize: 26, color: colors.sub },
  sub: { marginTop: 24, marginBottom: 8, paddingHorizontal: SCREEN_PAD, fontSize: 14, fontWeight: '800', color: colors.sub },
});
