import { useQueryClient } from "@tanstack/react-query";
import { Redirect, router } from "expo-router";
import { useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { demoMode, rpc, supabase } from "../src/api/client";
import {
  Banner,
  Button,
  Card,
  Copy,
  Screen,
  styles,
} from "../src/components/ui";
import { useProfile, useSession } from "../src/features/auth/session";
import { endDriverSharing } from "../src/features/driver/location-task";
import { stopPickupMonitor } from "../src/features/trip/monitor";
import { useCopy } from "../src/i18n";
import { useSearch, useUi } from "../src/store/ui";
import { colors, fonts } from "../src/theme/tokens";

export default function ProfileScreen() {
  const { t } = useCopy();
  const { session, busy, online } = useSession();
  const profile = useProfile();
  const query = useQueryClient();
  const ui = useUi();
  const [notice, setNotice] = useState<"resetDone" | "error" | null>(null);
  const [saving, setSaving] = useState(false);

  if (!session && !busy) return <Redirect href="/" />;
  const confirm = (
    title: string,
    message: string,
    perform: () => Promise<void>,
  ) =>
    Alert.alert(title, message, [
      { text: t("dismiss"), style: "cancel" },
      {
        text: t("confirm"),
        onPress: () => {
          setSaving(true);
          setNotice(null);
          void perform()
            .catch(() => setNotice("error"))
            .finally(() => setSaving(false));
        },
      },
    ]);

  return (
    <Screen
      title={t("profile")}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))}
    >
      <ScrollView contentContainerStyle={styles.content}>
        {!online ? <Banner message={t("offline")} /> : null}
        {notice ? <Banner message={t(notice)} /> : null}
        <Card>
          <Copy variant="h2">{profile.data?.display_name || t("profile")}</Copy>
          <Copy variant="caption">{t("account")}</Copy>
          <Text
            selectable
            style={{
              color: colors.ink800,
              fontFamily: fonts.bodyLat,
              writingDirection: "ltr",
            }}
          >
            {session?.user.id}
          </Text>
        </Card>
        <Card>
          <Copy variant="h2">{t("language")}</Copy>
          <View style={styles.row}>
            <Button
              label={t("arabic")}
              kind={ui.language === "ar" ? "primary" : "outline"}
              onPress={() => ui.setLanguage("ar")}
            />
            <Button
              label={t("english")}
              kind={ui.language === "en" ? "primary" : "outline"}
              onPress={() => ui.setLanguage("en")}
            />
          </View>
        </Card>
        {demoMode && profile.data?.demo_operator ? (
          <Card>
            <Copy variant="h2">{t("demo")}</Copy>
            <Button
              label={t("reset")}
              disabled={!online}
              busy={saving}
              onPress={() =>
                confirm(t("reset"), t("resetPrompt"), async () => {
                  await rpc("demo_reset");
                  await stopPickupMonitor();
                  await query.invalidateQueries();
                  setNotice("resetDone");
                })
              }
            />
          </Card>
        ) : null}
        <Button
          label={t("signOut")}
          kind="outline"
          disabled={!online}
          busy={saving}
          onPress={() =>
            confirm(t("signOut"), t("signOutPrompt"), async () => {
              await stopPickupMonitor();
              await endDriverSharing();
              const { error } = await supabase.auth.signOut({ scope: "local" });
              if (error) throw error;
              const search = useSearch.getState();
              search.setOrigin(null);
              search.setDestination(null);
              search.setPassengers(1);
              router.replace("/");
            })
          }
        />
      </ScrollView>
    </Screen>
  );
}
