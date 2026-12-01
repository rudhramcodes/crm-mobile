import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { cn } from '@/utils/cn';

// [track, fill]: the track is a soft tint of the bar's own hue, so it sits right on any surface in both themes.
const TONES = { accent: ['bg-accent/20', 'bg-accent'], success: ['bg-success/20', 'bg-success'], sand: ['bg-accent/20', 'bg-sand'] };
const SIZES = { sm: 'h-1.5', lg: 'h-2.5' }; // sm: in cards and rows; lg: dashboard tiles and bar lists

// The app's one progress bar (DESIGN.md §5, §6). pct 0–100. Fills from 0 on first view (700 ms), then glides to new
// values (400 ms); Reanimated makes both instant under Reduce Motion. `children` sit inside the fill (a bar in a bar).
export function ProgressBar({ pct, tone = 'accent', size = 'sm', className, children, ...props }) {
  const p = Math.min(100, Math.max(0, Number(pct) || 0));
  const w = useSharedValue(0);
  const seen = useRef(false);
  useEffect(() => {
    w.set(withTiming(p, { duration: seen.current ? 400 : 700, easing: Easing.out(Easing.cubic) }));
    seen.current = true;
  }, [p, w]);
  const fill = useAnimatedStyle(() => ({ width: `${w.get()}%` }));
  const [track, bar] = TONES[tone];
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(p) }}
      className={cn('overflow-hidden rounded-full', SIZES[size], track, className)}
      {...props}
    >
      {/* className never goes on the Animated view itself (DESIGN.md §6 NativeWind pitfall). */}
      <Animated.View style={[{ height: '100%' }, fill]}>
        <View className={cn('flex-1 overflow-hidden rounded-full', bar)}>{children}</View>
      </Animated.View>
    </View>
  );
}
