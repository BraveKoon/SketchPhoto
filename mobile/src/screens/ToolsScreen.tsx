import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SCREEN_PAD, TAB_SPACE, ToolCard } from '../components/lists';
import { CATEGORIES, TOOLS, type Tool, type ToolCategory } from '../tools';
import { colors } from '../theme';

export function ToolsScreen({ onTool }: { onTool: (t: Tool) => void }) {
  const [cat, setCat] = useState<ToolCategory>('adjust');
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: TAB_SPACE }} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>도구</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SCREEN_PAD, gap: 22 }} style={{ marginTop: 14 }}>
          {CATEGORIES.map((c) => {
            const on = c.id === cat;
            return (
              <Pressable key={c.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setCat(c.id)}
                style={[styles.cat, on && styles.catOn]}>
                <Text style={[styles.catText, on ? { fontWeight: '800', color: colors.text } : { fontWeight: '600', color: colors.sub }]}>{c.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={styles.grid}>
          {TOOLS.filter((t) => t.cat === cat).map((t) => <ToolCard key={t.id} tool={t} onPress={() => onTool(t)} />)}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  title: { paddingHorizontal: SCREEN_PAD, paddingTop: 14, fontSize: 34, fontWeight: '800', letterSpacing: -0.5, color: colors.text },
  cat: { paddingBottom: 8 },
  catOn: { borderBottomWidth: 3, borderBottomColor: colors.accent },
  catText: { fontSize: 17 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: SCREEN_PAD, marginTop: 18 },
});
