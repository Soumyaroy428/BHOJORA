import React from 'react';
import { Tabs } from 'expo-router';
import { GlidingTabBar } from '@/components/GlidingTabBar';
import { colors } from '@/config/theme';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <GlidingTabBar {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.ink950,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="search" options={{ title: 'Search' }} />
      <Tabs.Screen name="orders" options={{ title: 'Orders' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
