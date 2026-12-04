import { useMutation } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react-native";
import { Alert } from "react-native";
import { asError, demoMode, rpc } from "../../api/client";
import type { Stop } from "../../api/types";
import { Banner, Button, Card, Copy } from "../../components/ui";
import { useCopy } from "../../i18n";
import { colors } from "../../theme/tokens";

type Incident = { id: string; nearest_safe_stop_id: string | null };

export function SafeStopAssistance({
  stops,
  online,
}: {
  stops: Stop[];
  online: boolean;
}) {
  const { t, language } = useCopy();
  const send = useMutation({ mutationFn: () => rpc<Incident>("trigger_sos") });
  const stop = stops.find(({ id }) => id === send.data?.nearest_safe_stop_id);
  const confirm = () =>
    Alert.alert(t("safeStopTitle"), t("safeStopConfirm"), [
      { text: t("dismiss"), style: "cancel" },
      { text: t("confirm"), onPress: () => send.mutate() },
    ]);
  return (
    <Card>
      <Copy variant="h2">{t("safeStopTitle")}</Copy>
      <Copy variant="bodySm" tone={colors.ink500}>
        {t(demoMode ? "safeStopDemoHelp" : "safeStopHelp")}
      </Copy>
      <Button
        driver
        kind="danger"
        icon={ShieldAlert}
        label={t("holdSos")}
        accessibilityHint={t("holdSosHint")}
        onPress={confirm}
        onLongPress={() => send.mutate()}
        delayLongPress={3000}
        busy={send.isPending}
        disabled={!online}
      />
      {send.data ? (
        <Banner
          message={
            stop
              ? t("safeStopRecorded", {
                  stop: language === "ar" ? stop.name_ar : stop.name_en,
                })
              : t("incidentRecorded")
          }
        />
      ) : null}
      {send.isError ? (
        <Banner
          message={t(
            asError(send.error).includes("LOCATION_UNAVAILABLE")
              ? "safeStopNoLocation"
              : "error",
          )}
        />
      ) : null}
    </Card>
  );
}
