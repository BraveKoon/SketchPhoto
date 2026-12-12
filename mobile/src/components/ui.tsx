import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { colors, radius } from '../theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({ label, onPress, variant = 'primary', big, small, disabled, style }: {
  label: string; onPress: () => void; variant?: Variant; big?: boolean; small?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn, big && styles.big, small && styles.small,
        variant === 'primary' && { backgroundColor: pressed ? colors.accentPress : colors.accent },
        variant === 'secondary' && { backgroundColor: pressed ? colors.sunken : colors.surface, borderWidth: 1.5, borderColor: colors.border },
        variant === 'ghost' && { backgroundColor: pressed ? colors.sunken : 'transparent' },
        variant === 'danger' && { backgroundColor: pressed ? '#F3D9D6' : colors.surface, borderWidth: 1.5, borderColor: colors.border },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      <Text style={[styles.btnText, big && styles.bigText, small && styles.smallText,
        variant === 'primary' && { color: '#fff' }, variant === 'danger' && { color: colors.danger }]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={label} onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: colors.accent, borderColor: colors.accent }]}
    >
      <Text style={[styles.chipText, selected && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

/** Segmented control (export size, quality…). */
export function Segmented<T extends string>({ value, options, onChange }: {
  value: T; options: ReadonlyArray<{ value: T; label: string }>; onChange: (v: T) => void;
}) {
  return (
    <View style={styles.seg} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)}
            style={[styles.segItem, on && styles.segOn]}>
            <Text style={[styles.segText, on && { color: colors.text }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** App mark drawn with plain Views (no image asset needed): white photo frame with sun and mountains on orange. */
export function LogoMark({ size = 72 }: { size?: number }) {
  const s = size / 72;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 44 * s, height: 34 * s, borderRadius: 6 * s, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 36 * s, height: 26 * s, borderRadius: 4 * s, backgroundColor: colors.accentSoft, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', right: 6 * s, top: 4 * s, width: 7 * s, height: 7 * s, borderRadius: 4 * s, backgroundColor: colors.accent }} />
          <View style={{ position: 'absolute', left: 3 * s, bottom: -8 * s, width: 20 * s, height: 20 * s, backgroundColor: '#C9532F', transform: [{ rotate: '45deg' }] }} />
          <View style={{ position: 'absolute', left: 15 * s, bottom: -9 * s, width: 20 * s, height: 20 * s, backgroundColor: '#E08A6A', transform: [{ rotate: '45deg' }] }} />
        </View>
      </View>
    </View>
  );
}

/**
 * Horizontal slider (no native module). Drag anywhere on the bar; VoiceOver users can swipe up/down.
 *
 * Built so dragging never re-renders the screen: the knob and fill are `Animated.Value`s that are written
 * directly on every touch (no React render), and the parent is told about the new value at most every
 * THROTTLE_MS while dragging, plus once with the exact final value on release. `onStart` / `onEnd`
 * bracket a drag so the caller can record one undo step per gesture.
 * Snaps to 0 near the middle of a bipolar range and gives a light haptic tick when it does.
 */
const THROTTLE_MS = 90;

export function Slider({ label, value, min, max, onChange, onStart, onEnd, onReset }: {
  label: string; value: number; min: number; max: number;
  onChange: (v: number) => void; onStart: () => void; onEnd: () => void; onReset: () => void;
}) {
  const span = max - min;
  const bipolar = min < 0;
  const zeroAt = (0 - min) / span;
  const widthRef = useRef(1);
  const [width, setWidth] = useState(1);
  const dragging = useRef(false);
  const startRatio = useRef(0);
  const current = useRef(value);                 // latest value, even between parent updates
  const [shown, setShown] = useState(value);     // only the tiny number label re-renders per move
  const knobX = useRef(new Animated.Value(0)).current;
  const fillLeft = useRef(new Animated.Value(0)).current;
  const fillWidth = useRef(new Animated.Value(0)).current;
  const lastSent = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cb = useRef({ onChange, onStart, onEnd, min, max });
  cb.current = { onChange, onStart, onEnd, min, max };

  const place = (v: number) => {
    const r = (v - min) / span, w = widthRef.current;
    knobX.setValue(r * w - 13);
    if (bipolar) { fillLeft.setValue(Math.min(r, zeroAt) * w); fillWidth.setValue(Math.abs(r - zeroAt) * w); }
    else { fillLeft.setValue(0); fillWidth.setValue(r * w); }
  };

  // Follow the parent's value when we are not the one moving it (undo, presets, reset, other photo).
  useEffect(() => {
    if (dragging.current) return;
    current.current = value; setShown(value); place(value);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, width]);

  const flush = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    lastSent.current = Date.now();
    cb.current.onChange(current.current);
  };

  const emit = (r: number) => {
    const { min: lo, max: hi } = cb.current;
    let v = Math.round(lo + Math.min(1, Math.max(0, r)) * (hi - lo));
    if (lo < 0 && Math.abs(v) <= 2) v = 0;
    if (v === current.current) return;
    if (v === 0) Haptics.selectionAsync().catch(() => {});
    current.current = v;
    place(v); setShown(v);
    const wait = THROTTLE_MS - (Date.now() - lastSent.current);
    if (wait <= 0) flush();
    else if (!timer.current) timer.current = setTimeout(flush, wait);
  };

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      dragging.current = true;
      cb.current.onStart();
      startRatio.current = Math.min(1, Math.max(0, e.nativeEvent.locationX / widthRef.current));
      emit(startRatio.current);
    },
    onPanResponderMove: (_e, g) => emit(startRatio.current + g.dx / widthRef.current),
    onPanResponderRelease: () => { dragging.current = false; flush(); cb.current.onEnd(); },
    onPanResponderTerminate: () => { dragging.current = false; flush(); cb.current.onEnd(); },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const step = (d: number) => {
    onStart(); onChange(Math.min(max, Math.max(min, value + d))); onEnd();
  };
  const text = shown > 0 && bipolar ? `+${shown}` : String(shown);

  return (
    <View style={styles.sliderRow}>
      <View style={styles.sliderHead}>
        <Text style={styles.sliderLabel}>{label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label} 0으로 되돌리기`} onPress={onReset} hitSlop={10}>
          <Text style={[styles.sliderVal, shown !== 0 && { color: colors.accentPress, fontWeight: '800' }]}>{text}</Text>
        </Pressable>
      </View>
      <View
        {...pan.panHandlers}
        onLayout={(e) => { widthRef.current = Math.max(1, e.nativeEvent.layout.width); setWidth(widthRef.current); }}
        accessible accessibilityRole="adjustable" accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 5 : -5)}
        style={styles.track}
      >
        <View pointerEvents="none" style={styles.rail}>
          <Animated.View style={[styles.fill, { left: fillLeft, width: fillWidth }]} />
        </View>
        {bipolar && <View pointerEvents="none" style={[styles.zeroTick, { left: zeroAt * width - 1 }]} />}
        <Animated.View pointerEvents="none" style={[styles.knob, { left: knobX }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { minHeight: 48, paddingHorizontal: 18, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  big: { minHeight: 58, borderRadius: radius.md + 2 },
  small: { minHeight: 42, paddingHorizontal: 14, borderRadius: radius.sm + 2 },
  btnText: { fontSize: 16, fontWeight: '700', color: colors.text },
  bigText: { fontSize: 18 },
  smallText: { fontSize: 15 },
  chip: { paddingVertical: 9, paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  chipText: { fontSize: 15, fontWeight: '700', color: colors.text },
  seg: { flexDirection: 'row', backgroundColor: colors.sunken, borderRadius: radius.md - 2, padding: 3, gap: 3 },
  segItem: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md - 5 },
  segOn: { backgroundColor: colors.surface, shadowColor: '#3C2814', shadowOpacity: 0.15, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { fontSize: 15, fontWeight: '700', color: colors.sub },
  sliderRow: { paddingVertical: 4 },
  sliderHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sliderLabel: { fontSize: 15, fontWeight: '700', color: colors.text },
  sliderVal: { fontSize: 14, color: colors.sub, fontVariant: ['tabular-nums'], minWidth: 40, textAlign: 'right' },
  track: { height: 40, justifyContent: 'center' },
  rail: { height: 6, borderRadius: 3, backgroundColor: colors.sunken, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, backgroundColor: colors.accent },
  zeroTick: { position: 'absolute', top: 12, width: 2, height: 16, backgroundColor: colors.border, borderRadius: 1 },
  knob: { position: 'absolute', top: 7, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.accent, borderWidth: 3, borderColor: '#fff', shadowColor: '#3C2814', shadowOpacity: 0.3, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 3 },
});
