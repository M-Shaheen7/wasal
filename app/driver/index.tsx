import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import * as Notifications from "expo-notifications";
import { Redirect, router } from "expo-router";
import {
  BusFront,
  Check,
  Clock3,
  LocateFixed,
  Radio,
  Shield,
  Square,
  Ticket,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { asError, demoMode, rpc } from "../../src/api/client";
import {
  emptyNetwork,
  useNetwork,
  usePositions,
  useShift,
  useVehicles,
} from "../../src/api/queries";
import type { Shift, Trip, TripStatus, Vehicle } from "../../src/api/types";
import { RouteStops } from "../../src/components/route-stops";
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
import { SafeStopAssistance } from "../../src/features/driver/safe-stop";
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
import { colors, radius, space } from "../../src/theme/tokens";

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
    if (demoMode || !shift.data || pendingEnd) return;
    void hasDriverUpdates()
      .then(setTracking)
      .catch(() => undefined);
  }, [pendingEnd, shift.data]);

  useEffect(() => {
    if (demoMode || !session.online || !enabled) return;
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
      if (!demoMode)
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
  const isTracking = demoMode ? Boolean(running) : tracking;
  const safe = Boolean(
    isTracking &&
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
      if (!demoMode && !(await grantDriverLocation())) {
        setDenied(true);
        return;
      }
      if (!demoMode)
        await notificationPermission(t("alertTitle"), t("requestInbox"));
      const active =
        running ??
        (await rpc<Shift>("start_shift", {
          target_line: selected.line_id,
          target_vehicle: selected.id,
          free_seats: openSeats,
        }));
      if (demoMode) return;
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
      if (demoMode) await rpc("end_shift");
      else await endDriverSharing();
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
    <Screen title={t("shift")} brand action={<RouteActions mode="driver" />}>
      <ScrollView contentContainerStyle={styles.content}>
        {demoMode && !running ? <Banner message={t("demoDriverData")} /> : null}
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
        <View style={driverStyles.shift}>
          <View style={driverStyles.statusRow}>
            <View style={driverStyles.radio}>
              <Radio
                size={23}
                color={isTracking && running ? colors.sun400 : colors.teal50}
              />
            </View>
            <View style={styles.grow}>
              <Copy variant="h3" tone={colors.white}>
                {demoMode
                  ? t(running ? "demoShiftActive" : "demoShiftOff")
                  : t(isTracking && running ? "sharing" : "sharingOff")}
              </Copy>
              {!demoMode && isTracking && position ? (
                <Copy variant="caption" tone={colors.teal50}>
                  {t("lastSent", {
                    seconds: number(ageSeconds(position.recorded_at, now)),
                  })}
                </Copy>
              ) : null}
            </View>
            {line && running ? (
              <LineChip code={line.code} color={line.color} />
            ) : null}
          </View>
          {line && running ? (
            <Copy tone={colors.teal50}>
              {language === "ar" ? line.name_ar : line.name_en}
            </Copy>
          ) : null}
          {running || pendingEnd ? (
            <Button
              icon={Square}
              kind="danger"
              label={t("endShift")}
              busy={end.isPending}
              onPress={() => end.mutate()}
            />
          ) : null}
        </View>
        {!running && !pendingEnd && assigned.isSuccess ? (
          <Card style={driverStyles.controlCard}>
            {assigned.data?.length ? (
              <Copy variant="h2">{t("chooseVehicle")}</Copy>
            ) : (
              <>
                <Copy tone={colors.ink500}>{t("assignedEmpty")}</Copy>
                <Button
                  kind="outline"
                  label={t("profile")}
                  onPress={() => router.push("/profile")}
                />
              </>
            )}
            {assigned.data?.map((item) => {
              const route = network.lines.find(({ id }) => id === item.line_id);
              const isSelected = selected?.id === item.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    setPicked(item.id);
                    setInitialSeats(null);
                  }}
                  style={({ pressed }) => [
                    driverStyles.vehicleChoice,
                    isSelected && driverStyles.selected,
                    pressed && driverStyles.pressed,
                  ]}
                >
                  {route ? (
                    <LineChip code={route.code} color={route.color} />
                  ) : (
                    <BusFront color={colors.teal700} size={22} />
                  )}
                  <Copy style={styles.grow} strong>
                    {route
                      ? language === "ar"
                        ? route.name_ar
                        : route.name_en
                      : t(item.type)}
                  </Copy>
                  {isSelected ? (
                    <Check color={colors.teal700} size={20} />
                  ) : null}
                </Pressable>
              );
            })}
            {selected ? (
              <View style={driverStyles.seatsPanel}>
                <Copy variant="bodySm" strong style={styles.center}>
                  {t("seatCounter")}
                </Copy>
                <Counter
                  value={openSeats}
                  min={0}
                  max={selected.capacity}
                  onChange={setInitialSeats}
                  large
                  capacity={t("capacity", {
                    number: number(selected.capacity),
                  })}
                />
              </View>
            ) : null}
          </Card>
        ) : null}
        {running ? (
          <SafeStopAssistance stops={network.stops} online={session.online} />
        ) : null}
        {denied ? (
          <>
            <Banner message={t("backgroundWhy")} />
            <Button
              kind="outline"
              label={t("settings")}
              onPress={() => void Linking.openSettings()}
            />
          </>
        ) : null}
        {!pendingEnd && selected && (!running || !isTracking) ? (
          <Button
            driver
            icon={LocateFixed}
            label={t(running ? "resumeShift" : "startShift")}
            disabled={!session.online}
            busy={start.isPending}
            onPress={demoMode ? () => start.mutate() : explain}
          />
        ) : null}
        {running && vehicle ? (
          <>
            <Card style={driverStyles.controlCard}>
              <View style={styles.row}>
                <Ticket size={21} color={colors.teal700} />
                <Copy variant="h2">{t("seatCounter")}</Copy>
              </View>
              <Counter
                value={vehicle.seats_free}
                min={0}
                max={vehicle.capacity}
                onChange={(value) => {
                  if (session.online && !update.isPending)
                    update.mutate(value - vehicle.seats_free);
                }}
                large
                capacity={t("capacity", { number: number(vehicle.capacity) })}
                disabled={!session.online || update.isPending}
              />
            </Card>
            <Copy variant="h2" accessibilityRole="header">
              {t("requestInbox")}
            </Copy>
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
              <Card key={trip.id} style={driverStyles.request}>
                <View style={driverStyles.requestHeading}>
                  <View style={styles.grow}>
                    <Copy variant="h2">
                      {trip.rider_first_name ?? t("rider")}
                    </Copy>
                    <Copy variant="bodySm" tone={colors.ink500}>
                      {t("count", { number: number(trip.passengers) })}
                    </Copy>
                  </View>
                  <View style={driverStyles.countdown}>
                    <Clock3 size={16} color={colors.navy900} />
                    <Copy variant="caption" strong>
                      {t("remaining", {
                        seconds: number(secondsUntil(trip.expires_at, now)),
                      })}
                    </Copy>
                  </View>
                </View>
                <RouteStops
                  origin={stopName(trip.pickup_stop_id)}
                  destination={stopName(trip.dropoff_stop_id)}
                />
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
                {!safe ? (
                  <View style={driverStyles.safety}>
                    <Shield size={22} color={colors.navy900} />
                    <Copy variant="bodySm" strong style={styles.grow}>
                      {t("stopSafely")}
                    </Copy>
                  </View>
                ) : null}
                <View style={driverStyles.actions}>
                  <Button
                    driver
                    style={driverStyles.action}
                    label={t("accept")}
                    disabled={
                      controlsDisabled || vehicle.seats_free < trip.passengers
                    }
                    onPress={() =>
                      action.mutate({
                        op: "accept_request",
                        requestId: trip.id,
                      })
                    }
                  />
                  <Button
                    driver
                    kind="outline"
                    style={driverStyles.action}
                    label={t("skipRequest")}
                    disabled={controlsDisabled}
                    onPress={() =>
                      action.mutate({ op: "skip_request", requestId: trip.id })
                    }
                  />
                </View>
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
                <RouteStops
                  origin={stopName(trip.pickup_stop_id)}
                  destination={stopName(trip.dropoff_stop_id)}
                />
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

const driverStyles = StyleSheet.create({
  shift: {
    backgroundColor: colors.navy900,
    borderRadius: radius.xl,
    padding: space.lg,
    gap: space.md,
  },
  statusRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  radio: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.teal700,
    alignItems: "center",
    justifyContent: "center",
  },
  controlCard: { gap: space.md },
  vehicleChoice: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.line200,
    borderRadius: radius.md,
    padding: space.sm,
  },
  selected: { borderColor: colors.teal600, backgroundColor: colors.teal50 },
  pressed: { opacity: 0.7 },
  seatsPanel: {
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.sand50,
  },
  request: {
    gap: space.md,
    borderStartWidth: 4,
    borderStartColor: colors.coral500,
  },
  requestHeading: { flexDirection: "row", alignItems: "center", gap: space.sm },
  countdown: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    padding: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.coral50,
  },
  safety: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.sun50,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  action: {
    flexGrow: 1,
    flexBasis: "42%",
    minWidth: 126,
    paddingHorizontal: space.sm,
  },
});
