import { router } from "expo-router";
import { Repeat2, UserRound } from "lucide-react-native";
import { View } from "react-native";
import { demoMode } from "../../api/client";
import { IconButton, styles } from "../../components/ui";
import { useCopy } from "../../i18n";
import { useUi } from "../../store/ui";
import { colors } from "../../theme/tokens";

export function RouteActions() {
  const { t } = useCopy();
  const { role, setRole } = useUi();
  return (
    <View style={styles.row}>
      {demoMode ? (
        <IconButton
          dark
          framed
          label={t("switchRole")}
          onPress={() => {
            const next = role === "rider" ? "driver" : "rider";
            setRole(next);
            router.replace(next === "rider" ? "/rider" : "/driver");
          }}
        >
          <Repeat2 color={colors.white} size={22} />
        </IconButton>
      ) : null}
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
