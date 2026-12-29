/**
 * Secure token persistence backed by OS-encrypted storage (Android Keystore / iOS Keychain).
 * Never stores tokens in unencrypted AsyncStorage or plain files.
 */

import * as SecureStore from 'expo-secure-store';
import type { AuthTokens } from '@/types/api';

const ACCESS_TOKEN_KEY = 'bhojora.customer.access_token';
const REFRESH_TOKEN_KEY = 'bhojora.customer.refresh_token';

export async function getStoredAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
}

export async function getStoredRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

export async function saveStoredTokens(
  tokens: Pick<AuthTokens, 'accessToken' | 'refreshToken'>,
): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_TOKEN_KEY, tokens.accessToken),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refreshToken),
  ]);
}

export async function clearStoredTokens(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
  ]);
}
