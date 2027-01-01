import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { motion, useReducedMotion } from '@/config/motion';
import { colors, radii, spacing, touchTarget } from '@/config/theme';
import { triggerSelectionTick } from '@/lib/haptics';

interface TabRouteLike {
  key: string;
  name: string;
}

interface GlidingTabBarProps {
  state: {
    index: number;
    routes: TabRouteLike[];
  };
  descriptors: Record<
    string,
    {
      options: {
        title?: string;
        tabBarAccessibilityLabel?: string;
      };
    }
  >;
  navigateToTab: (routeKey: string) => void;
  insets: {
    bottom: number;
  };
}

/**
 * Item 2 — Tab Pill Glide.
 * One shared pill glides smoothly behind the active tab using an interruptible spring.
 * Tapping three tabs quickly redirects the same Animated.Value from its live position.
 */
export function GlidingTabBar({ state, descriptors, navigateToTab, insets }: GlidingTabBarProps) {
  const reducedMotion = useReducedMotion();
  const [barWidth, setBarWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;

  const count = Math.max(1, state.routes.length);
  const horizontalPad = spacing.sm;
  const innerWidth = Math.max(0, barWidth - horizontalPad * 2);
  const slotWidth = innerWidth / count;

  useEffect(() => {
    const targetX = state.index * slotWidth;
    if (reducedMotion || slotWidth === 0) {
      translateX.setValue(targetX);
      return;
    }
    Animated.spring(translateX, {
      toValue: targetX,
      ...motion.smallSpring,
    }).start();
  }, [reducedMotion, slotWidth, state.index, translateX]);

  const handleLayout = (event: LayoutChangeEvent) => {
    setBarWidth(event.nativeEvent.layout.width);
  };

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.bar,
        {
          paddingHorizontal: horizontalPad,
          paddingBottom: Math.max(insets.bottom, spacing.sm),
        },
      ]}
    >
      {slotWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            {
              left: horizontalPad + 4,
              width: Math.max(0, slotWidth - 8),
              transform: [{ translateX }],
            },
          ]}
        />
      ) : null}

      {state.routes.map((route, index) => {
        const descriptor = descriptors[route.key];
        const label = descriptor?.options.title ?? route.name;
        const isFocused = state.index === index;

        const onPress = () => {
          triggerSelectionTick();
          if (!isFocused) {
            navigateToTab(route.key);
          }
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={isFocused ? { selected: true } : {}}
            accessibilityLabel={descriptor?.options.tabBarAccessibilityLabel ?? label}
            onPress={onPress}
            style={styles.tab}
          >
            <Text style={[styles.label, isFocused && styles.labelActive]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    position: 'relative',
  },
  pill: {
    position: 'absolute',
    top: spacing.sm,
    height: touchTarget.min,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  tab: {
    flex: 1,
    minHeight: touchTarget.min,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.ink600,
  },
  labelActive: {
    color: colors.primary,
    fontWeight: '700',
  },
});
