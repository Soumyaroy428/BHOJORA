/**
 * Protected-route helper for screens that require an authenticated customer session
 * (e.g., Checkout, Saved Addresses, Order History mutations).
 * Guest browsing remains unrestricted on Home, Search, Restaurant Details, and Menus.
 */

import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '@/lib/authContext';

export function useRequireAuth() {
  const router = useRouter();
  const auth = useAuth();

  useEffect(() => {
    if (!auth.isBootstrapping && !auth.isAuthenticated) {
      router.replace('/(auth)/login');
    }
  }, [auth.isAuthenticated, auth.isBootstrapping, router]);

  return auth;
}
