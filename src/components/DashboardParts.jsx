import { Children, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import Svg, { Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import Animated, { Easing, Extrapolation, interpolate, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import { ArrowUpRight } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Card } from './Card';
import { ProgressBar } from './ProgressBar';
import { BRAND_METAS } from '@/constants';
import { useTheme } from '@/constants/theme';
import { smoothPath } from '@/utils/charts';
import { cn } from '@/utils/cn';

const AnimatedPath = Animated.createAnimatedComponent(Path);

export const shortDate = (d) => new Date(d).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
const monthLabel = (ym, month = 'short') => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-IN', { month, year: month === 'long' ? 'numeric' : undefined });

// "₹12.35L" → ['₹', '12.35', 'L'], "68%" → ['', '68', '%'], "—" → ['', '—', '']: the digits big, the symbol and unit smaller.
export const splitNumber = (value) => {
  const m = String(value ?? '').match(/^(\D*?)(-?[\d.,]+)(\D*)$/);
  return m ? m.slice(1) : ['', String(value ?? ''), ''];
};

// KpiTiles two to a row. Plain rows, not flex-wrap: Yoga mis-measures a wrapped grid of stretched tiles and the next
// card overlaps the second row. An odd last tile gets an empty partner so it keeps half width.
export function TileGrid({ children }) {
  const tiles = Children.toArray(children).filter(Boolean);
  const rows = [];
  for (let i = 0; i < tiles.length; i += 2) rows.push(tiles.slice(i, i + 2));
  return (
    <View className="gap-3">
      {rows.map((r, i) => (
        <View key={i} className="flex-row gap-3">{r}{r.length === 1 && <View className="flex-1" />}</View>
      ))}
    </View>
  );
}

// A titled card for one chart or list; `action` adds the round ↗ that opens its full screen (and is its a11y label).
export function Section({ title, sub, action, onAction, children, className }) {
  return (
    <Card className={cn('gap-4', className)}>
      <View className="flex-row items-start gap-3">
        <View className="flex-1">
          <Text className="font-display-regular text-title">{title}</Text>
          {!!sub && <Text className="text-sm text-muted">{sub}</Text>}
        </View>
        {!!action && <ArrowButton onPress={onAction} label={action} />}
      </View>
      {children}
    </Card>
  );
}

// Horizontal bars, one series, every row labelled, so it needs no legend. rows: [{ key, label, value, display? }]
export function BarList({ rows, max }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <View className="gap-3">
      {rows.map((r) => (
        <View key={r.key} className="gap-1.5" accessible accessibilityLabel={`${r.label}, ${r.display ?? r.value}`}>
          <View className="flex-row justify-between gap-3">
            <Text numberOfLines={1} className="flex-1 text-sm">{r.label}</Text>
            <Text className="font-body-semibold text-sm tabular-nums">{r.display ?? r.value}</Text>
          </View>
          <ProgressBar pct={(r.value / top) * 100} size="lg" />
        </View>
      ))}
    </View>
  );
}

// Big Goldenbook number with the ₹ and unit smaller, as separate texts on one baseline: nesting the Manrope ₹ inside
// the Goldenbook number pushes the digits up and clips them on iOS. Goldenbook has no ₹ glyph.
export function Numeral({ value, suffix, alert, className }) {
  const [pre, num, unit] = splitNumber(value);
  return (
    <View className={cn('flex-row items-baseline', className)}>
      {!!pre && <Text className="font-body-semibold text-xl text-muted">{pre}</Text>}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} className={cn('shrink font-display text-[34px] leading-[40px] tabular-nums', alert ? 'text-danger' : 'text-ink')}>{num}</Text>
      {!!unit && <Text className={cn('font-display-regular text-2xl', alert ? 'text-danger' : 'text-ink')}>{unit}</Text>}
      {!!suffix && <Text className="font-display-regular text-xl tabular-nums text-muted"> {suffix}</Text>}
    </View>
  );
}

