import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppButton } from '@/components/AppButton';
import { motion, useReducedMotion } from '@/config/motion';
import { triggerSelectionTick } from '@/lib/haptics';
import { colors, radii, spacing, touchTarget, typography } from '@/config/theme';
import { formatRupeesFromPaise, type DietaryType, type OutletMenuItem } from '@/lib/discoveryApi';

const DIETARY_LABEL: Record<DietaryType, string> = {
  PURE_VEG: 'Pure Veg',
  NON_VEG: 'Non-Veg',
  EGG: 'Egg',
};

export interface SelectedCustomization {
  selectedVariantOptionIds: string[];
  selectedAddonOptionIds: string[];
  selectionSummary: string;
  estimatedUnitPricePaise: number;
}

interface MenuItemDetailModalProps {
  item: OutletMenuItem | null;
  onClose: () => void;
  onAdd: (item: OutletMenuItem, customization: SelectedCustomization) => void;
}

function buildInitialVariantMap(item: OutletMenuItem | null): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  if (!item) return map;
  for (const group of item.variants ?? []) {
    const available = group.options.filter((opt) => opt.isAvailable);
    const defaults = available
      .filter((opt) => opt.isDefault)
      .slice(0, Math.max(1, group.maxSelections));
    if (defaults.length > 0) {
      map[group.groupId] = defaults.map((opt) => opt.optionId);
    } else if ((group.required || group.minSelections > 0) && available[0]) {
      map[group.groupId] = [available[0].optionId];
    } else {
      map[group.groupId] = [];
    }
  }
  return map;
}

function buildInitialAddonMap(item: OutletMenuItem | null): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  if (!item) return map;
  for (const group of item.addonGroups ?? []) {
    map[group.groupId] = [];
  }
  return map;
}

/**
 * Food item detail & customization modal (CP-06.14 / CP-06.15).
 * Reads real catalog variant/add-on rules; preview price is informative only —
 * authoritative pricing is always computed on the backend.
 */
