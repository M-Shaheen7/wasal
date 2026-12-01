import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  View,
} from "react-native";
import { rpc } from "../../src/api/client";
import {
  emptyNetwork,
  searchArgs,
  useNetwork,
  usePositions,
  useTrip,
  useTripSearch,
  useVehicles,
} from "../../src/api/queries";
import type { TripStatus } from "../../src/api/types";
import {
  Banner,
  Button,
  Card,
  Copy,
  LineChip,
  Screen,
  styles,
} from "../../src/components/ui";
import { useSession } from "../../src/features/auth/session";
import { MapView } from "../../src/features/map/map-view";
import { notificationPermission } from "../../src/features/trip/alert-task";
import {
  startPickupMonitor,
  stopPickupMonitor,
  supportsPickupMonitor,
} from "../../src/features/trip/monitor";
import { Stepper } from "../../src/features/trip/stepper";
import { useCopy, type Message } from "../../src/i18n";
import { secondsUntil } from "../../src/lib/geo";
import { useClock } from "../../src/lib/use-clock";
import { useSearch } from "../../src/store/ui";
import { colors } from "../../src/theme/tokens";

const title = {
  searching: "waiting",
  accepted: "reserved",
  approaching: "approaching",
  at_pickup: "at_pickup",
  onboard: "onboard",
  completed: "completed",
  cancelled: "cancelled",
  expired: "noAnswer",
  no_show: "no_show",
} satisfies Record<TripStatus, Message>;

