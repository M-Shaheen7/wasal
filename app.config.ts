import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "Wasal",
  slug: "wasal",
  scheme: "wasal",
  version: "0.1.0",
  orientation: "portrait",
  icon: "./assets/brand/icon.png",
  android: {
    package: "org.wasal.cairo",
    adaptiveIcon: {
      foregroundImage: "./assets/brand/adaptive.png",
      backgroundColor: "#087F73",
    },
  },
  ios: { bundleIdentifier: "org.wasal.cairo" },
  extra: { supportsRTL: true },
  plugins: [
    "expo-router",
    ["expo-splash-screen", { image: "./assets/brand/splash.png", backgroundColor: "#0A2E36", imageWidth: 140 }],
    ["expo-localization", { supportedLocales: { android: ["ar", "en"], ios: ["ar", "en"] } }],
    ["expo-location", { isAndroidBackgroundLocationEnabled: true, isAndroidForegroundServiceEnabled: true }],
    ["expo-notifications", { sounds: ["./assets/sounds/request.wav"] }],
    "@maplibre/maplibre-react-native",
  ],
};

export default config;
