import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, radii, spacing, touchTarget, typography } from '@/config/theme';

interface AppTextInputProps extends Omit<TextInputProps, 'style'> {
  label: string;
  errorText?: string | null;
  helperText?: string | null;
  isPassword?: boolean;
}

export function AppTextInput({
  label,
  errorText,
  helperText,
  isPassword = false,
  ...rest
}: AppTextInputProps) {
  const [hidden, setHidden] = useState(isPassword);
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.field}>
      <Text style={typography.label}>{label}</Text>
      <View
        style={[
          styles.inputWrap,
          focused && styles.inputWrapFocused,
          Boolean(errorText) && styles.inputWrapError,
        ]}
      >
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.ink400}
          secureTextEntry={isPassword && hidden}
          style={styles.input}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          {...rest}
        />
        {isPassword ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            hitSlop={8}
            onPress={() => setHidden((prev) => !prev)}
            style={styles.toggleBtn}
          >
            <Text style={styles.toggleText}>{hidden ? 'Show' : 'Hide'}</Text>
          </Pressable>
        ) : null}
      </View>
      {errorText ? (
        <Text style={styles.errorText} accessibilityRole="alert">
          {errorText}
        </Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: spacing.xs,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget.primaryButton,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.input,
    paddingHorizontal: spacing.md,
  },
  inputWrapFocused: {
    borderColor: colors.primary,
  },
  inputWrapError: {
    borderColor: colors.danger,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: colors.ink950,
    paddingVertical: spacing.sm,
  },
  toggleBtn: {
    paddingLeft: spacing.sm,
    paddingVertical: spacing.xs,
    minHeight: touchTarget.min,
    justifyContent: 'center',
  },
  toggleText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
  },
  helperText: {
    ...typography.caption,
    color: colors.ink600,
  },
});