export default function TripScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const { t, number, language } = useCopy();
  const session = useSession();
  const client = useQueryClient();
  const tripQuery = useTrip(id);
  const trip = tripQuery.data;
  const networkQuery = useNetwork(Boolean(session.session));
  const network = networkQuery.data ?? emptyNetwork;
  const positions = usePositions(Boolean(session.session));
  const vehicles = useVehicles(Boolean(session.session));
  const vehicleLines = useMemo(
    () =>
      new Map(vehicles.data?.map((vehicle) => [vehicle.id, vehicle.line_id])),
    [vehicles.data],
  );
  const search = useSearch();
  const now = useClock();
  const [monitoring, setMonitoring] = useState(false);
  const [monitorFailed, setMonitorFailed] = useState(false);

  const countdown = trip ? secondsUntil(trip.expires_at, now) : 0;
  const status =
    trip?.status === "searching" && countdown === 0 ? "expired" : trip?.status;
  const waitingForPickup =
    status === "searching" ||
    status === "accepted" ||
    status === "approaching" ||
    status === "at_pickup";
  useEffect(() => {
    if (status && !waitingForPickup) void stopPickupMonitor();
  }, [status, waitingForPickup]);

  const retryArgs =
    status === "expired" && search.origin && search.destination
      ? searchArgs(
          search.origin.coordinates,
          search.destination.coordinates,
          search.passengers,
        )
      : null;
  const next = useTripSearch(retryArgs);
  const alternative = next.data?.vehicles.find(
    (vehicle) =>
      vehicle.can_request &&
      vehicle.vehicle_id !== trip?.vehicle_id &&
      !search.excluded.includes(vehicle.vehicle_id),
  );
  const retry = useMutation({
    mutationFn: () =>
      rpc<string>("request_seat", {
        ...retryArgs,
        target_vehicle: alternative?.vehicle_id,
      }),
    onSuccess: async (target) => {
      if (trip) search.exclude(trip.vehicle_id);
      await client.invalidateQueries({ queryKey: ["activeTrip"] });
      router.replace({ pathname: "/trip/[id]", params: { id: target } });
    },
    onError: () => {
      void next.refetch();
    },
  });
  const advance = useMutation({
    mutationFn: ({
      status: to,
      reason,
    }: {
      status: TripStatus;
      reason?: string;
    }) =>
      rpc("advance_trip", {
        request_id: id,
        to_status: to,
        ...(reason ? { reason } : {}),
      }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["trip", id] }),
        client.invalidateQueries({ queryKey: ["activeTrip"] }),
      ]);
    },
  });

  if (!session.session && !session.busy) return <Redirect href="/" />;
  const cancel = () =>
    Alert.alert(t("cancel"), t("reason"), [
      {
        text: t("plansChanged"),
        onPress: () =>
          advance.mutate({ status: "cancelled", reason: "plans_changed" }),
      },
      {
        text: t("other"),
        onPress: () => advance.mutate({ status: "cancelled", reason: "other" }),
      },
      { text: t("dismiss"), style: "cancel" },
    ]);
  const enableNotification = () =>
    Alert.alert(t("monitorButton"), t("notificationWhy"), [
      { text: t("dismiss"), style: "cancel" },
      {
        text: t("grant"),
        onPress: () => {
          setMonitorFailed(false);
          void notificationPermission(t("alertTitle"), t("requestInbox"))
            .then(async (granted) => {
              if (!granted) {
                setMonitorFailed(true);
                return;
              }
              await startPickupMonitor(id);
              setMonitoring(true);
            })
            .catch(() => setMonitorFailed(true));
        },
      },
    ]);
  const line = network.lines.find(({ id: key }) => key === trip?.line_id);
  const pickup = network.stops.find(
    ({ id: key }) => key === trip?.pickup_stop_id,
  );
  const dropoff = network.stops.find(
    ({ id: key }) => key === trip?.dropoff_stop_id,
  );
  const overlay =
    trip &&
    pickup &&
    dropoff &&
    status &&
    ["accepted", "approaching", "at_pickup", "onboard"].includes(status)
      ? {
          id: trip.id,
          pickup,
          dropoff,
          vehicleId: trip.vehicle_id,
          coordinates: trip.route_coordinates,
        }
      : undefined;
  const origin = search.origin?.coordinates;
  const stopName = (stop: typeof pickup) =>
    stop ? (language === "ar" ? stop.name_ar : stop.name_en) : "";

  return (
    <Screen title={t("activeTrip")} onBack={() => router.replace("/rider")}>
      <ScrollView contentContainerStyle={styles.content}>
        {!session.online ? (
          <Banner message={t("offline")} />
        ) : !session.live ? (
          <Banner message={t("reconnecting")} />
        ) : null}
        {tripQuery.isLoading ? (
          <ActivityIndicator
            accessibilityLabel={t("loading")}
            color={colors.teal600}
          />
        ) : null}
        {tripQuery.isError ? (
          <>
            <Banner message={t("error")} />
            <Button
              kind="outline"
              label={t("retry")}
              onPress={() => {
                void tripQuery.refetch();
              }}
            />
          </>
        ) : null}
        {tripQuery.isSuccess && !trip ? (
          <Banner message={t("tripUnavailable")} />
        ) : null}
        {trip && status ? (
          <>
            <Card>
              <View style={styles.row}>
                <Copy variant="h1" style={styles.grow}>
                  {t(title[status])}
                </Copy>
                {line ? <LineChip code={line.code} color={line.color} /> : null}
              </View>
              {status === "searching" ? (
                <Copy>{t("remaining", { seconds: number(countdown) })}</Copy>
              ) : null}
              <Stepper status={status} />
              {trip.driver_first_name &&
              (waitingForPickup || status === "onboard") ? (
                <Copy>{trip.driver_first_name}</Copy>
              ) : null}
              {trip.plate && (waitingForPickup || status === "onboard") ? (
                <Copy>{t("plate", { plate: trip.plate })}</Copy>
              ) : null}
              {waitingForPickup && trip.eta_min_s && trip.eta_max_s ? (
                <Copy variant="h1">
                  {t("eta", {
                    min: number(trip.eta_min_s / 60),
                    max: number(trip.eta_max_s / 60),
                  })}
                </Copy>
              ) : null}
              {waitingForPickup && !trip.reliable_eta ? (
                <Copy variant="caption">{t("lessReliable")}</Copy>
              ) : null}
              {pickup ? (
                <Copy>
                  {t("pickup")} · {stopName(pickup)}
                </Copy>
              ) : null}
              {dropoff ? (
                <Copy>
                  {t("dropoff")} · {stopName(dropoff)}
                </Copy>
              ) : null}
            </Card>
            {overlay ? (
              <View style={{ height: 340 }}>
                <MapView
                  network={network}
                  positions={positions.data}
                  vehicleLines={vehicleLines}
                  overlay={overlay}
                  lines={trip.line_id}
                  walkFrom={waitingForPickup ? origin : undefined}
                />
              </View>
            ) : null}
            {trip.pickup_alert_ready && waitingForPickup ? (
              <Banner
                alert
                message={t("alertBody", { line: line?.code ?? "" })}
              />
            ) : null}
            {monitorFailed ? (
              <>
                <Banner message={t("notificationWhy")} />
                <Button
                  kind="outline"
                  label={t("settings")}
                  onPress={() => {
                    void Linking.openSettings();
                  }}
                />
              </>
            ) : null}
            {waitingForPickup && supportsPickupMonitor ? (
              monitoring ? (
                <Button
                  kind="outline"
                  label={t("stopMonitoring")}
                  onPress={() => {
                    void stopPickupMonitor();
                    setMonitoring(false);
                  }}
                />
              ) : (
                <Button
                  kind="outline"
                  label={t("monitorButton")}
                  onPress={enableNotification}
                  disabled={!session.online}
                />
              )
            ) : null}
            {status === "at_pickup" ? (
              <Button
                label={t("onBoard")}
                disabled={!session.online}
                busy={advance.isPending}
                onPress={() => advance.mutate({ status: "onboard" })}
              />
            ) : null}
            {status === "onboard" ? (
              <Button
                label={t("arrived")}
                disabled={!session.online}
                busy={advance.isPending}
                onPress={() => advance.mutate({ status: "completed" })}
              />
            ) : null}
            {waitingForPickup ? (
              <Button
                kind="outline"
                label={t("cancel")}
                disabled={!session.online || advance.isPending}
                onPress={cancel}
              />
            ) : null}
            {status === "expired" && alternative ? (
              <Button
                label={t("nextVehicle")}
                onPress={() => retry.mutate()}
                busy={retry.isPending}
                disabled={!session.online}
              />
            ) : null}
            {!waitingForPickup && status !== "onboard" ? (
              <Button
                kind="outline"
                label={t("returnSearch")}
                onPress={() => {
                  if (status === "expired") search.exclude(trip.vehicle_id);
                  router.replace("/rider");
                }}
              />
            ) : null}
            {advance.isError || retry.isError ? (
              <Banner message={t("error")} />
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
