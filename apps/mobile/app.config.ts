// app.json holds what every build shares. This file changes only what must differ so the development,
// preview and production builds can all be installed on one phone at the same time: each gets its own
// app id, name, link scheme and icon tag. eas.json sets APP_VARIANT per build profile; no value = production.
import type { ConfigContext, ExpoConfig } from 'expo/config';

type Variant = 'development' | 'preview' | 'production';
const raw = process.env.APP_VARIANT;
const variant: Variant = raw === 'development' || raw === 'preview' ? raw : 'production';

const BY_VARIANT: Record<Variant, { idSuffix: string; name: string; scheme: string; icon: string }> = {
  production: { idSuffix: '', name: 'Uncollos', scheme: 'uncollos', icon: './assets/images/android-icon-foreground.png' },
  preview: { idSuffix: '.preview', name: 'Uncollos Preview', scheme: 'uncollos-preview', icon: './assets/images/android-icon-foreground-preview.png' },
  development: { idSuffix: '.dev', name: 'Uncollos Dev', scheme: 'uncollos-dev', icon: './assets/images/android-icon-foreground-dev.png' },
};

export default ({ config }: ConfigContext): ExpoConfig => {
  const v = BY_VARIANT[variant];
  return {
    ...config,
    name: v.name,
    slug: config.slug ?? 'uncollos', // the same slug and EAS project for every variant
    scheme: v.scheme,
    // An update goes only to builds with the same runtime version. UNCOLLOS_RUNTIME_VERSION lets one update be sent to the older build still on a phone.
    runtimeVersion: process.env.UNCOLLOS_RUNTIME_VERSION ?? config.runtimeVersion,
    // EAS cloud builds write the update channel themselves; a build made on this PC does not, so it is set here.
    // Without it the app never asks for updates. The channel name is the variant name, as in eas.json.
    updates: { ...config.updates, requestHeaders: { 'expo-channel-name': variant } },
    ios: { ...config.ios, bundleIdentifier: `${config.ios?.bundleIdentifier}${v.idSuffix}` },
    android: {
      ...config.android,
      package: `${config.android?.package}${v.idSuffix}`,
      adaptiveIcon: { ...config.android?.adaptiveIcon, foregroundImage: v.icon },
    },
    plugins: [...(config.plugins ?? []), ['expo-dev-client', { addGeneratedScheme: variant === 'development' }]],
  };
};
