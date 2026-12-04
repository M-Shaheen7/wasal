import { useQueryClient } from "@tanstack/react-query";
import { Redirect, router } from "expo-router";
import { Globe2, LogOut, RotateCcw, UserRound } from "lucide-react-native";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { demoMode, demoResetEnabled, rpc, supabase } from "../src/api/client";
import { signOutDemo } from "../src/api/demo";
import { LanguageSelector } from "../src/components/language-selector";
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
import { colors, fonts, radius, space } from "../src/theme/tokens";

export default function ProfileScreen() {
  const { t } = useCopy();
  const { session, busy, online } = useSession();
  const profile = useProfile();
  const query = useQueryClient();
  const role = useUi((state) => state.role);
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
        <View style={profileStyles.identity}>
          <View style={profileStyles.identityRow}>
            <View style={profileStyles.avatar}>
              <UserRound color={colors.white} size={26} />
            </View>
            <View style={styles.grow}>
              <Copy variant="h2" tone={colors.white}>
                {profile.data?.display_name || t("profile")}
              </Copy>
              <Copy variant="bodySm" tone={colors.teal50}>
                {t(role)}
              </Copy>
            </View>
          </View>
          {!demoMode && session?.user.id ? (
            <View style={profileStyles.account}>
              <Copy variant="caption" strong tone={colors.ink500}>
                {t("account")}
              </Copy>
              <Text
                selectable
                style={{
                  color: colors.ink800,
                  fontFamily: fonts.bodyLat,
                  writingDirection: "ltr",
                  textAlign: "left",
                }}
              >
                {session?.user.id}
              </Text>
            </View>
          ) : null}
        </View>
        <Card>
          <View style={styles.row}>
            <Globe2 size={20} color={colors.teal700} />
            <Copy variant="h2">{t("language")}</Copy>
          </View>
          <LanguageSelector />
        </Card>
        {demoResetEnabled && profile.data?.demo_operator ? (
          <Card>
            <Copy variant="h2">{t("demo")}</Copy>
            {demoMode ? (
              <Copy tone={colors.ink500}>{t("demoData")}</Copy>
            ) : null}
            <Button
              icon={RotateCcw}
              kind="outline"
              label={t("reset")}
              disabled={!online}
              busy={saving}
              onPress={() =>
                confirm(t("reset"), t("resetPrompt"), async () => {
                  await rpc("demo_reset");
                  await stopPickupMonitor();
                  if (demoMode) clearSearch();
                  await query.invalidateQueries();
                  setNotice("resetDone");
                })
              }
            />
          </Card>
        ) : null}
        <Button
          icon={LogOut}
          label={t("signOut")}
          kind="danger"
          disabled={!online}
          busy={saving}
          onPress={() =>
            confirm(
              t("signOut"),
              t(demoMode ? "demoSignOutPrompt" : "signOutPrompt"),
              async () => {
                await stopPickupMonitor();
                if (demoMode) {
                  signOutDemo();
                  query.clear();
                } else {
                  await endDriverSharing();
                  const { error } = await supabase.auth.signOut({
                    scope: "local",
                  });
                  if (error) throw error;
                }
                clearSearch();
                router.replace("/");
              },
            )
          }
        />
      </ScrollView>
    </Screen>
  );
}

function clearSearch() {
  const search = useSearch.getState();
  search.setOrigin(null);
  search.setDestination(null);
  search.setPassengers(1);
}

const profileStyles = StyleSheet.create({
  identity: {
    padding: space.lg,
    gap: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.navy900,
  },
  identityRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.teal700,
    alignItems: "center",
    justifyContent: "center",
  },
  account: {
    backgroundColor: colors.teal50,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.xs,
  },
});
