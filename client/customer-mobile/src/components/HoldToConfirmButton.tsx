import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { motion, useReducedMotion } from '@/config/motion';
import { colors, radii, spacing, touchTarget } from '@/config/theme';
import { triggerConfirmTick } from '@/lib/haptics';

interface HoldToConfirmButtonProps {
  label: string;
  holdHint?: string;
  confirmDialogTitle?: string;
  confirmDialogMessage?: string;
  durationMs?: number;
  disabled?: boolean;
  loading?: boolean;
  onConfirm: () => void;
}

/**
 * Item 9 — Hold to Confirm (1 second fill using compositor transform translateX).
 * Quick tap never confirms. Letting go early empties the bar and does nothing.
 * Screen reader / keyboard users get a standard native confirmation dialog via accessibility action.
 */
export function HoldToConfirmButton({
  label,
  holdHint = 'Hold 1s to confirm',
  confirmDialogTitle = 'Confirm Action',
  confirmDialogMessage = 'Are you sure you want to proceed?',
  durationMs = 1000,
  disabled = false,
  loading = false,
  onConfirm,
}: HoldToConfirmButtonProps) {
  const reducedMotion = useReducedMotion();
  const [width, setWidth] = useState(320);
  const [holding, setHolding] = useState(false);

  const progress = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const firedRef = useRef(false);
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  const isDisabled = disabled || loading;

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextW = event.nativeEvent.layout.width;
    if (nextW > 0) setWidth(nextW);
  };

  const resetFill = () => {
    animRef.current?.stop();
    animRef.current = null;
    setHolding(false);
    Animated.timing(progress, {
      toValue: 0,
      duration: 140,
      useNativeDriver: true,
    }).start();
    if (!reducedMotion) {
      Animated.spring(scale, { toValue: 1, ...motion.smallSpring }).start();
    }
  };

  const handlePressIn = () => {
    if (isDisabled) return;
    firedRef.current = false;
    setHolding(true);
    if (!reducedMotion) {
      Animated.spring(scale, { toValue: motion.pressScale, ...motion.smallSpring }).start();
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: durationMs,
      useNativeDriver: true,
    });
    animRef.current = anim;
    anim.start(({ finished }) => {
      if (finished && !firedRef.current) {
        firedRef.current = true;
        setHolding(false);
        if (!reducedMotion) {
          Animated.spring(scale, { toValue: 1, ...motion.smallSpring }).start();
        }
        triggerConfirmTick();
        onConfirm();
      }
    });
  };

  const handlePressOut = () => {
    if (!firedRef.current) {
      resetFill();
    }
  };

  const handleAccessibleActivate = () => {
    if (isDisabled) return;
    Alert.alert(confirmDialogTitle, confirmDialogMessage, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Confirm', onPress: onConfirm },
    ]);
  };

  const fillTranslateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-width, 0],
  });

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}. ${holdHint}`}
        accessibilityHint="Press and hold for one second, or use activate action for a confirmation dialog."
        accessibilityState={{ disabled: isDisabled, busy: loading }}
        accessibilityActions={[{ name: 'activate', label: confirmDialogTitle }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'activate') {
            handleAccessibleActivate();
          }
        }}
        disabled={isDisabled}
        onLayout={handleLayout}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[styles.track, isDisabled && styles.disabled]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.fill,
            {
              width,
              transform: [{ translateX: fillTranslateX }],
            },
          ]}
        />
        <View style={styles.content} pointerEvents="none">
          {loading ? (
            <ActivityIndicator color={colors.surface} size="small" />
          ) : (
            <Text style={styles.label}>{holding ? 'Keep holding…' : `${label}`}</Text>
          )}
          {!loading && !disabled ? <Text style={styles.hint}>{holdHint}</Text> : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  track: {
    minHeight: touchTarget.primaryButton + 4,
    borderRadius: radii.input,
    backgroundColor: colors.primary,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.success,
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  label: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.surface,
  },
  hint: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.accentSoft,
  },
  disabled: {
    opacity: 0.55,
  },
});
