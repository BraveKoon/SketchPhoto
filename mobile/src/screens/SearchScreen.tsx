import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Empty, RecentRow, SCREEN_PAD, TAB_SPACE, ToolCard } from '../components/lists';
import type { Recent } from '../recents';
import { TOOLS, type Tool } from '../tools';
import { colors, radius } from '../theme';

export function SearchScreen({ recents, onTool, onOpenRecent, onForgetRecent }: {
  recents: Recent[]; onTool: (t: Tool) => void; onOpenRecent: (r: Recent) => void; onForgetRecent: (id: string) => void;
}) {
  const [q, setQ] = useState('');
  const term = q.trim().toLowerCase();
  const tools = useMemo(() => (term ? TOOLS.filter((t) => `${t.title} ${t.desc}`.toLowerCase().includes(term)) : []), [term]);
  const files = useMemo(() => (term ? recents.filter((r) => r.name.toLowerCase().includes(term)) : []), [term, recents]);
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: TAB_SPACE }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.box}>
          <TextInput value={q} onChangeText={setQ} placeholder="도구나 사진 이름 검색" placeholderTextColor={colors.sub}
            style={styles.input} autoCorrect={false} returnKeyType="search" accessibilityLabel="검색" />
        </View>
        {!term ? <Empty text={'예: 밝기, 자르기, 흑백, 한글'} />
          : !tools.length && !files.length ? <Empty text="찾는 결과가 없어요." />
          : (
            <View style={{ paddingHorizontal: SCREEN_PAD, marginTop: 16 }}>
              {tools.length > 0 && <Text style={styles.head}>도구</Text>}
              <View style={styles.grid}>{tools.map((t) => <ToolCard key={t.id} tool={t} onPress={() => onTool(t)} />)}</View>
              {files.length > 0 && <Text style={[styles.head, { marginTop: 18 }]}>사진</Text>}
              {files.map((r) => <RecentRow key={r.id} item={r} onOpen={() => onOpenRecent(r)} onForget={() => onForgetRecent(r.id)} />)}
            </View>
          )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  box: { margin: SCREEN_PAD, marginTop: 14 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, fontSize: 16, paddingVertical: 14, paddingHorizontal: 20, color: colors.text },
  head: { fontSize: 14, fontWeight: '800', color: colors.sub, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
});
