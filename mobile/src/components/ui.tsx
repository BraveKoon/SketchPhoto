import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import type { AdjustmentId, Adjustments } from '../shared/adjust';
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
 * Horizontal slider whose whole drag runs on the UI thread — dragging causes NO React render:
 *  - touches come from gesture-handler (UI thread) and write shared values only;
 *  - the knob and the fill move with `transform` (one of the props Reanimated writes straight to the native
 *    view; `left` / `width` would force a Fabric commit every frame);
 *  - the preview stand-in (`live` / `gpuOn`, see gpuPreview.ts) reads the same shared values;
 *  - the parent hears about the value ONCE, when the finger lifts (so undo gets one step and the exact
 *    preview is computed once). Only the small number label re-renders, at most every LABEL_MS.
 * The gesture object is created once (re-creating it per render makes gesture-handler re-attach it mid-drag).
 * Snaps to 0 near the middle of a bipolar range with a haptic tick.
 */
const KNOB_HIT = 28; // px from knob centre that still grabs it
const LABEL_MS = 80;

function SliderImpl({ id, label, value, min, max, live, gpuOn, onChange, onStart, onEnd, onReset }: {
  id: AdjustmentId; label: string; value: number; min: number; max: number;
  live: SharedValue<Adjustments>; gpuOn: SharedValue<boolean>;
  onChange: (v: number) => void; onStart: () => void; onEnd: () => void; onReset: () => void;
}) {
  const span = max - min;
  const bipolar = min < 0;
  const zeroAt = (0 - min) / span;
  const [shown, setShown] = useState(value);
  const dragging = useRef(false);
  const cb = useRef({ onChange, onStart, onEnd });
  cb.current = { onChange, onStart, onEnd };

  const w = useSharedValue(1);
  const ratio = useSharedValue((value - min) / span);
  const startRatio = useSharedValue(0);
  const started = useSharedValue(false);
  const cur = useSharedValue(value);
  const lastLabel = useSharedValue(0);

  // Follow the parent's value when we are not the one moving it (undo, presets, reset, other photo).
  useEffect(() => {
    if (dragging.current) return;
    cur.value = value; ratio.value = (value - min) / span; setShown(value);
  }, [value, min, span, cur, ratio]);

  // JS-thread hooks, called from the UI thread (begin / end of a drag, label, haptic tick).
  const beginJS = useCallback(() => { dragging.current = true; cb.current.onStart(); }, []);
  const labelJS = useCallback((v: number) => setShown(v), []);
  const endJS = useCallback((v: number) => {
    dragging.current = false; setShown(v); cb.current.onChange(v); cb.current.onEnd();
  }, []);
  const tickJS = useCallback(() => { Haptics.selectionAsync().catch(() => {}); }, []);

  const pan = useMemo(() => {
    const move = (r: number) => {
      'worklet';
      let v = Math.round(min + Math.min(1, Math.max(0, r)) * span);
      if (min < 0 && Math.abs(v) <= 2) v = 0;
      if (v === cur.value) return;
      if (v === 0) scheduleOnRN(tickJS);
      cur.value = v;
      ratio.value = (v - min) / span;
      live.value = { ...live.value, [id]: v };
      const now = Date.now();
      if (now - lastLabel.value >= LABEL_MS) { lastLabel.value = now; scheduleOnRN(labelJS, v); }
    };
    // Knob-only: a touch counts only if it lands on the knob; taps/drags elsewhere on the track
    // fail this gesture (so the page can scroll and the value never jumps).
    return Gesture.Pan()
      .minDistance(0)
      .activeOffsetX([-4, 4])
      .failOffsetY([-16, 16])
      .shouldCancelWhenOutside(false)
      .onTouchesDown((e, state) => {
        'worklet';
        const t = e.allTouches[0];
        if (!t || Math.abs(t.x - ratio.value * w.value) > KNOB_HIT) { state.fail(); }
      })
      .onStart(() => {
        'worklet';
        started.value = true;
        startRatio.value = ratio.value;
        gpuOn.value = true;
        scheduleOnRN(beginJS);
      })
      .onUpdate((e) => {
        'worklet';
        move(startRatio.value + e.translationX / w.value);
      })
      .onFinalize(() => {
        'worklet';
        if (!started.value) return;
        started.value = false;
        scheduleOnRN(endJS, cur.value);
      });
  }, [id, min, span, live, gpuOn, w, ratio, startRatio, started, cur, lastLabel, beginJS, labelJS, endJS, tickJS]);

  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: ratio.value * w.value - 13 }] }));
  // Fill = a full-width bar scaled/shifted with transform (centre-anchored): width W at left L → scaleX W/w, translateX L + W/2 - w/2.
  const fillStyle = useAnimatedStyle(() => {
    const left = bipolar ? Math.min(ratio.value, zeroAt) : 0;
    const width = bipolar ? Math.abs(ratio.value - zeroAt) : ratio.value;
    return { transform: [{ translateX: (left + width / 2 - 0.5) * w.value }, { scaleX: Math.max(width, 0.0001) }] };
  });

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
      <GestureDetector gesture={pan}>
        <View
          onLayout={(e) => { w.value = Math.max(1, e.nativeEvent.layout.width); }}
          accessible accessibilityRole="adjustable" accessibilityLabel={label}
          accessibilityValue={{ min, max, now: value }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 5 : -5)}
          style={styles.track}
        >
          <View pointerEvents="none" style={styles.rail}>
            <Animated.View style={[styles.fill, fillStyle]} />
          </View>
          {bipolar && <View pointerEvents="none" style={[styles.zeroTick, { left: `${zeroAt * 100}%`, marginLeft: -1 }]} />}
          <Animated.View pointerEvents="none" style={[styles.knob, knobStyle]} />
        </View>
      </GestureDetector>
    </View>
  );
}

/** Re-renders only when what it shows changes — parent re-renders (new callback identities) are ignored. */
export const Slider = React.memo(SliderImpl, (a, b) =>
  a.id === b.id && a.label === b.label && a.min === b.min && a.max === b.max && a.value === b.value
  && a.live === b.live && a.gpuOn === b.gpuOn);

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
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.accent },
  zeroTick: { position: 'absolute', top: 12, width: 2, height: 16, backgroundColor: colors.border, borderRadius: 1 },
  knob: { position: 'absolute', left: 0, top: 7, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.accent, borderWidth: 3, borderColor: '#fff', shadowColor: '#3C2814', shadowOpacity: 0.3, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 3 },
});
