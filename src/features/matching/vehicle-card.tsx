import { Clock3, Footprints, MapPin, Ticket } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { demoMode } from "../../api/client";
import type { Candidate, Line, Stop } from "../../api/types";
import {
  Button,
  Card,
  Copy,
  LineChip,
  SeatIndicator,
  styles,
} from "../../components/ui";
import { TransitIcon } from "../../components/transit-icon";
import { useCopy } from "../../i18n";
import { walkMinutes } from "../../lib/geo";
import { colors, radius, space } from "../../theme/tokens";

export function VehicleCard({
  candidate,
  line,
  pickup,
  party,
  online,
  busy,
  onRequest,
}: {
  candidate: Candidate;
  line: Line;
  pickup?: Stop;
  party: number;
  online: boolean;
  busy?: boolean;
  onRequest: () => void;
}) {
  const { t, number, language } = useCopy();
  return (
    <Card style={vehicleStyles.card}>
      <View style={vehicleStyles.top}>
        <LineChip code={line.code} color={line.color} />
        <View style={[styles.grow, styles.row]}>
          <TransitIcon type={line.type} size={19} />
          <Copy variant="bodySm" tone={colors.ink500}>
            {t(line.type)}
          </Copy>
        </View>
        {candidate.is_simulated ? (
          <Copy
            variant="caption"
            strong
            tone={colors.white}
            style={vehicleStyles.sim}
          >
            {t("sim")}
          </Copy>
        ) : null}
      </View>
      <Copy variant="h3">
        {language === "ar" ? line.name_ar : line.name_en}
      </Copy>
      <View style={vehicleStyles.stats}>
        <View style={vehicleStyles.eta}>
          <View style={styles.row}>
            <Clock3 size={15} color={colors.teal700} />
            <Copy variant="caption" strong tone={colors.teal700}>
              {t("pickupEta")}
            </Copy>
          </View>
          <Copy variant="h1" tone={colors.navy900} style={vehicleStyles.time}>
            {t("eta", {
              min: number(candidate.eta_min_s / 60),
              max: number(candidate.eta_max_s / 60),
            })}
          </Copy>
        </View>
        <View style={vehicleStyles.availability}>
          <SeatIndicator
            seats={candidate.seats_free}
            full={candidate.seats_free < party}
          />
          <Copy variant="caption" tone={colors.ink500}>
            {t(candidate.is_simulated ? "estimated" : "live")}
          </Copy>
        </View>
      </View>
      {candidate.is_stale ? (
        <Copy variant="caption">{t("lessReliable")}</Copy>
      ) : null}
      {pickup ? (
        <View style={vehicleStyles.pickup}>
          <View style={vehicleStyles.pin}>
            <MapPin size={19} color={colors.navy900} />
          </View>
          <View style={styles.grow}>
            <Copy strong>
              {language === "ar" ? pickup.name_ar : pickup.name_en}
            </Copy>
            <View style={styles.row}>
              <Footprints size={15} color={colors.ink500} />
              <Copy variant="caption" tone={colors.ink500}>
                {t("walk", {
                  countText: number(walkMinutes(candidate.walk_m)),
                })}
              </Copy>
            </View>
          </View>
        </View>
      ) : null}
      <Copy variant="bodySm" tone={colors.ink500}>
        {line.fare_egp_est === null
          ? t("fareUnknown")
          : t("fare", { amount: number(line.fare_egp_est) })}
      </Copy>
      {candidate.is_simulated && !demoMode ? (
        <Copy variant="bodySm">{t("simOnly")}</Copy>
      ) : (
        <Button
          icon={Ticket}
          label={t("request")}
          disabled={!online || !candidate.can_request}
          busy={busy}
          onPress={onRequest}
        />
      )}
    </Card>
  );
}

const vehicleStyles = StyleSheet.create({
  card: { gap: space.md },
  top: { flexDirection: "row", alignItems: "center", gap: space.sm },
  sim: {
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.navy900,
    overflow: "hidden",
    writingDirection: "ltr",
  },
  stats: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.teal50,
  },
  eta: { flexGrow: 1, gap: space.xs },
  time: { fontVariant: ["tabular-nums"] },
  availability: { gap: space.xs },
  pickup: { flexDirection: "row", alignItems: "center", gap: space.md },
  pin: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.coral50,
  },
});
