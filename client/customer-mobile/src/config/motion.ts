import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * ONE FEEL — Unified React Native Motion Tokens (Zero External Dependencies)
 * Springs, not fixed timings, for everything a finger can touch.
 * Small settles ~300ms, large settles ~500ms, minimal/no bounce.
 */
export const motion = {
  pressScale: 0.97,
  reducedMotionFadeMs: 160,
  skeletonDelayMs: 200,
  skeletonCrossfadeMs: 200,
  skeletonStaggerMs: 50,
  smallSpring: {
    damping: 26,
    stiffness: 320,
    mass: 0.9,
    useNativeDriver: true,
  },
  largeSpring: {
    damping: 28,
    stiffness: 180,
    mass: 1.0,
    useNativeDriver: true,
  },
} as const;

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) {
          setReduced(Boolean(enabled));
        }
      })
      .catch(() => {
        // Default false if platform query unavailable
      });

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReduced(Boolean(enabled));
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  return reduced;
}
