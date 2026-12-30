import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '@/config/theme';
import { AuthProvider } from '@/lib/authContext';
import { CartProvider } from '@/lib/cartContext';
import { LocationProvider } from '@/lib/locationContext';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <LocationProvider>
          <CartProvider>
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: colors.surface },
                headerTintColor: colors.ink950,
                headerTitleStyle: { fontWeight: '700' },
                contentStyle: { backgroundColor: colors.canvas },
                headerShadowVisible: false,
              }}
            >
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="(auth)" options={{ headerShown: false }} />
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="location-select" options={{ title: 'Delivery Location' }} />
              <Stack.Screen name="addresses" options={{ title: 'Saved Addresses' }} />
              <Stack.Screen name="restaurants/index" options={{ title: 'Restaurants' }} />
              <Stack.Screen
                name="restaurants/[restaurantId]/index"
                options={{ title: 'Restaurant Details' }}
              />
              <Stack.Screen name="restaurants/[restaurantId]/menu" options={{ title: 'Menu' }} />
              <Stack.Screen name="cart" options={{ title: 'Cart' }} />
              <Stack.Screen name="checkout" options={{ title: 'Checkout (COD)' }} />
              <Stack.Screen name="orders/[orderId]" options={{ title: 'Order Tracking' }} />
              <Stack.Screen name="support" options={{ title: 'Help & Support' }} />
            </Stack>
          </CartProvider>
        </LocationProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
