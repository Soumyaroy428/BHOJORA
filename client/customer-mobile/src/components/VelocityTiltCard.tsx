import React, { useMemo, useRef } from 'react';
import { Animated, PanResponder, View, type ViewStyle } from 'react-native';
import { motion, useReducedMotion } from '@/config/motion';

const MAX_TILT_DEG = 12;

interface VelocityTiltCardProps {
  children: React.ReactNode;
  style?: ViewStyle;
}

/**
 * Item 5 — Velocity Tilt (<= 12 deg).
 * Only captures clearly horizontal drags (|dx| > |dy| * 1.4) so vertical page scrolling
 * with a finger on the photo continues smoothly. Springs back on release.
 */
export function VelocityTiltCard({ children, style }: VelocityTiltCardProps) {
  const reducedMotion = useReducedMotion();
  const tilt = useRef(new Animated.Value(0)).current;
  const shiftX = useRef(new Animated.Value(0)).current;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) => {
          if (reducedMotion) return false;
          return Math.abs(gesture.dx) > 10 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4;
        },
        onPanResponderMove: (_evt, gesture) => {
          const clampedTilt = Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, gesture.vx * 10));
          tilt.setValue(clampedTilt);
          shiftX.setValue(Math.max(-18, Math.min(18, gesture.dx * 0.25)));
        },
        onPanResponderRelease: () => {
          Animated.parallel([
            Animated.spring(tilt, { toValue: 0, ...motion.smallSpring }),
            Animated.spring(shiftX, { toValue: 0, ...motion.smallSpring }),
          ]).start();
        },
        onPanResponderTerminate: () => {
          Animated.parallel([
            Animated.spring(tilt, { toValue: 0, ...motion.smallSpring }),
            Animated.spring(shiftX, { toValue: 0, ...motion.smallSpring }),
          ]).start();
        },
      }),
    [reducedMotion, shiftX, tilt],
  );

  const rotate = tilt.interpolate({
    inputRange: [-MAX_TILT_DEG, MAX_TILT_DEG],
    outputRange: [`-${MAX_TILT_DEG}deg`, `${MAX_TILT_DEG}deg`],
  });

  if (reducedMotion) {
    return <View style={style}>{children}</View>;
  }

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={[
        style,
        {
          transform: [{ perspective: 800 }, { translateX: shiftX }, { rotate }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
