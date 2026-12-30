import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { ScreenContainer } from '@/components/ScreenContainer';
import { colors, radii, spacing, typography } from '@/config/theme';

/**
 * 2. Branded Welcome screen — Gangasagar Phase 1 entry point (guest browsing allowed).
 */
export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <ScreenContainer style={styles.container}>
      <View style={styles.hero}>
        <Image
          source={require('../../../assets/logo.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Bhojora logo"
        />
        <Text style={styles.title}>Fresh Gangasagar meals, delivered with care.</Text>
        <Text style={typography.body}>
          Order from active kitchens serving Krishnanagar, Rudranagar Bazar, and Kalibazar. Cash on
          Delivery is available by default.
        </Text>
        <View style={styles.codTag}>
          <Text style={styles.codText}>Phase 1 · Cash on Delivery</Text>
        </View>
      </View>

      <View style={styles.actions}>
        <AppButton
          label="Select delivery location"
          onPress={() => router.push('/location-select')}
        />
        <AppButton
          label="Login or Register"
          variant="outline"
          onPress={() => router.push('/(auth)/login')}
        />
        <AppButton
          label="Continue as guest"
          variant="secondary"
          onPress={() => router.replace('/(tabs)/home')}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'space-between',
  },
  hero: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.md,
  },
  logo: {
    width: 88,
    height: 88,
    borderRadius: radii.panel,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    color: colors.ink950,
  },
  codTag: {
    alignSelf: 'flex-start',
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  codText: {
    ...typography.caption,
    color: colors.successInk,
    fontWeight: '700',
  },
  actions: {
    gap: spacing.sm,
  },
});
