import { Cairo_700Bold } from "@expo-google-fonts/cairo/700Bold";
import { Cairo_800ExtraBold } from "@expo-google-fonts/cairo/800ExtraBold";
import { IBMPlexSansArabic_400Regular } from "@expo-google-fonts/ibm-plex-sans-arabic/400Regular";
import { IBMPlexSansArabic_600SemiBold } from "@expo-google-fonts/ibm-plex-sans-arabic/600SemiBold";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { reloadAppAsync } from "expo";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { I18nManager, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider } from "../src/features/auth/session";
import i18n from "../src/i18n";
import { useUi } from "../src/store/ui";
import { colors } from "../src/theme/tokens";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 3000 } },
});

export default function RootLayout() {
  const language = useUi((state) => state.language);
  const [hydrated, setHydrated] = useState(useUi.persist.hasHydrated());
  const [configuredLanguage, setConfiguredLanguage] = useState<
    typeof language | null
  >(null);
  const [loaded, fontError] = useFonts({
    Cairo_700Bold,
    Cairo_800ExtraBold,
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_600SemiBold,
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => useUi.persist.onFinishHydration(() => setHydrated(true)), []);
  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    const rtl = language === "ar";
    void i18n
      .changeLanguage(language)
      .then(async () => {
        if (!active) return;
        if (I18nManager.isRTL !== rtl) {
          I18nManager.allowRTL(rtl);
          I18nManager.forceRTL(rtl);
          await reloadAppAsync("Wasal language changed");
        }
        if (active) setConfiguredLanguage(language);
      })
      .catch(() => {
        if (active) setConfiguredLanguage(language);
      });
    return () => {
      active = false;
    };
  }, [hydrated, language]);

  const ready = Boolean(
    (loaded || fontError) && configuredLanguage === language,
  );
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready)
    return <View style={{ flex: 1, backgroundColor: colors.navy900 }} />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <SessionProvider>
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.sand50 },
              }}
            />
          </SessionProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
