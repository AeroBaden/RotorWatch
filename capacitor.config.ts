import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'de.rotorwatch.app',
  appName: 'RotorWatch',
  webDir: 'dist',
  backgroundColor: '#000000',
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_rotorwatch',
      iconColor: '#FFB020',
    },
  },
};

export default config;
