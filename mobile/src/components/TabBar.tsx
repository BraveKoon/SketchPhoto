import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, shadow } from '../theme';

export type Section = 'home' | 'files' | 'search' | 'tools';
const ITEMS: ReadonlyArray<{ id: Section; icon: string; label: string }> = [
  { id: 'home', icon: '🏠', label: '홈' }, { id: 'files', icon: '📁', label: '파일' },
  { id: 'search', icon: '🔍', label: '검색' }, { id: 'tools', icon: '🧰', label: '도구' },
];

/** Floating pill tab bar. */
export function TabBar({ value, onChange }: { value: Section; onChange: (s: Section) => void }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(bottom, 10) }]}>
      <View style={styles.bar} accessibilityRole="tablist">
        {ITEMS.map((it) => {
          const on = it.id === value;
          return (
            <Pressable key={it.id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={it.label}
              onPress={() => onChange(it.id)} style={[styles.item, on && styles.itemOn]}>
              <Text style={styles.icon}>{it.icon}</Text>
              <Text style={[styles.label, on ? { color: colors.accentPress, fontWeight: '800' } : { color: colors.sub, fontWeight: '600' }]}>{it.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16 },
  bar: { flexDirection: 'row', padding: 6, backgroundColor: colors.surface, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, ...shadow },
  item: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.pill },
  itemOn: { backgroundColor: colors.accentSoft },
  icon: { fontSize: 20 },
  label: { fontSize: 12, marginTop: 1 },
});
