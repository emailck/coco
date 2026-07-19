import type { ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext) => ({
  ...config,
  plugins: [
    ...(config.plugins || []),
    [
      'expo-build-properties',
      {
        android: {
          usesCleartextTraffic: process.env.EXPO_PUBLIC_COCO_ALLOW_CLEARTEXT === 'true',
        },
      },
    ],
  ],
});
