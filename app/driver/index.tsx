import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import * as Notifications from "expo-notifications";
import { Redirect } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  View,
} from "react-native";
import { asError, rpc } from "../../src/api/client";
import {
  emptyNetwork,
  useNetwork,
  usePositions,
  useShift,
  useVehicles,
} from "../../src/api/queries";
import type { Shift, Trip, TripStatus, Vehicle } from "../../src/api/types";
import {
  Banner,
  Button,
  Card,
  Copy,
  Counter,
  LineChip,
  Screen,
  styles,
} from "../../src/components/ui";
import { RouteActions } from "../../src/features/auth/route-actions";
import { useSession } from "../../src/features/auth/session";
import {
  endDriverSharing,
  grantDriverLocation,
  hasDriverUpdates,
  startDriverUpdates,
  syncDriverQueue,
} from "../../src/features/driver/location-task";
import {
  notificationPermission,
  requestChannel,
} from "../../src/features/trip/alert-task";
import { useCopy } from "../../src/i18n";
import { ageSeconds, secondsUntil } from "../../src/lib/geo";
import { useClock } from "../../src/lib/use-clock";
import { colors } from "../../src/theme/tokens";

export default function DriverScreen() {
  const { t, number, language } = useCopy();
  const session = useSession();
  const enabled = Boolean(session.session);
  const query = useQueryClient();
  const now = useClock();
  const networkQuery = useNetwork(enabled);
  const network = networkQuery.data ?? emptyNetwork;
  const assigned = useQuery({
    queryKey: ["assigned"],
    enabled,
    queryFn: () => rpc<Vehicle[]>("driver_vehicles"),
  });
  const shift = useShift();
  const fleet = useVehicles(enabled);
  const positions = usePositions(enabled);
  const [picked, setPicked] = useState<string | null>(null);
  const [initialSeats, setInitialSeats] = useState<number | null>(null);
  const [tracking, setTracking] = useState(false);
  const [denied, setDenied] = useState(false);
  const [pendingEnd, setPendingEnd] = useState(false);
  const seen = useRef(new Set<string>());

  const inbox = useQuery({
    queryKey: ["inbox"],
    enabled: enabled && Boolean(shift.data) && !pendingEnd,
    queryFn: () => rpc<Trip[]>("driver_inbox"),
    refetchInterval: session.live ? 5000 : 2000,
  });

  useEffect(() => {
    if (!shift.data || pendingEnd) return;
    void hasDriverUpdates()
      .then(setTracking)
      .catch(() => undefined);
  }, [pendingEnd, shift.data]);

  useEffect(() => {
    if (!session.online || !enabled) return;
    void syncDriverQueue()
      .then(() => {
        setPendingEnd(false);
        return query.invalidateQueries({ queryKey: ["shift"] });
      })
      .catch(() => undefined);
  }, [enabled, query, session.online]);

  useEffect(() => {
    const current =
      inbox.data?.filter((trip) => trip.status === "searching") ?? [];
    for (const trip of current) {
      if (seen.current.has(trip.id)) continue;
      seen.current.add(trip.id);
      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Warning,
      ).catch(() => undefined);
      void Notifications.scheduleNotificationAsync({
        identifier: `wasal-driver:${trip.id}`,
        content: { title: t("requestInbox"), sound: "request.wav" },
        trigger: { channelId: requestChannel },
      }).catch(() => undefined);
    }
  }, [inbox.data, t]);

  const selected =
    assigned.data?.find((vehicle) => vehicle.id === picked) ??
    assigned.data?.[0];
  const running = shift.data && !pendingEnd ? shift.data : null;
  const vehicle = running
    ? fleet.data?.find((entry) => entry.id === running.vehicle_id)
    : selected;
  const openSeats = initialSeats ?? selected?.seats_free ?? 0;
  const line = network.lines.find(({ id }) => id === vehicle?.line_id);
  const position = positions.data?.find(
    ({ vehicle_id }) => vehicle_id === running?.vehicle_id,
  );
  const safe = Boolean(
    tracking &&
    position &&
    position.speed_mps !== null &&
    position.speed_mps <= 2 &&
    ageSeconds(position.recorded_at, now) < 20,
  );

  const invalidate = async () => {
    await Promise.all(
      ["shift", "assigned", "vehicles", "positions", "inbox"].map((key) =>
        query.invalidateQueries({ queryKey: [key] }),
      ),
    );
  };
  const start = useMutation({
    mutationFn: async () => {
      if (!selected) return;
      setDenied(false);
      if (!(await grantDriverLocation())) {
        setDenied(true);
        return;
      }
      await notificationPermission(t("alertTitle"), t("requestInbox"));
      const active =
        running ??
        (await rpc<Shift>("start_shift", {
          target_line: selected.line_id,
          target_vehicle: selected.id,
          free_seats: openSeats,
        }));
      try {
        await startDriverUpdates(active.id, t("brand"), t("sharing"));
        setTracking(true);
      } catch (error) {
        setTracking(false);
        if (!running) await endDriverSharing();
        throw error;
      }
    },
    onSettled: invalidate,
  });
  const end = useMutation({
    mutationFn: async () => {
      setTracking(false);
      setPendingEnd(true);
      await endDriverSharing();
      setPendingEnd(false);
    },
    onSettled: invalidate,
  });
  const update = useMutation({
    mutationFn: (delta: number) => rpc("update_seats", { delta }),
    onSuccess: invalidate,
  });
  const action = useMutation({
    mutationFn: ({
      requestId,
      op,
      status,
    }: {
      requestId: string;
      op: string;
      status?: TripStatus;
    }) =>
      rpc(op, {
        request_id: requestId,
        ...(status ? { to_status: status } : {}),
      }),
    onSuccess: invalidate,
  });

  if (!session.session && !session.busy) return <Redirect href="/" />;
  const explain = () =>
    Alert.alert(
      t("shift"),
      [t("backgroundWhy"), t("notificationWhy")].join("\n\n"),
      [
        { text: t("dismiss"), style: "cancel" },
        { text: t("grant"), onPress: () => start.mutate() },
      ],
    );
  const waiting = (inbox.data ?? []).filter(
    (trip) =>
      trip.status === "searching" && secondsUntil(trip.expires_at, now) > 0,
  );
  const activeTrips = (inbox.data ?? []).filter((trip) =>
    ["accepted", "approaching", "at_pickup", "onboard", "cancelled"].includes(
      trip.status,
    ),
  );
  const stopName = (id: string) => {
    const stop = network.stops.find((stop) => stop.id === id);
    return stop ? (language === "ar" ? stop.name_ar : stop.name_en) : "";
  };
  const controlsDisabled = !safe || !session.online || action.isPending;
  const actionMessage = asError(action.error);

  return (
    <Screen title={t("shift")} action={<RouteActions />}>
      <ScrollView contentContainerStyle={styles.content}>
        {!session.online ? (
          <Banner message={t("offline")} />
        ) : !session.live ? (
          <Banner message={t("reconnecting")} />
        ) : null}
        {assigned.isLoading || shift.isLoading ? (
          <ActivityIndicator
            accessibilityLabel={t("loading")}
            color={colors.teal600}
          />
        ) : null}
        {assigned.isError || shift.isError || inbox.isError ? (
          <>
            <Banner message={t("error")} />
            <Button
              kind="outline"
              label={t("retry")}
              onPress={() => {
                void invalidate();
              }}
            />
          </>
        ) : null}
        {start.isError || update.isError ? (
          <Banner message={t("driverError")} />
        ) : null}
        {pendingEnd ? <Banner message={t("sharingPending")} /> : null}
        <Card>
          <Copy variant="h2">
            {tracking && running ? t("sharing") : t("sharingOff")}
          </Copy>
          {tracking && position ? (
            <Copy variant="bodySm">
              {t("lastSent", {
                seconds: number(ageSeconds(position.recorded_at, now)),
              })}
            </Copy>
          ) : null}
          {line && running ? (
            <View style={styles.row}>
              <LineChip code={line.code} color={line.color} />
              <Copy>{language === "ar" ? line.name_ar : line.name_en}</Copy>
            </View>
          ) : null}
          {!running && !pendingEnd ? (
            <>
              <Copy variant="bodySm">
                {assigned.data?.length
                  ? t("chooseVehicle")
                  : t("assignedEmpty")}
              </Copy>
              {assigned.data?.map((item) => {
                const route = network.lines.find(
                  ({ id }) => id === item.line_id,
                );
                const label = route
                  ? `${route.code} · ${language === "ar" ? route.name_ar : route.name_en}`
                  : item.id;
                return (
                  <Button
                    key={item.id}
                    kind={selected?.id === item.id ? "primary" : "outline"}
                    label={label}
                    onPress={() => {
                      setPicked(item.id);
                      setInitialSeats(null);
                    }}
                  />
                );
              })}
              {selected ? (
                <Counter
                  value={openSeats}
                  min={0}
                  max={selected.capacity}
                  onChange={setInitialSeats}
                  large
                />
              ) : null}
            </>
          ) : null}
          {denied ? (
            <>
              <Banner message={t("backgroundWhy")} />
              <Button
                kind="outline"
                label={t("settings")}
                onPress={() => {
                  void Linking.openSettings();
                }}
              />
            </>
          ) : null}
          {!pendingEnd && (!running || !tracking) ? (
            <Button
              driver
              label={t(running ? "resumeShift" : "startShift")}
              disabled={!selected || !session.online}
              busy={start.isPending}
              onPress={explain}
            />
          ) : null}
          {running || pendingEnd ? (
            <Button
              driver
              kind="outline"
              label={t("endShift")}
              busy={end.isPending}
              onPress={() => end.mutate()}
            />
          ) : null}
        </Card>
        {running && vehicle ? (
          <>
            <Card>
              <Copy variant="h2">{t("seatCounter")}</Copy>
              <Counter
                value={vehicle.seats_free}
                min={0}
                max={
                  session.online && !update.isPending
                    ? vehicle.capacity
                    : vehicle.seats_free
                }
                onChange={(value) => {
                  if (session.online && !update.isPending)
                    update.mutate(value - vehicle.seats_free);
                }}
                large
              />
              <Copy>{t("capacity", { number: number(vehicle.capacity) })}</Copy>
            </Card>
            <Copy variant="h2">{t("requestInbox")}</Copy>
            {action.isError ? (
              <Banner
                message={t(
                  actionMessage.includes("STOP_SAFELY")
                    ? "stopSafely"
                    : actionMessage.includes("REQUEST_CLOSED")
                      ? "closed"
                      : "unavailable",
                )}
              />
            ) : null}
            {!waiting.length ? <Banner message={t("noRequests")} /> : null}
            {waiting.map((trip) => (
              <Card
                key={trip.id}
                style={{
                  backgroundColor: colors.coral50,
                  borderTopColor: colors.coral500,
                  borderTopWidth: 3,
                }}
              >
                <Copy variant="h2">{trip.rider_first_name ?? t("rider")}</Copy>
                <Copy>{t("count", { number: number(trip.passengers) })}</Copy>
                <Copy>
                  {t("pickup")} · {stopName(trip.pickup_stop_id)}
                </Copy>
                <Copy>
                  {t("dropoff")} · {stopName(trip.dropoff_stop_id)}
                </Copy>
                <View style={styles.row}>
                  {trip.distance_m !== null ? (
                    <Copy>
                      {t("distance", {
                        metres: number(Math.round(trip.distance_m)),
                      })}
                    </Copy>
                  ) : null}
                  {trip.eta_min_s && trip.eta_max_s ? (
                    <Copy>
                      {t("eta", {
                        min: number(trip.eta_min_s / 60),
                        max: number(trip.eta_max_s / 60),
                      })}
                    </Copy>
                  ) : null}
                </View>
                <Copy>
                  {t("seatsAfter", {
                    number: number(
                      Math.max(0, vehicle.seats_free - trip.passengers),
                    ),
                  })}
                </Copy>
                <Copy>
                  {t("remaining", {
                    seconds: number(secondsUntil(trip.expires_at, now)),
                  })}
                </Copy>
                {!safe ? <Banner message={t("stopSafely")} /> : null}
                <Button
                  driver
                  label={t("accept")}
                  disabled={
                    controlsDisabled || vehicle.seats_free < trip.passengers
                  }
                  onPress={() =>
                    action.mutate({ op: "accept_request", requestId: trip.id })
                  }
                />
                <Button
                  driver
                  kind="outline"
                  label={t("skipRequest")}
                  disabled={controlsDisabled}
                  onPress={() =>
                    action.mutate({ op: "skip_request", requestId: trip.id })
                  }
                />
              </Card>
            ))}
            {activeTrips.length ? (
              <Copy variant="h2">{t("acceptedList")}</Copy>
            ) : null}
            {activeTrips.map((trip) => (
              <Card key={trip.id}>
                <Copy variant="h3">
                  {trip.status === "cancelled"
                    ? t("cancelledByRider")
                    : (trip.rider_first_name ?? t("rider"))}
                </Copy>
                <Copy>
                  {t("pickup")} · {stopName(trip.pickup_stop_id)}
                </Copy>
                <Copy>
                  {t("dropoff")} · {stopName(trip.dropoff_stop_id)}
                </Copy>
                {trip.status === "at_pickup" ? (
                  <Button
                    driver
                    label={t("pickedUp")}
                    disabled={controlsDisabled}
                    onPress={() =>
                      action.mutate({
                        op: "advance_trip",
                        requestId: trip.id,
                        status: "onboard",
                      })
                    }
                  />
                ) : null}
                {trip.status === "onboard" ? (
                  <Button
                    driver
                    label={t("droppedOff")}
                    disabled={controlsDisabled}
                    onPress={() =>
                      action.mutate({
                        op: "advance_trip",
                        requestId: trip.id,
                        status: "completed",
                      })
                    }
                  />
                ) : null}
              </Card>
            ))}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
