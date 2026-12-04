import { useQueryClient } from "@tanstack/react-query";
import { Redirect } from "expo-router";
import { BusFront, Check, UserRound } from "lucide-react-native";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { configured, demoMode, rpc, supabase } from "../src/api/client";
import { demoAccountId } from "../src/api/demo-data";
import type { Profile } from "../src/api/types";
import { LanguageSelector } from "../src/components/language-selector";
import {
  Banner,
  BrandMark,
  Button,
  Copy,
  Screen,
  styles,
} from "../src/components/ui";
import { useProfile, useSession } from "../src/features/auth/session";
import { useCopy } from "../src/i18n";
import { useUi } from "../src/store/ui";
import { colors, fonts, radius, space } from "../src/theme/tokens";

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
      let userId = demoMode ? demoAccountId : session?.user.id;
      if (!userId) {
        const { data, error } = await supabase.auth.signInAnonymously();
        if (error || !data.user) throw error ?? new Error("Missing session");
        userId = data.user.id;
      }
      const result = await rpc<Profile>("ensure_profile", {
        name: name.trim() || t("demoRiderName"),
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
    <Screen>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={onboarding.page}
      >
        <View style={onboarding.hero}>
          <View pointerEvents="none" style={onboarding.art}>
            <Svg width="100%" height="100%" viewBox="0 0 230 230">
              <Path
                d="M239 23H150Q115 23 115 56v22q0 26-28 26h-10q-33 0-33 29v23q0 32-35 32H-12"
                fill="none"
                stroke={colors.teal700}
                strokeWidth={22}
              />
              <Path
                d="M237 111h-31q-37 0-37 33v24q0 32-31 32H93"
                fill="none"
                stroke={colors.teal500}
                strokeOpacity={0.65}
                strokeWidth={3}
              />
              <Circle
                cx={115}
                cy={70}
                r={8}
                fill={colors.navy900}
                stroke={colors.teal500}
                strokeWidth={3}
              />
              <Circle cx={93} cy={200} r={7} fill={colors.coral500} />
              <Circle
                cx={169}
                cy={154}
                r={6}
                fill={colors.navy900}
                stroke={colors.teal500}
                strokeWidth={3}
              />
            </Svg>
          </View>
          <BrandMark large />
          <View style={onboarding.heroCopy}>
            <Copy variant="display" tone={colors.white}>
              {t("welcome")}
            </Copy>
            <Copy tone={colors.teal50}>{t("tagline")}</Copy>
          </View>
        </View>
        <View style={onboarding.form}>
          {demoMode ? <Banner message={t("demoData")} /> : null}
          {!demoMode && !configured ? (
            <Banner message={t("missingConfig")} />
          ) : null}
          {!online ? <Banner message={t("offline")} /> : null}
          {failed || profile.isError ? <Banner message={t("error")} /> : null}
          <View style={onboarding.field}>
            <Copy variant="caption" strong tone={colors.ink500}>
              {t("language")}
            </Copy>
            <LanguageSelector />
          </View>
          <View style={onboarding.field}>
            <Copy variant="h2">{t("chooseRole")}</Copy>
            <View style={onboarding.roles}>
              {(
                [
                  ["rider", UserRound],
                  ["driver", BusFront],
                ] as const
              ).map(([role, Icon]) => {
                const selected = ui.role === role;
                return (
                  <Pressable
                    key={role}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => ui.setRole(role)}
                    style={({ pressed }) => [
                      onboarding.role,
                      selected && onboarding.selected,
                      pressed && onboarding.pressed,
                    ]}
                  >
                    <View style={onboarding.roleIcons}>
                      <Icon color={colors.teal700} size={24} />
                      {selected ? (
                        <Check color={colors.teal700} size={18} />
                      ) : null}
                    </View>
                    <Copy variant="h3">{t(role)}</Copy>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View style={onboarding.field}>
            <Copy variant="caption" strong tone={colors.ink500}>
              {t("name")}
            </Copy>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={t(demoMode ? "demoRiderName" : "enterName")}
              accessibilityLabel={t("name")}
              maxLength={80}
              autoComplete="given-name"
              placeholderTextColor={colors.ink500}
              style={[
                styles.input,
                {
                  fontFamily: rtl ? fonts.bodyAr : fonts.bodyLat,
                  textAlign: "start",
                },
              ]}
            />
          </View>
          <Button
            label={t(demoMode ? "enterDemo" : "continue")}
            onPress={() => {
              void signIn();
            }}
            busy={signingIn || busy || profile.isLoading}
            disabled={!online || (!demoMode && (!configured || !name.trim()))}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

const onboarding = StyleSheet.create({
  page: { flexGrow: 1 },
  hero: {
    minHeight: 220,
    gap: space.lg,
    justifyContent: "center",
    paddingHorizontal: space.xxl,
    paddingTop: space.md,
    paddingBottom: space.xl,
    backgroundColor: colors.navy900,
    overflow: "hidden",
  },
  art: {
    position: "absolute",
    end: -34,
    bottom: -25,
    width: 214,
    height: 214,
    opacity: 0.62,
  },
  heroCopy: { gap: space.xs },
  form: {
    flexGrow: 1,
    padding: space.lg,
    paddingTop: space.xl,
    paddingBottom: space.xxl,
    gap: space.lg,
    backgroundColor: colors.sand50,
  },
  field: { gap: space.sm },
  roles: { flexDirection: "row", gap: space.md },
  role: {
    flex: 1,
    minHeight: 90,
    justifyContent: "space-between",
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.line200,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    padding: space.md,
  },
  roleIcons: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  selected: { borderColor: colors.teal600, backgroundColor: colors.teal50 },
  pressed: { opacity: 0.7 },
});
