import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bhojora.delivery',
  appName: 'Bhojora Rider',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#F7F1E6',
  },
};

export default config;
