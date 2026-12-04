import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Share2, ShieldOff } from "lucide-react-native";
import { Share } from "react-native";
import { demoMode, publicKey, rpc, supabaseUrl } from "../../api/client";
import type { Line, Position, Stop, Trip } from "../../api/types";
import { Banner, Button, Card, Copy } from "../../components/ui";
import { useCopy } from "../../i18n";
import { colors } from "../../theme/tokens";
import { demoShareLink, isBrowserPublicKey, liveShareLink } from "./share-link";

export function TripSafetyShare({
  trip,
  line,
  pickup,
  dropoff,
  position,
  online,
}: {
  trip: Trip;
  line: Line;
  pickup: Stop;
  dropoff: Stop;
  position?: Position;
  online: boolean;
}) {
  const { t, language } = useCopy();
  const client = useQueryClient();
  const queryKey = ["tripShare", trip.id];
  const available =
    demoMode ||
    (supabaseUrl.startsWith("https://") && isBrowserPublicKey(publicKey));
  const share = useQuery({
    queryKey,
    enabled: !demoMode && available,
    queryFn: () => rpc<boolean>("trip_share_active", { request_id: trip.id }),
    refetchInterval: 30_000,
  });
  const send = useMutation({
    mutationFn: async () => {
      let url: string;
      if (demoMode) {
        url = demoShareLink(trip, line, pickup, dropoff, position, language);
      } else {
        const token = await rpc<string | null>("create_share_link", {
          request_id: trip.id,
        });
        if (!token) throw new Error("TRIP_SHARE_UNAVAILABLE");
        client.setQueryData(queryKey, true);
        url = liveShareLink(supabaseUrl, publicKey, token, language);
      }
      await Share.share({
        message: `${t(demoMode ? "shareDemoMessage" : "shareTripMessage")}\n${url}`,
      });
    },
  });
  const stop = useMutation({
    mutationFn: () => rpc("stop_trip_share", { request_id: trip.id }),
    onSuccess: () => client.setQueryData(queryKey, false),
  });
  const busy = send.isPending || stop.isPending;
  return (
    <Card>
      <Copy variant="h2">{t("safetySharing")}</Copy>
      <Copy variant="bodySm" tone={colors.ink500}>
        {t(
          !available
            ? "shareNeedsHttps"
            : demoMode
              ? "shareDemoDescription"
              : "shareTripDescription",
        )}
      </Copy>
      <Button
        kind="outline"
        icon={Share2}
        label={t(demoMode ? "shareDemo" : "shareTrip")}
        onPress={() => send.mutate()}
        busy={send.isPending}
        disabled={!available || !online || busy}
      />
      {share.data ? (
        <Button
          kind="danger"
          icon={ShieldOff}
          label={t("stopSharingTrip")}
          busy={stop.isPending}
          disabled={!online || busy}
          onPress={() => stop.mutate()}
        />
      ) : null}
      {send.isError || stop.isError ? (
        <Banner message={t("shareError")} />
      ) : null}
    </Card>
  );
}
