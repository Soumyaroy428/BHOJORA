import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { motion, useReducedMotion } from '@/config/motion';
import { colors, radii, spacing } from '@/config/theme';

/**
 * Delays showing skeletons for 200ms so fast responses show zero skeleton flash.
 */
export function useDelayedLoading(loading: boolean, delayMs = motion.skeletonDelayMs): boolean {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!loading) {
      setShow(false);
      return;
    }
    const timer = setTimeout(() => setShow(true), delayMs);
    return () => clearTimeout(timer);
  }, [loading, delayMs]);

  return loading && show;
}

function ShimmerBar({
  width,
  height,
  borderRadius = radii.tag,
}: {
  width: number | `${number}%`;
  height: number;
  borderRadius?: number;
}) {
  const reducedMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(0.65)).current;

  useEffect(() => {
    if (reducedMotion) {
      opacity.setValue(0.8);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.55, duration: 650, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reducedMotion]);

  return (
    <Animated.View
      style={[
        styles.bar,
        {
          width,
          height,
          borderRadius,
          opacity,
        },
      ]}
    />
  );
}

/**
 * Matches RestaurantCard exact padding, gaps, row heights, and divider
 * so nothing on the page shifts when real content crossfades in.
 */
export function RestaurantCardSkeleton() {
  return (
    <View style={styles.card} aria-hidden accessibilityElementsHidden>
      <View style={styles.topRow}>
        <ShimmerBar width="62%" height={24} />
        <ShimmerBar width={52} height={20} />
      </View>
      <ShimmerBar width="48%" height={22} />
      <ShimmerBar width="32%" height={16} />
      <View style={styles.metaRow}>
        <ShimmerBar width="58%" height={20} />
      </View>
    </View>
  );
}

export function RestaurantListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View style={styles.list} accessibilityRole="progressbar" accessibilityLabel="Loading kitchens">
      {Array.from({ length: count }).map((_, index) => (
        <RestaurantCardSkeleton key={`sk_${index}`} />
      ))}
    </View>
  );
}

/**
 * Crossfades each real card in ~200ms, staggered 50ms after the card before.
 */
export function StaggerFadeIn({ index, children }: { index: number; children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;

  useEffect(() => {
    const delay = reducedMotion ? 0 : Math.min(index, 8) * motion.skeletonStaggerMs;
    const duration = reducedMotion ? motion.reducedMotionFadeMs : motion.skeletonCrossfadeMs;
    const anim = Animated.timing(opacity, {
      toValue: 1,
      duration,
      delay,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [index, opacity, reducedMotion]);

  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  metaRow: {
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  bar: {
    backgroundColor: colors.surfaceAlt,
  },
});
