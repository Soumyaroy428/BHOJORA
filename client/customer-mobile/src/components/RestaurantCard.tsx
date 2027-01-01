import React, { useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { motion, useReducedMotion } from '@/config/motion';
import { colors, radii, spacing, typography } from '@/config/theme';
import { formatRupeesFromPaise, type ServiceableRestaurant } from '@/lib/discoveryApi';

interface RestaurantCardProps {
  restaurant: ServiceableRestaurant;
  onPress: () => void;
}

export function RestaurantCard({ restaurant, onPress }: RestaurantCardProps) {
  const reducedMotion = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (toValue: number) => {
    if (reducedMotion) {
      scale.setValue(1);
      return;
    }
    Animated.spring(scale, { toValue, ...motion.smallSpring }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${restaurant.name}, ${restaurant.estimatedMinutes} minutes, delivery ${formatRupeesFromPaise(restaurant.deliveryFeePaise)}`}
        onPress={onPress}
        onPressIn={() => animateTo(motion.pressScale)}
        onPressOut={() => animateTo(1)}
        style={({ pressed }) => [styles.card, reducedMotion && pressed && styles.pressed]}
      >
        <View style={styles.topRow}>
          <Text style={[typography.heading, styles.name]} numberOfLines={1}>
            {restaurant.name}
          </Text>
          <View style={[styles.statusBadge, !restaurant.isOpenNow && styles.statusClosed]}>
            <Text style={[styles.statusText, !restaurant.isOpenNow && styles.statusTextClosed]}>
              {restaurant.isOpenNow ? 'Open' : 'Closed'}
            </Text>
          </View>
        </View>

        <Text style={typography.body} numberOfLines={1}>
          {restaurant.cuisines.length > 0 ? restaurant.cuisines.join(' · ') : 'Local kitchen'}
        </Text>

        <Text style={typography.caption} numberOfLines={1}>
          {restaurant.locality}
        </Text>

        <View style={styles.metaRow}>
          <Text style={styles.metaItem}>{restaurant.estimatedMinutes} min</Text>
          <Text style={styles.metaDivider}>•</Text>
          <Text style={styles.metaItem}>{restaurant.distanceKm.toFixed(1)} km</Text>
          <Text style={styles.metaDivider}>•</Text>
          <Text style={styles.metaItem}>
            {formatRupeesFromPaise(restaurant.deliveryFeePaise)} delivery
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  pressed: {
    opacity: 0.82,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  name: {
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.tag,
    backgroundColor: colors.successSoft,
  },
  statusClosed: {
    backgroundColor: colors.surfaceAlt,
  },
  statusText: {
    ...typography.caption,
    color: colors.successInk,
    fontWeight: '700',
  },
  statusTextClosed: {
    color: colors.ink600,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  metaItem: {
    ...typography.label,
    color: colors.ink800,
  },
  metaDivider: {
    ...typography.caption,
    color: colors.ink400,
  },
});
