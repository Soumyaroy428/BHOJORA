import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppButton } from '@/components/AppButton';
import { ScreenContainer } from '@/components/ScreenContainer';
import { colors, radii, spacing, typography } from '@/config/theme';

interface PlaceholderAction {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline';
}

interface PlaceholderScreenProps {
  badge: string;
  title: string;
  description: string;
  actions?: PlaceholderAction[];
  children?: React.ReactNode;
}

export function PlaceholderScreen({
  badge,
  title,
  description,
  actions = [],
  children,
}: PlaceholderScreenProps) {
  return (
    <ScreenContainer scrollable>
      <View style={styles.panel}>
        <Text style={styles.badge}>{badge}</Text>
        <Text style={typography.title}>{title}</Text>
        <Text style={[typography.body, styles.description]}>{description}</Text>
      </View>
      {children}
      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((action) => (
            <AppButton
              key={action.label}
              label={action.label}
              onPress={action.onPress}
              variant={action.variant ?? 'primary'}
            />
          ))}
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  badge: {
    ...typography.caption,
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.tag,
    overflow: 'hidden',
  },
  description: {
    color: colors.ink600,
  },
  actions: {
    gap: spacing.sm,
  },
});
