const config = {
  appId: 'com.cafebeauty.app',
  appName: 'cafebioty',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  ios: {
    contentInset: 'always',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#E27396',
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#FAF7FA',
      overlaysWebView: false,
    },
    Camera: {
      permissions: ['camera'],
    },
  },
};

export default config;
