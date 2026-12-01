import { useQueryClient } from "@tanstack/react-query";
import { Redirect } from "expo-router";
import { useState } from "react";
import { Image, ScrollView, TextInput, View } from "react-native";
import { configured, rpc, supabase } from "../src/api/client";
import {
  Banner,
  Button,
  Card,
  Copy,
  Screen,
  styles,
} from "../src/components/ui";
import { useProfile, useSession } from "../src/features/auth/session";
import { useCopy } from "../src/i18n";
import { useUi } from "../src/store/ui";
import { fonts } from "../src/theme/tokens";

export default function Onboarding() {
  const { t, rtl } = useCopy();
  const ui = useUi();
  const { session, busy, online } = useSession();
  const profile = useProfile();
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signIn() {
    setFailed(false);
    setSigningIn(true);
    try {
      let userId = session?.user.id;
      if (!userId) {
        const { data, error } = await supabase.auth.signInAnonymously();
        if (error || !data.user) throw error ?? new Error("Missing session");
        userId = data.user.id;
      }
      const result = await rpc("ensure_profile", {
        name: name.trim(),
        language: ui.language,
      });
      await client.cancelQueries({ queryKey: ["profile", userId] });
      client.setQueryData(["profile", userId], result);
    } catch {
      setFailed(true);
    } finally {
      setSigningIn(false);
    }
  }

  if (profile.data)
    return <Redirect href={ui.role === "driver" ? "/driver" : "/rider"} />;

  return (
    <Screen title={t("brand")}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Image
          source={require("../assets/brand/splash.png")}
          style={{ width: 58, height: 58 }}
        />
        <Copy variant="display">{t("welcome")}</Copy>
        <Copy>{t("tagline")}</Copy>
        {!configured ? <Banner message={t("missingConfig")} /> : null}
        {!online ? <Banner message={t("offline")} /> : null}
        {failed || profile.isError ? <Banner message={t("error")} /> : null}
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
        <Card>
          <Copy variant="h2">{t("chooseRole")}</Copy>
          <View style={styles.row}>
            <Button
              label={t("rider")}
              kind={ui.role === "rider" ? "primary" : "outline"}
              onPress={() => ui.setRole("rider")}
            />
            <Button
              label={t("driver")}
              kind={ui.role === "driver" ? "primary" : "outline"}
              onPress={() => ui.setRole("driver")}
            />
          </View>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={t("enterName")}
            accessibilityLabel={t("name")}
            maxLength={80}
            autoComplete="given-name"
            style={[
              styles.input,
              {
                fontFamily: rtl ? fonts.bodyAr : fonts.bodyLat,
                textAlign: rtl ? "right" : "left",
              },
            ]}
          />
          <Button
            label={t("continue")}
            onPress={() => {
              void signIn();
            }}
            busy={signingIn || busy || profile.isLoading}
            disabled={!configured || !online || !name.trim()}
          />
        </Card>
      </ScrollView>
    </Screen>
  );
}
