import { MapPin } from "lucide-react-native";
import { View } from "react-native";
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
import { colors } from "../../theme/tokens";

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
    <Card>
      <View style={styles.row}>
        <LineChip code={line.code} color={line.color} />
        <TransitIcon type={line.type} />
        <Copy>{t(line.type)}</Copy>
        {candidate.is_simulated ? (
          <Copy variant="caption">{t("sim")}</Copy>
        ) : null}
      </View>
      <Copy variant="bodySm">
        {language === "ar" ? line.name_ar : line.name_en}
      </Copy>
      <Copy variant="h1">
        {t("eta", {
          min: number(candidate.eta_min_s / 60),
          max: number(candidate.eta_max_s / 60),
        })}
      </Copy>
      <View style={styles.row}>
        <SeatIndicator
          seats={candidate.seats_free}
          full={candidate.seats_free < party}
        />
        <Copy variant="caption">
          {t(candidate.is_simulated ? "estimated" : "live")}
        </Copy>
      </View>
      {candidate.is_stale ? (
        <Copy variant="caption">{t("lessReliable")}</Copy>
      ) : null}
      {pickup ? (
        <View style={styles.row}>
          <MapPin size={20} color={colors.coral500} />
          <Copy>{language === "ar" ? pickup.name_ar : pickup.name_en}</Copy>
          <Copy variant="caption">
            {t("walk", { countText: number(walkMinutes(candidate.walk_m)) })}
          </Copy>
        </View>
      ) : null}
      <Copy variant="bodySm">
        {line.fare_egp_est === null
          ? t("fareUnknown")
          : t("fare", { amount: number(line.fare_egp_est) })}
      </Copy>
      {candidate.is_simulated ? (
        <Copy variant="bodySm">{t("simOnly")}</Copy>
      ) : (
        <Button
          label={t("request")}
          disabled={!online || !candidate.can_request}
          busy={busy}
          onPress={onRequest}
        />
      )}
    </Card>
  );
}
