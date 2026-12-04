import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import {
  Bell,
  BellOff,
  Clock3,
  MapPin,
  Route,
  UserRound,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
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
} from "../../src/api/queries";
import type { TripStatus } from "../../src/api/types";
import { RouteStops } from "../../src/components/route-stops";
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
import { TripSafetyShare } from "../../src/features/trip/safety-share";
import {
  currentTripPosition,
  isTrackingTrip,
} from "../../src/features/trip/tracking";
import { useCopy, type Message } from "../../src/i18n";
import {
  ageSeconds,
  distanceMetres,
  secondsUntil,
  walkMinutes,
} from "../../src/lib/geo";
import { useClock } from "../../src/lib/use-clock";
import { useSearch } from "../../src/store/ui";
import { colors, radius, space } from "../../src/theme/tokens";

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
  const search = useSearch();
  const now = useClock();
  const [monitoring, setMonitoring] = useState(false);
  const [monitorFailed, setMonitorFailed] = useState(false);

  const countdown = trip ? secondsUntil(trip.expires_at, now) : 0;
  const status =
    trip?.status === "searching" && countdown === 0 ? "expired" : trip?.status;
  const tracking = isTrackingTrip(status);
  const waitingForPickup = tracking && status !== "onboard";
  const positions = usePositions(Boolean(session.session) && tracking);
  const position = tracking
    ? currentTripPosition(positions.data, trip?.vehicle_id, now)
    : undefined;
  const vehicleLines = trip
    ? new Map([[trip.vehicle_id, trip.line_id]])
    : undefined;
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
    trip && pickup && dropoff && (tracking || status === "completed")
      ? {
          id: trip.id,
          pickup,
          dropoff,
          vehicleId: tracking ? trip.vehicle_id : undefined,
          coordinates: trip.route_coordinates,
        }
      : undefined;
  const origin = search.origin?.coordinates;
  const stopName = (stop: typeof pickup) =>
    stop ? (language === "ar" ? stop.name_ar : stop.name_en) : "";
  const canShowDriver = tracking && status !== "searching";
  const targetStop = status === "onboard" ? dropoff : pickup;
  const distance =
    position && targetStop
      ? distanceMetres(
          [position.longitude, position.latitude],
          targetStop.coordinates,
        )
      : null;
  const positionAge = position ? ageSeconds(position.recorded_at, now) : null;
  const walk =
    waitingForPickup && origin && pickup
      ? distanceMetres(origin, pickup.coordinates)
      : null;
  const eta =
    waitingForPickup &&
    status !== "at_pickup" &&
    trip?.eta_min_s &&
    trip.eta_max_s
      ? t("eta", {
          min: number(trip.eta_min_s / 60),
          max: number(trip.eta_max_s / 60),
        })
      : null;
  const primary =
    status === "at_pickup"
      ? {
          label: t("onBoard"),
          run: () => advance.mutate({ status: "onboard" }),
          busy: advance.isPending,
        }
      : status === "onboard"
        ? {
            label: t("arrived"),
            run: () => advance.mutate({ status: "completed" }),
            busy: advance.isPending,
          }
        : status === "expired" && alternative
          ? {
              label: t("nextVehicle"),
              run: () => retry.mutate(),
              busy: retry.isPending,
            }
          : null;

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
            <View style={tripStyles.hero}>
              <View style={tripStyles.statusRow}>
                <Copy variant="h2" tone={colors.white} style={styles.grow}>
                  {t(title[status])}
                </Copy>
                {line ? <LineChip code={line.code} color={line.color} /> : null}
              </View>
              {status === "searching" ? (
                <View style={styles.row}>
                  <Clock3 size={19} color={colors.sun400} />
                  <Copy variant="h3" tone={colors.sun400}>
                    {t("remaining", { seconds: number(countdown) })}
                  </Copy>
                </View>
              ) : null}
              {eta ? (
                <View>
                  <Copy variant="caption" strong tone={colors.teal50}>
                    {t("pickupEta")}
                  </Copy>
                  <Copy
                    variant="display"
                    tone={colors.white}
                    style={tripStyles.eta}
                  >
                    {eta}
                  </Copy>
                </View>
              ) : null}
              {waitingForPickup && !trip.reliable_eta ? (
                <Copy variant="caption" tone={colors.sun400}>
                  {t("lessReliable")}
                </Copy>
              ) : null}
            </View>
            {overlay ? (
              <Card style={tripStyles.mapCard}>
                <View style={styles.row}>
                  <MapPin size={20} color={colors.teal700} />
                  <Copy variant="h2" style={styles.grow}>
                    {t(tracking ? "trackVehicle" : "tripRoute")}
                  </Copy>
                  {position?.source === "sim" ? (
                    <LineChip code={t("sim")} color={colors.teal700} />
                  ) : null}
                </View>
                {tracking ? (
                  <View style={tripStyles.trackingInfo}>
                    <Copy strong tone={colors.teal700}>
                      {distance === null
                        ? t("noDriverLocation")
                        : t(
                            status === "onboard"
                              ? "distanceToDropoff"
                              : "distanceToPickup",
                            {
                              distance:
                                distance >= 1000
                                  ? t("kilometres", {
                                      amount: number(distance / 1000),
                                    })
                                  : t("distance", {
                                      metres: number(Math.round(distance)),
                                    }),
                            },
                          )}
                    </Copy>
                    {positionAge !== null ? (
                      <Copy
                        variant="caption"
                        tone={positionAge >= 30 ? colors.ink800 : colors.ink500}
                      >
                        {t(
                          positionAge >= 30 ? "lastKnownLocation" : "freshness",
                          {
                            seconds: number(positionAge),
                          },
                        )}
                      </Copy>
                    ) : null}
                  </View>
                ) : null}
                <View style={tripStyles.map}>
                  <MapView
                    network={network}
                    positions={position ? [position] : undefined}
                    vehicleLines={vehicleLines}
                    overlay={overlay}
                    lines={trip.line_id}
                    walkFrom={waitingForPickup ? origin : undefined}
                  />
                </View>
                {walk !== null && walk >= 30 ? (
                  <Copy variant="bodySm" tone={colors.ink500}>
                    {t("estimatedWalkPickup", {
                      minutes: number(walkMinutes(walk)),
                    })}
                  </Copy>
                ) : null}
              </Card>
            ) : null}
            {tracking && line && pickup && dropoff ? (
              <TripSafetyShare
                trip={trip}
                line={line}
                pickup={pickup}
                dropoff={dropoff}
                position={position}
                online={session.online}
              />
            ) : null}
            {pickup ||
            dropoff ||
            (canShowDriver && (trip.driver_first_name || trip.plate)) ? (
              <Card style={tripStyles.routeCard}>
                <RouteStops
                  origin={stopName(pickup)}
                  destination={stopName(dropoff)}
                />
                {canShowDriver && (trip.driver_first_name || trip.plate) ? (
                  <View style={tripStyles.driver}>
                    <View style={tripStyles.driverIcon}>
                      <UserRound size={20} color={colors.teal700} />
                    </View>
                    <View style={styles.grow}>
                      {trip.driver_first_name ? (
                        <Copy strong>{trip.driver_first_name}</Copy>
                      ) : null}
                      {trip.plate ? (
                        <Copy variant="bodySm" tone={colors.ink500}>
                          {t("plate", { plate: trip.plate })}
                        </Copy>
                      ) : null}
                    </View>
                  </View>
                ) : null}
              </Card>
            ) : null}
            <Stepper status={status} />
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
                  icon={BellOff}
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
                  icon={Bell}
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
            {waitingForPickup ? (
              <Button
                kind="danger"
                label={t("cancel")}
                disabled={!session.online || advance.isPending}
                onPress={cancel}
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
      {primary ? (
        <View style={tripStyles.footer}>
          <Button
            icon={Route}
            label={primary.label}
            onPress={primary.run}
            busy={primary.busy}
            disabled={!session.online}
          />
        </View>
      ) : null}
    </Screen>
  );
}

const tripStyles = StyleSheet.create({
  hero: {
    padding: space.lg,
    gap: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.navy900,
  },
  statusRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  eta: { fontVariant: ["tabular-nums"] },
  routeCard: { gap: space.md },
  driver: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line200,
  },
  driverIcon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.teal50,
  },
  mapCard: { gap: space.sm },
  trackingInfo: { gap: space.xs },
  map: {
    height: 238,
    borderRadius: radius.lg,
    borderColor: colors.line200,
    borderWidth: 1,
    overflow: "hidden",
  },
  footer: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line200,
    backgroundColor: colors.white,
  },
});
