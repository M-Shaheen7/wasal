import { router } from "expo-router";
import { BusFront, MapPin, UserRound } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { Copy, IconButton } from "../../components/ui";
import { useCopy } from "../../i18n";
import { useUi } from "../../store/ui";
import { colors, radius, space } from "../../theme/tokens";

export function RouteActions({ mode }: { mode: "rider" | "driver" }) {
  const { t } = useCopy();
  const setRole = useUi((state) => state.setRole);
  const next = mode === "rider" ? "driver" : "rider";
  const ModeIcon = next === "driver" ? BusFront : MapPin;

  return (
    <View style={styles.actions}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(
          next === "driver" ? "switchToDriver" : "switchToRider",
        )}
        onPress={() => {
          setRole(next);
          router.replace(next === "driver" ? "/driver" : "/rider");
        }}
        style={({ pressed }) => [styles.modeButton, pressed && styles.pressed]}
      >
        <ModeIcon color={colors.white} size={20} />
        <Copy strong variant="bodySm" tone={colors.white}>
          {t(next)}
        </Copy>
      </Pressable>
      <IconButton
        dark
        framed
        label={t("profile")}
        onPress={() => router.push("/profile")}
      >
        <UserRound color={colors.white} size={22} />
      </IconButton>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", alignItems: "center", gap: space.sm },
  modeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.teal700,
  },
  pressed: { backgroundColor: colors.teal700 },
});
