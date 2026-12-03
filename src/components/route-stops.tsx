import { MapPin } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useCopy } from "../i18n";
import { colors, radius, space } from "../theme/tokens";
import { Copy, styles } from "./ui";

export function RouteStops({
  origin,
  destination,
}: {
  origin?: string;
  destination?: string;
}) {
  const { t } = useCopy();
  if (!origin && !destination) return null;

  return (
    <View>
      {origin ? (
        <View style={routeStyles.row}>
          <View style={routeStyles.rail} accessible={false}>
            <View style={routeStyles.origin} />
            {destination ? <View style={routeStyles.connector} /> : null}
          </View>
          <View style={routeStyles.label}>
            <Copy variant="caption" tone={colors.ink500}>
              {t("pickup")}
            </Copy>
            <Copy strong>{origin}</Copy>
          </View>
        </View>
      ) : null}
      {destination ? (
        <View style={routeStyles.row}>
          <View style={routeStyles.rail} accessible={false}>
            <MapPin size={20} color={colors.navy900} />
          </View>
          <View style={routeStyles.label}>
            <Copy variant="caption" tone={colors.ink500}>
              {t("dropoff")}
            </Copy>
            <Copy strong>{destination}</Copy>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const routeStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: space.sm,
    minHeight: 52,
  },
  rail: { width: 24, alignItems: "center", paddingTop: space.sm },
  origin: {
    width: 12,
    height: 12,
    borderWidth: 3,
    borderColor: colors.teal600,
    borderRadius: radius.pill,
    marginTop: space.xs,
  },
  connector: {
    position: "absolute",
    top: 28,
    bottom: -5,
    width: 2,
    backgroundColor: colors.line200,
  },
  label: { ...styles.grow, paddingVertical: space.xs },
});
