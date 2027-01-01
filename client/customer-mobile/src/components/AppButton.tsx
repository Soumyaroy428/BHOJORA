import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { motion, useReducedMotion } from '@/config/motion';
import { colors, radii, spacing, touchTarget } from '@/config/theme';

type ButtonVariant = 'primary' | 'secondary' | 'outline';
export type ButtonProgressState = 'idle' | 'loading' | 'success';

interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  /** Optional explicit progress state: shows checkmark ONLY after server confirms success. */
  progressState?: ButtonProgressState;
  successLabel?: string;
  style?: ViewStyle;
}

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  progressState,
  successLabel = 'Done',
  style,
}: AppButtonProps) {
  const effectiveState: ButtonProgressState = progressState ?? (loading ? 'loading' : 'idle');
  const isBusy = effectiveState === 'loading' || effectiveState === 'success';
  const isDisabled = disabled || isBusy;
  const reducedMotion = useReducedMotion();

  const scale = useRef(new Animated.Value(1)).current;
  const checkScale = useRef(new Animated.Value(0)).current;
  const inFlightLockRef = useRef(false);

  useEffect(() => {
    if (effectiveState === 'loading') {
      inFlightLockRef.current = true;
      checkScale.setValue(0);
    } else if (effectiveState === 'success') {
      inFlightLockRef.current = true;
      if (reducedMotion) {
        checkScale.setValue(1);
      } else {
        Animated.spring(checkScale, {
          toValue: 1,
          ...motion.smallSpring,
        }).start();
      }
    } else {
      inFlightLockRef.current = false;
      checkScale.setValue(0);
    }
  }, [checkScale, effectiveState, reducedMotion]);

  const animateTo = (toValue: number) => {
    if (reducedMotion) {
      scale.setValue(1);
      return;
    }
    Animated.spring(scale, {
      toValue,
      ...motion.smallSpring,
    }).start();
  };

  const handlePress = () => {
    // Idempotent guard: five quick taps never send more than one request.
    if (isDisabled || inFlightLockRef.current) {
      return;
    }
    onPress();
  };

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: isDisabled, busy: effectiveState === 'loading' }}
        accessibilityLabel={effectiveState === 'success' ? successLabel : label}
        disabled={isDisabled}
        onPress={handlePress}
        onPressIn={() => {
          if (!isDisabled) animateTo(motion.pressScale);
        }}
        onPressOut={() => animateTo(1)}
        style={({ pressed }) => [
          styles.base,
          variant === 'primary' && styles.primary,
          variant === 'secondary' && styles.secondary,
          variant === 'outline' && styles.outline,
          effectiveState === 'success' && styles.successSurface,
          reducedMotion && pressed && !isDisabled && styles.pressedReduced,
          disabled && !isBusy && styles.disabled,
        ]}
      >
        {effectiveState === 'loading' ? (
          <View style={styles.inlineRow}>
            <ActivityIndicator
              color={variant === 'primary' ? colors.surface : colors.primary}
              size="small"
            />
          </View>
        ) : effectiveState === 'success' ? (
          <Animated.View style={[styles.inlineRow, { transform: [{ scale: checkScale }] }]}>
            <Text style={[styles.label, styles.labelOnPrimary]}>✓ {successLabel}</Text>
          </Animated.View>
        ) : (
          <Text
            style={[
              styles.label,
              variant === 'primary' ? styles.labelOnPrimary : styles.labelOnLight,
            ]}
          >
            {label}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touchTarget.primaryButton,
    borderRadius: radii.input,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  primary: {
    backgroundColor: colors.primary,
  },
  successSurface: {
    backgroundColor: colors.success,
    borderColor: colors.success,
  },
  secondary: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  outline: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  pressedReduced: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.55,
  },
  label: {
    fontSize: 15,
    fontWeight: '700',
  },
  labelOnPrimary: {
    color: colors.surface,
  },
  labelOnLight: {
    color: colors.primary,
  },
});
