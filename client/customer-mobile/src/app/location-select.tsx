import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { ACTIVE_PHASE_1_REGIONS } from '@/config/regions';
import { colors, radii, spacing, typography } from '@/config/theme';

/**
 * 5. Location Selection screen — prepares integration with CP-04 /api/v1/geolocation/serviceability.
 */
export default function LocationSelectScreen() {
  const router = useRouter();

  return (
    <PlaceholderScreen
      badge="CP-04 Ready"
      title="Select Delivery Location"
      description="GPS detection, manual address entry, map pin selection, and saved addresses will connect to /api/v1/geolocation/serviceability in CP-06.06."
      actions={[{ label: 'Back to Home', onPress: () => router.replace('/(tabs)/home') }]}
    >
      <View style={styles.list}>
        <Text style={typography.heading}>Active Phase 1 Regions</Text>
        {ACTIVE_PHASE_1_REGIONS.map((region) => (
          <View key={region.regionId} style={styles.regionRow}>
            <Text style={typography.label}>{region.displayName}</Text>
            <Text style={typography.caption}>{region.regionId}</Text>
          </View>
        ))}
        <Text style={[typography.caption, styles.note]}>
          Kachuberia and Chemaguri–Dhablat remain inactive until separately configured.
        </Text>
      </View>
    </PlaceholderScreen>
  );
}

const styles = StyleSheet.create({
  list: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  regionRow: {
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  note: {
    marginTop: spacing.xs,
    color: colors.ink600,
  },
});