export function MenuItemDetailModal({ item, onClose, onAdd }: MenuItemDetailModalProps) {
  const [variantSelections, setVariantSelections] = useState<Record<string, string[]>>({});
  const [addonSelections, setAddonSelections] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setVariantSelections(buildInitialVariantMap(item));
    setAddonSelections(buildInitialAddonMap(item));
    setError(null);
  }, [item]);

  const summary = useMemo(() => {
    if (!item) {
      return {
        variantIds: [] as string[],
        addonIds: [] as string[],
        labels: [] as string[],
        unitPricePaise: 0,
      };
    }
    const variantIds: string[] = [];
    const addonIds: string[] = [];
    const labels: string[] = [];
    let extra = 0;

    for (const group of item.variants ?? []) {
      const chosen = new Set(variantSelections[group.groupId] ?? []);
      for (const opt of group.options) {
        if (chosen.has(opt.optionId)) {
          variantIds.push(opt.optionId);
          extra += opt.priceDeltaPaise;
          labels.push(opt.label);
        }
      }
    }
    for (const group of item.addonGroups ?? []) {
      const chosen = new Set(addonSelections[group.groupId] ?? []);
      for (const opt of group.options) {
        if (chosen.has(opt.optionId)) {
          addonIds.push(opt.optionId);
          extra += opt.pricePaise;
          labels.push(`+ ${opt.label}`);
        }
      }
    }

    return {
      variantIds,
      addonIds,
      labels,
      unitPricePaise: item.pricePaise + extra,
    };
  }, [addonSelections, item, variantSelections]);

  const reducedMotion = useReducedMotion();
  const translateY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    translateY.setValue(0);
  }, [item, translateY]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_evt, gesture) => {
          translateY.setValue(Math.max(0, gesture.dy));
        },
        onPanResponderRelease: (_evt, gesture) => {
          const shouldClose = gesture.dy > 110 || gesture.vy > 0.65;
          if (shouldClose) {
            if (reducedMotion) {
              onClose();
              return;
            }
            Animated.timing(translateY, {
              toValue: 480,
              duration: 180,
              useNativeDriver: true,
            }).start(() => onClose());
          } else {
            Animated.spring(translateY, {
              toValue: 0,
              ...motion.largeSpring,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateY, {
            toValue: 0,
            ...motion.largeSpring,
          }).start();
        },
      }),
    [onClose, reducedMotion, translateY],
  );

  const backdropOpacity = translateY.interpolate({
    inputRange: [0, 360],
    outputRange: [1, 0.25],
    extrapolate: 'clamp',
  });

  if (!item) return null;

  const isVeg = item.dietaryType === 'PURE_VEG';
  const isEgg = item.dietaryType === 'EGG';

  const toggleVariant = (groupId: string, optionId: string, maxSelections: number) => {
    setError(null);
    triggerSelectionTick();
    setVariantSelections((prev) => {
      const current = prev[groupId] ?? [];
      if (maxSelections === 1) {
        return { ...prev, [groupId]: [optionId] };
      }
      if (current.includes(optionId)) {
        return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
      }
      if (current.length >= maxSelections) {
        return prev;
      }
      return { ...prev, [groupId]: [...current, optionId] };
    });
  };

  const toggleAddon = (groupId: string, optionId: string, maxSelections: number) => {
    setError(null);
    triggerSelectionTick();
    setAddonSelections((prev) => {
      const current = prev[groupId] ?? [];
      if (current.includes(optionId)) {
        return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
      }
      if (current.length >= maxSelections) {
        setError(`You can select up to ${maxSelections} option(s) in this group.`);
        return prev;
      }
      return { ...prev, [groupId]: [...current, optionId] };
    });
  };

  const handleConfirm = () => {
    for (const group of item.variants ?? []) {
      const count = (variantSelections[group.groupId] ?? []).length;
      const minReq = group.required ? Math.max(1, group.minSelections) : group.minSelections;
      if (count < minReq) {
        setError(`Please select at least ${minReq} option in "${group.name}".`);
        return;
      }
    }
    for (const group of item.addonGroups ?? []) {
      const count = (addonSelections[group.groupId] ?? []).length;
      if (count < group.minSelections) {
        setError(`Please select at least ${group.minSelections} option in "${group.name}".`);
        return;
      }
    }

    onAdd(item, {
      selectedVariantOptionIds: summary.variantIds,
      selectedAddonOptionIds: summary.addonIds,
      selectionSummary: summary.labels.join(' · '),
      estimatedUnitPricePaise: summary.unitPricePaise,
    });
  };

  return (
    <Modal
      visible={Boolean(item)}
      animationType={reducedMotion ? 'fade' : 'slide'}
      transparent
      onRequestClose={onClose}
    >
      <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close dish details"
          style={styles.backdropDismiss}
          onPress={onClose}
        />
        <Animated.View
          style={[
            styles.sheet,
            {
              transform: [{ translateY: reducedMotion ? 0 : translateY }],
            },
          ]}
        >
          <View {...panResponder.panHandlers} style={styles.grabberZone}>
            <View style={styles.grabber} />
          </View>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <View
                style={[
                  styles.badge,
                  isVeg ? styles.vegBadge : isEgg ? styles.eggBadge : styles.nonVegBadge,
                ]}
              >
                <Text style={[styles.badgeText, isVeg ? styles.vegText : styles.darkText]}>
                  {DIETARY_LABEL[item.dietaryType]}
                </Text>
              </View>
              <Text style={typography.heading}>{item.title}</Text>
              <Text style={typography.caption}>
                Base price {formatRupeesFromPaise(item.pricePaise)}
                {item.prepTimeMinutes ? ` · ~${item.prepTimeMinutes} min prep` : ''}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close dish details"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
            {item.description ? <Text style={typography.body}>{item.description}</Text> : null}

            {item.allergenLabels.length > 0 ? (
              <Text style={styles.allergens}>Allergens: {item.allergenLabels.join(', ')}</Text>
            ) : null}

            {(item.variants ?? []).map((group) => {
              const selected = new Set(variantSelections[group.groupId] ?? []);
              const minReq = group.required
                ? Math.max(1, group.minSelections)
                : group.minSelections;
              return (
                <View key={group.groupId} style={styles.group}>
                  <Text style={typography.label}>
                    {group.name}{' '}
                    <Text style={typography.caption}>
                      ({minReq > 0 ? `Required · min ${minReq}` : 'Optional'}
                      {group.maxSelections > 1 ? `, max ${group.maxSelections}` : ''})
                    </Text>
                  </Text>
                  {group.options.map((opt) => {
                    const active = selected.has(opt.optionId);
                    const disabled = !opt.isAvailable;
                    return (
                      <Pressable
                        key={opt.optionId}
                        accessibilityRole={group.maxSelections === 1 ? 'radio' : 'checkbox'}
                        accessibilityState={{ checked: active, disabled }}
                        disabled={disabled}
                        onPress={() =>
                          toggleVariant(group.groupId, opt.optionId, group.maxSelections)
                        }
                        style={[
                          styles.optionRow,
                          active && styles.optionRowActive,
                          disabled && styles.optionDisabled,
                        ]}
                      >
                        <Text style={[typography.body, active && styles.optionTextActive]}>
                          {opt.label}
                          {!opt.isAvailable ? ' (Unavailable)' : ''}
                        </Text>
                        <Text style={styles.optionPrice}>
                          {opt.priceDeltaPaise > 0
                            ? `+${formatRupeesFromPaise(opt.priceDeltaPaise)}`
                            : 'Included'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}

            {(item.addonGroups ?? []).map((group) => {
              const selected = new Set(addonSelections[group.groupId] ?? []);
              return (
                <View key={group.groupId} style={styles.group}>
                  <Text style={typography.label}>
                    {group.name}{' '}
                    <Text style={typography.caption}>
                      (Choose {group.minSelections}–{group.maxSelections})
                    </Text>
                  </Text>
                  {group.options.map((opt) => {
                    const active = selected.has(opt.optionId);
                    const disabled = !opt.isAvailable;
                    return (
                      <Pressable
                        key={opt.optionId}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: active, disabled }}
                        disabled={disabled}
                        onPress={() =>
                          toggleAddon(group.groupId, opt.optionId, group.maxSelections)
                        }
                        style={[
                          styles.optionRow,
                          active && styles.optionRowActive,
                          disabled && styles.optionDisabled,
                        ]}
                      >
                        <Text style={[typography.body, active && styles.optionTextActive]}>
                          {opt.label}
                          {!opt.isAvailable ? ' (Unavailable)' : ''}
                        </Text>
                        <Text style={styles.optionPrice}>
                          +{formatRupeesFromPaise(opt.pricePaise)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}

            {error ? (
              <Text style={styles.errorText} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Text style={typography.caption}>
              Final price verified by backend at cart & checkout
            </Text>
            <AppButton
              label={`Add to cart · ${formatRupeesFromPaise(summary.unitPricePaise)}`}
              onPress={handleConfirm}
            />
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(23, 20, 18, 0.48)',
    justifyContent: 'flex-end',
  },
  backdropDismiss: {
    flex: 1,
  },
  grabberZone: {
    alignItems: 'center',
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.border,
  },
  sheet: {
    maxHeight: '86%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.panel,
    borderTopRightRadius: radii.panel,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  closeBtn: {
    minHeight: touchTarget.min,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  closeText: {
    ...typography.label,
    color: colors.primary,
  },
  body: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  badge: {
    alignSelf: 'flex-start',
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
  allergens: {
    ...typography.caption,
    color: colors.ink600,
  },
  group: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  optionRow: {
    minHeight: touchTarget.min,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
  },
  optionRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  optionDisabled: {
    opacity: 0.5,
  },
  optionTextActive: {
    color: colors.primary,
    fontWeight: '600',
  },
  optionPrice: {
    ...typography.label,
    color: colors.ink800,
  },
  errorText: {
    ...typography.label,
    color: colors.danger,
  },
  footer: {
    padding: spacing.lg,
    gap: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