// Round ↗ on Home cards. Without onPress it's only a hint inside a tappable card, so screen readers skip it.
export function ArrowButton({ onPress, label, small }) {
  const theme = useTheme();
  const size = small ? 'h-8 w-8' : 'h-10 w-10';
  if (!onPress) {
    return (
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden className={cn(size, 'items-center justify-center rounded-full border border-line')}>
        <ArrowUpRight size={small ? 15 : 18} strokeWidth={1.8} color={theme.ink} />
      </View>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={label} hitSlop={6} className={cn(size, 'items-center justify-center rounded-full border border-line bg-surface')}>
      <ArrowUpRight size={18} strokeWidth={1.8} color={theme.ink} />
    </Pressable>
  );
}

// A share in a KPI tile: the % and label, then a progress bar. pct 0–100.
export function SplitBar({ pct, label }) {
  const p = Math.min(100, Math.max(0, Math.round(pct || 0)));
  return (
    <View className="gap-2" accessible accessibilityLabel={`${p}% ${label}`}>
      <Text className="text-xs text-muted"><Text className="font-body-semibold text-xs text-ink tabular-nums">{p}%</Text> {label}</Text>
      <ProgressBar pct={p} size="lg" />
    </View>
  );
}

// Area chart geometry: the bubble row, a gap, the plot, then the month initials. PAD_X keeps the end dots in the card.
// The bubble and initials cap text at 130% (DESIGN.md §3's minimum) so they stay inside these fixed bands.
const TIP_H = 48, TIP_W = 104, GAP = 10, PLOT_H = 150, AXIS_H = 28, PAD_X = 8, PAD_T = 8, DOT = 12, FONT_MAX = 1.3;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

// A monthly series as an area chart (DESIGN.md §5): a 2px ochre line over a soft wash, scaled from zero, drawn in on
// first view. Touch and drag across it (or tap) to read a month: a crosshair snaps to the nearest month with a
// haptic tick and the bubble shows its value. The latest month shows until then, so no value is touch-only; screen
// readers swipe up/down through the months. Scrubbing runs on the UI thread; React only re-renders when the month changes.
export function AreaChart({ months, value, short }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const [active, setActive] = useState(months.length - 1);
  const [scrub, setScrub] = useState(false);
  const n = months.length;
  const at = Math.min(active, n - 1);
  const top = Math.max(1, ...months.map(value));
  const step = n > 1 ? (w - PAD_X * 2) / (n - 1) : 0;
  const pts = months.map((m, i) => ({ x: n > 1 ? PAD_X + i * step : w / 2, y: PAD_T + (1 - value(m) / top) * (PLOT_H - PAD_T) }));
  const { d, len } = smoothPath(pts);
  const area = n > 1 ? `${d}L${pts[n - 1].x},${PLOT_H}L${pts[0].x},${PLOT_H}Z` : '';
  const m = months[at];
  const { x, y } = pts[at] || { x: 0, y: PLOT_H };
  const tipX = Math.min(Math.max(x - TIP_W / 2, 0), Math.max(0, w - TIP_W));

  // One draw-in on first view; Reanimated makes it instant under Reduce Motion.
  const draw = useSharedValue(0);
  useEffect(() => { draw.set(withTiming(1, { duration: 700, easing: EASE_OUT })); }, [draw]);
  const lineProps = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - draw.get()) }));
  const washProps = useAnimatedProps(() => ({ opacity: draw.get() }));
  const marks = useAnimatedStyle(() => ({ opacity: interpolate(draw.get(), [0.6, 1], [0, 1], Extrapolation.CLAMP) }));

  // The finger picks the nearest month on the UI thread; JS hears about it only when the month changes.
  const idx = useSharedValue(at);
  useEffect(() => { idx.set(at); }, [at, idx]);
  const pick = (i) => { setActive(i); Haptics.selectionAsync(); };
  const select = (px) => {
    'worklet';
    const i = Math.min(n - 1, Math.max(0, Math.round((px - PAD_X) / (step || 1))));
    if (i !== idx.get()) { idx.set(i); scheduleOnRN(pick, i); }
  };
  // Horizontal drags scrub; vertical ones fail fast so the screen still scrolls.
  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    failOffsetY: [-12, 12],
    onActivate: (e) => { 'worklet'; scheduleOnRN(setScrub, true); select(e.x); },
    onUpdate: (e) => { 'worklet'; select(e.x); },
    onFinalize: () => { 'worklet'; scheduleOnRN(setScrub, false); },
  });
  const tap = useTapGesture({ onActivate: (e) => { 'worklet'; select(e.x); } });
  const gesture = useCompetingGestures(pan, tap);

  // Snapping between months glides (transform/opacity only); the dot lifts while a finger is on the chart.
  const glide = { transitionProperty: ['transform', 'opacity'], transitionDuration: reduced ? 0 : 180, transitionTimingFunction: 'ease-out' };
  const plotTop = TIP_H + GAP;
  return (
    <GestureDetector gesture={gesture}>
      <View
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={{ height: plotTop + PLOT_H + AXIS_H }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Revenue by month"
        accessibilityValue={{ text: `${monthLabel(m.month, 'long')}: ${short(m)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => setActive(Math.min(n - 1, Math.max(0, at + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}
      >
        {w > 0 && (
          <>
            <Svg width={w} height={PLOT_H} style={{ position: 'absolute', top: plotTop }}>
              <Defs>
                <LinearGradient id="area-wash" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={theme.accent} stopOpacity={0.22} />
                  <Stop offset="1" stopColor={theme.accent} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Line x1={0} x2={w} y1={PLOT_H - 0.5} y2={PLOT_H - 0.5} stroke={theme.line} strokeWidth={1} />
              <AnimatedPath d={area} fill="url(#area-wash)" animatedProps={washProps} />
              {/* Android rejects a zero-length dash, and one month has no line to dash. */}
              <AnimatedPath d={d} fill="none" stroke={theme.accent} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={len ? [len, len] : undefined} animatedProps={lineProps} />
            </Svg>
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, marks]}>
              <Animated.View style={{ position: 'absolute', top: TIP_H, width: 1, height: GAP + PLOT_H, backgroundColor: theme.muted, opacity: scrub ? 0.6 : 0.3, transform: [{ translateX: x - 0.5 }], ...glide }} />
              <Animated.View style={{ position: 'absolute', top: plotTop - DOT / 2, left: -DOT / 2, width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 2, borderColor: theme.surface, backgroundColor: theme.accent, transform: [{ translateX: x }, { translateY: y }, { scale: scrub ? 1.35 : 1 }], ...glide }} />
              <Animated.View style={{ position: 'absolute', top: 0, width: TIP_W, height: TIP_H, transform: [{ translateX: tipX }], ...glide }}>
                <View className="flex-1 items-center justify-center rounded-2xl bg-brown dark:bg-beige">
                  <Text numberOfLines={1} maxFontSizeMultiplier={FONT_MAX} className="text-[11px] text-beige/70 dark:text-brown/70">{monthLabel(m.month)} {m.month.slice(0, 4)}</Text>
                  <Text numberOfLines={1} maxFontSizeMultiplier={FONT_MAX} className="font-body-semibold text-sm text-beige tabular-nums dark:text-brown">{short(m)}</Text>
                </View>
              </Animated.View>
            </Animated.View>
            {pts.map((p, i) => (
              <Text
                key={months[i].month}
                maxFontSizeMultiplier={FONT_MAX}
                style={{ position: 'absolute', top: plotTop + PLOT_H + 6, left: p.x - 12, width: 24, textAlign: 'center' }}
                className={cn('text-xs', i === at ? 'font-body-semibold text-ink' : 'text-muted')}
              >
                {monthLabel(months[i].month)[0]}
              </Text>
            ))}
          </>
        )}
      </View>
    </GestureDetector>
  );
}

// Counts by stage as one segmented bar and a two-column legend: reads faster than a ring.
export function SegmentBar({ items }) {
  const total = items.reduce((n, s) => n + s.count, 0);
  return (
    <View className="gap-4">
      <View className="h-2.5 flex-row gap-1">
        {total ? items.filter((s) => s.count).map((s) => <View key={s.key} className={cn('rounded-full', s.dot)} style={{ flex: s.count }} />) : <View className="flex-1 rounded-full bg-accent/20" />}
      </View>
      <Legend items={items} />
    </View>
  );
}

// Dot, label and count in two columns, under a SegmentBar or DotGrid.
export function Legend({ items }) {
  return (
    <View className="flex-row flex-wrap gap-y-2.5">
      {items.map((s) => (
        <View key={s.key} className="w-1/2 flex-row items-center gap-2 pr-4">
          <View className={cn('h-2.5 w-2.5 rounded-full', s.dot)} />
          <Text numberOfLines={1} className="flex-1 text-sm text-muted">{s.label}</Text>
          <Text className="font-body-semibold text-sm tabular-nums">{s.count}</Text>
        </View>
      ))}
    </View>
  );
}

// One dot per person, coloured by group in order; the rest are empty.
// shortcut: caps at 120 dots (then each dot is several people); fine for a team this size.
export function DotGrid({ groups, total }) {
  const per = Math.max(1, Math.ceil(total / 120));
  const n = Math.ceil(total / per);
  const dots = groups.flatMap((g) => Array.from({ length: Math.round(g.count / per) }, () => g.dot)).slice(0, n);
  while (dots.length < n) dots.push('bg-line');
  return (
    <View className="flex-row flex-wrap gap-1.5" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {dots.map((d, i) => <View key={i} className={cn('h-3.5 w-3.5 rounded-full', d)} />)}
    </View>
  );
}

// Home KPI tile: label and ↗, the number, then an optional small visual and a muted line pinned to the bottom.
export function KpiTile({ label, value, suffix, sub, alert, onPress, children }) {
  return (
    <Card onPress={onPress} accessibilityLabel={[label, value, suffix, sub].filter(Boolean).join(', ')} className={cn('flex-1 gap-3 p-4', alert && 'border-transparent bg-danger/10')}>
      <View className="flex-row items-start gap-2">
        <Text numberOfLines={2} className="flex-1 font-body-medium text-sm">{label}</Text>
        {onPress && <ArrowButton small />}
      </View>
      <Numeral value={value} suffix={suffix} alert={alert} />
      {children}
      {!!sub && <Text numberOfLines={1} className={cn('mt-auto text-xs', alert ? 'text-danger' : 'text-muted')}>{sub}</Text>}
    </Card>
  );
}

// Activity row: icon tile, title, description, date on the right.
export function ActivityRow({ icon: Icon, title, description, right, onPress }) {
  const theme = useTheme();
  const Box = onPress ? Pressable : View;
  return (
    <Box onPress={onPress} haptic={false} className="min-h-[56px] flex-row items-center gap-3 py-2">
      <View className="h-10 w-10 items-center justify-center rounded-xl bg-surface-2">
        <Icon size={18} color={theme.ink} />
      </View>
      <View className="flex-1">
        <Text numberOfLines={1} className="font-body-medium">{title}</Text>
        {!!description && <Text numberOfLines={1} className="text-sm text-muted">{description}</Text>}
      </View>
      {right}
    </Box>
  );
}

// Venture logo, or its initial on sand when it has none.
export function BrandMark({ brand, size = 40 }) {
  const meta = BRAND_METAS[brand] || { label: brand, initial: brand?.[0]?.toUpperCase() };
  const box = { width: size, height: size, borderRadius: size * 0.3 };
  // Logos sit inset in the same tile as the initials, so a wide mark (Aghori's eye) never touches the edge.
  if (meta.logo) {
    return (
      <View style={box} className="items-center justify-center overflow-hidden bg-surface-2">
        <Image source={{ uri: meta.logo }} style={{ width: size * 0.72, height: size * 0.72 }} contentFit="contain" accessibilityLabel={meta.label} />
      </View>
    );
  }
  return (
    <View style={box} className="items-center justify-center bg-sand">
      <Text style={{ fontSize: size * 0.42 }} className="font-display text-brown">{meta.initial}</Text>
    </View>
  );
}
