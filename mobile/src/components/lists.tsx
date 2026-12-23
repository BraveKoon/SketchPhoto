import React from 'react';
import { ActionSheetIOS, Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { recentUri, type Recent } from '../recents';
import type { Tool } from '../tools';
import { colors, radius, shadow } from '../theme';

export const SCREEN_PAD = 20;
export const TAB_SPACE = 150; // room under scrolling lists for the floating tab bar

export function ToolCard({ tool, onPress }: { tool: Tool; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={tool.title} onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.sunken }]}>
      <View style={styles.cardIcon}><Text style={{ fontSize: 22 }}>{tool.icon}</Text></View>
      <Text style={styles.cardTitle}>{tool.title}</Text>
      <Text style={styles.cardDesc} numberOfLines={3}>{tool.desc}</Text>
    </Pressable>
  );
}

export function timeAgo(t: number): string {
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return '방금';
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d}일 전` : new Date(t).toLocaleDateString('ko-KR');
}

export function RecentRow({ item, onOpen, onForget }: { item: Recent; onOpen: () => void; onForget: () => void }) {
  const more = () => ActionSheetIOS.showActionSheetWithOptions(
    { options: ['이어서 편집', '목록에서 지우기', '취소'], destructiveButtonIndex: 1, cancelButtonIndex: 2, title: item.name },
    (i) => {
      if (i === 0) onOpen();
      if (i === 1) Alert.alert('목록에서 지울까요?', '원본 사진은 그대로예요.', [
        { text: '취소', style: 'cancel' }, { text: '지우기', style: 'destructive', onPress: onForget },
      ]);
    });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${item.name} 이어서 편집`} onPress={onOpen}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.sunken }]}>
      <Image source={{ uri: recentUri(item) }} style={styles.thumb} resizeMode="cover" />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowName} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.rowSub}>{timeAgo(item.updatedAt)} · {item.width}×{item.height}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="더 보기" onPress={more} hitSlop={12}><Text style={styles.more}>⋯</Text></Pressable>
    </Pressable>
  );
}

export function Empty({ text }: { text: string }) {
  return <Text style={styles.empty}>{text}</Text>;
}

const styles = StyleSheet.create({
  card: { width: '47.8%', flexGrow: 1, minHeight: 132, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, ...shadow },
  cardIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { marginTop: 10, fontSize: 16, fontWeight: '700', color: colors.text },
  cardDesc: { marginTop: 4, fontSize: 13, color: colors.sub, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 4, borderRadius: radius.sm },
  thumb: { width: 44, height: 56, borderRadius: 6, backgroundColor: colors.sunken },
  rowName: { fontSize: 17, fontWeight: '600', color: colors.text },
  rowSub: { marginTop: 2, fontSize: 13, color: colors.sub },
  more: { fontSize: 26, color: colors.sub, paddingHorizontal: 6 },
  empty: { textAlign: 'center', fontSize: 15, color: colors.sub, marginTop: 40, lineHeight: 22 },
});
