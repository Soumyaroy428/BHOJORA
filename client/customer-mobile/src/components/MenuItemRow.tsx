import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, typography } from '@/config/theme';
import { formatRupeesFromPaise, type DietaryType } from '@/lib/discoveryApi';

interface MenuItemRowProps {
  title: string;
  description: string;
  pricePaise: number;
  dietaryType: DietaryType;
  subtitle?: string;
  allergenLabels?: string[];
  metaLine?: string;
  customizable?: boolean;
  onPress?: () => void;
  action?: React.ReactNode;
}

const DIETARY_LABEL: Record<DietaryType, string> = {
  PURE_VEG: 'Pure Veg',
  NON_VEG: 'Non-Veg',
  EGG: 'Egg',
};

export function MenuItemRow({
  title,
  description,
  pricePaise,
  dietaryType,
  subtitle,
  allergenLabels,
  metaLine,
  customizable = false,
  onPress,
  action,
}: MenuItemRowProps) {
  const isVeg = dietaryType === 'PURE_VEG';
  const isEgg = dietaryType === 'EGG';

  const details = (
    <>
      <View style={styles.headerRow}>
        <Text style={[typography.label, styles.title]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={styles.price}>{formatRupeesFromPaise(pricePaise)}</Text>
      </View>

      <View style={styles.badgeRow}>
        <View
          style={[
            styles.badge,
            isVeg ? styles.vegBadge : isEgg ? styles.eggBadge : styles.nonVegBadge,
          ]}
        >
          <Text style={[styles.badgeText, isVeg ? styles.vegText : styles.darkText]}>
            {DIETARY_LABEL[dietaryType]}
          </Text>
        </View>
        {customizable ? <Text style={styles.customizableText}>Customizable</Text> : null}
        {subtitle ? (
          <Text style={typography.caption} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {description ? (
        <Text style={typography.caption} numberOfLines={2}>
          {description}
        </Text>
      ) : null}

      {allergenLabels && allergenLabels.length > 0 ? (
        <Text style={styles.allergenText}>Allergens: {allergenLabels.join(', ')}</Text>
      ) : null}

      {metaLine ? <Text style={styles.metaText}>{metaLine}</Text> : null}
    </>
  );

  return (
    <View style={styles.row}>
      {onPress ? (
        <Pressable accessibilityRole="button" onPress={onPress} style={styles.detailsPress}>
          {details}
        </Pressable>
      ) : (
        details
      )}

      {action ? <View style={styles.actionRow}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  title: {
    flex: 1,
    color: colors.ink950,
  },
  price: {
    ...typography.label,
    color: colors.primary,
    fontWeight: '700',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  badge: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: radii.tag,
  },
  vegBadge: {
    backgroundColor: colors.successSoft,
  },
  eggBadge: {
    backgroundColor: colors.accentSoft,
  },
  nonVegBadge: {
    backgroundColor: colors.dangerSoft,
  },
  badgeText: {
    ...typography.caption,
    fontWeight: '700',
  },
  vegText: {
    color: colors.successInk,
  },
  darkText: {
    color: colors.ink800,
  },
  allergenText: {
    ...typography.caption,
    color: colors.ink600,
  },
  metaText: {
    ...typography.caption,
    color: colors.ink800,
    fontWeight: '600',
  },
  detailsPress: {
    gap: spacing.xs,
  },
  customizableText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: spacing.xs,
  },
});
