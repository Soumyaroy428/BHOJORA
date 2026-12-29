import React, { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LoadingState } from '@/components/StateViews';
import { ScreenContainer } from '@/components/ScreenContainer';
import { colors, spacing, typography } from '@/config/theme';
import { useAuth } from '@/lib/authContext';

/**
 * 1. Splash screen — waits for encrypted session bootstrap, then routes to Welcome.
 */
export default function SplashScreen() {
  const router = useRouter();
  const { isBootstrapping, isAuthenticated } = useAuth();

  useEffect(() => {
    if (isBootstrapping) {
      return;
    }
    const timer = setTimeout(() => {
      router.replace(isAuthenticated ? '/(tabs)/home' : '/(auth)/welcome');
    }, 350);
    return () => clearTimeout(timer);
  }, [isAuthenticated, isBootstrapping, router]);

  return (
    <ScreenContainer style={styles.container}>
      <View style={styles.brand}>
        <Image
          source={require('../../assets/logo.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Bhojora logo"
        />
        <Text style={typography.title}>Bhojora</Text>
        <Text style={[typography.body, styles.subtitle]}>Gangasagar Food Delivery</Text>
      </View>
      <LoadingState message="Preparing your delivery experience…" />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  brand: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  logo: {
    width: 96,
    height: 96,
  },
  subtitle: {
    color: colors.ink600,
  },
});
