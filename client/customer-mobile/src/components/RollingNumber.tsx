import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { motion, useReducedMotion } from '@/config/motion';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

function RollingDigit({
  digit,
  lineHeight,
  style,
}: {
  digit: string;
  lineHeight: number;
  style?: TextStyle;
}) {
  const reducedMotion = useReducedMotion();
  const num = Number(digit);
  const translateY = useRef(new Animated.Value(-num * lineHeight)).current;

  useEffect(() => {
    const target = -num * lineHeight;
    if (reducedMotion) {
      translateY.setValue(target);
      return;
    }
    // Interruptible spring: only the changed digit rolls to its new slot
    Animated.spring(translateY, {
      toValue: target,
      ...motion.smallSpring,
    }).start();
  }, [lineHeight, num, reducedMotion, translateY]);

  return (
    <View style={{ height: lineHeight, overflow: 'hidden' }} accessibilityElementsHidden>
      <Animated.View style={{ transform: [{ translateY }] }}>
        {DIGITS.map((d) => (
          <Text
            key={d}
            style={[style, styles.tabular, { height: lineHeight, lineHeight }]}
            allowFontScaling={false}
          >
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

/**
 * Item 7 — Number Roll.
 * Rolls only digits that changed using tabular-nums fixed width.
 * Screen reader hears the full value once via accessibilityLabel.
 */
export function RollingNumber({
  value,
  style,
  lineHeight = 22,
}: {
  value: string;
  style?: TextStyle;
  lineHeight?: number;
}) {
  const chars = value.split('');

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={value}
      accessibilityLiveRegion="polite"
      style={styles.row}
    >
      {chars.map((char, idx) => {
        const keyFromRight = chars.length - idx;
        if (char >= '0' && char <= '9') {
          return (
            <RollingDigit
              key={`d_${keyFromRight}`}
              digit={char}
              lineHeight={lineHeight}
              style={style}
            />
          );
        }
        return (
          <Text
            key={`s_${keyFromRight}_${char}`}
            style={[style, styles.tabular, { height: lineHeight, lineHeight }]}
            accessibilityElementsHidden
            allowFontScaling={false}
          >
            {char}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
