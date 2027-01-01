import { Platform, Vibration } from 'react-native';

/**
 * Item 6 — Haptic Detents (Zero External Dependencies).
 * Triggers a light selection tick on native Android/iOS via built-in Vibration.
 * Safely no-ops on platforms without haptic support (e.g., iOS Safari WebView).
 */
export function triggerSelectionTick(): void {
  try {
    if (Platform.OS === 'android') {
      Vibration.vibrate(10);
    } else if (Platform.OS === 'ios') {
      Vibration.vibrate(5);
    } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(8);
    }
  } catch {
    // Graceful no-op when permission or hardware vibrator is unavailable
  }
}

export function triggerConfirmTick(): void {
  try {
    if (Platform.OS === 'android' || Platform.OS === 'ios') {
      Vibration.vibrate(18);
    } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(14);
    }
  } catch {
    // Graceful no-op
  }
}
