import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect, router } from "expo-router";
import {
  ArrowDownUp,
  Crosshair,
  MapPin,
  Pencil,
  Route,
  Search,
  X,
} from "lucide-react-native";
import { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Linking,
  StyleSheet,
  View,
} from "react-native";
import { asError, demoMode, rpc } from "../../src/api/client";
import { demoDropoff, demoPickup } from "../../src/api/demo-data";
import {
  emptyNetwork,
  searchArgs,
  useNetwork,
  usePositions,
  useTripSearch,
  useVehicles,
} from "../../src/api/queries";
import type { Candidate, Line, Position, Stop } from "../../src/api/types";
import {
  Banner,
  Button,
  Card,
  Copy,
  Counter,
  IconButton,
  LineChip,
  Panel,
  type PanelRef,
  Screen,
  SeatIndicator,
  styles,
} from "../../src/components/ui";
import { RouteActions } from "../../src/features/auth/route-actions";
import { useSession } from "../../src/features/auth/session";
import { MapView } from "../../src/features/map/map-view";
import { useLocate } from "../../src/features/map/location";
import { VehicleCard } from "../../src/features/matching/vehicle-card";
import { PlacePicker } from "../../src/features/search/place-picker";
import { useCopy } from "../../src/i18n";
import { ageSeconds } from "../../src/lib/geo";
import { useClock } from "../../src/lib/use-clock";
import { useSearch } from "../../src/store/ui";
import { colors, radius, space } from "../../src/theme/tokens";

export default function RiderScreen() {
  const { t, language, number } = useCopy();
  const session = useSession();
  const enabled = Boolean(session.session);
  const query = useQueryClient();
  const now = useClock(3000);
  const search = useSearch();
  const [submitted, setSubmitted] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const sheet = useRef<PanelRef>(null);
  const [selectedStop, setSelectedStop] = useState<Stop | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<{
    position: Position;
    line: Line;
  } | null>(null);
  const [selectedLine, setSelectedLine] = useState<string | null>(null);
  const located = useLocate();
  const networkQuery = useNetwork(enabled);
  const network = networkQuery.data ?? emptyNetwork;
  const vehicles = useVehicles(enabled);
  const positions = usePositions(enabled);
  const vehicleLines = useMemo(
    () =>
      new Map(vehicles.data?.map((vehicle) => [vehicle.id, vehicle.line_id])),
    [vehicles.data],
  );
  const input =
    submitted && search.origin && search.destination
      ? searchArgs(
          search.origin.coordinates,
          search.destination.coordinates,
          search.passengers,
        )
      : null;
  const results = useTripSearch(input);
  const active = useQuery({
    queryKey: ["activeTrip"],
    enabled,
    queryFn: () => rpc<string | null>("active_rider_trip"),
  });
  const request = useMutation({
    mutationFn: (candidate: Candidate) =>
      rpc<string>("request_seat", {
        ...input,
        target_vehicle: candidate.vehicle_id,
      }),
    onSuccess: async (id) => {
      await query.invalidateQueries({ queryKey: ["activeTrip"] });
      router.push({ pathname: "/trip/[id]", params: { id } });
    },
    onError: () => {
      void results.refetch();
    },
  });

  if (!session.session && !session.busy) return <Redirect href="/" />;
  const stopName = (stop: Stop) =>
    language === "ar" ? stop.name_ar : stop.name_en;
  const endpointName = (endpoint: typeof search.origin) =>
    endpoint?.stop ? stopName(endpoint.stop) : t("myLocation");
  const focusPicker = () => sheet.current?.snapToIndex(2);
  const searchNow = () => {
    Keyboard.dismiss();
    setSelectedStop(null);
    setSelectedVehicle(null);
    setShowResults(true);
    sheet.current?.snapToIndex(2);
    if (submitted) void results.refetch();
    else setSubmitted(true);
  };
  const locate = () => {
    if (demoMode) {
      void located.locate(true);
      return;
    }
    Alert.alert(t("locate"), t("locationWhy"), [
      { text: t("dismiss"), style: "cancel" },
      {
        text: t("grant"),
        onPress: () => {
          void located.locate(true);
        },
      },
    ]);
  };
  const shown = (results.data?.vehicles ?? []).filter(
    (vehicle) => !search.excluded.includes(vehicle.vehicle_id),
  );
  const tappedPosition = positions.data?.find(
    (position) => position.vehicle_id === selectedVehicle?.position.vehicle_id,
  );
  const tappedVehicle = vehicles.data?.find(
    (vehicle) => vehicle.id === selectedVehicle?.position.vehicle_id,
  );
  const tappedMatch = results.data?.vehicles.find(
    (vehicle) => vehicle.vehicle_id === tappedVehicle?.id,
  );
  return (
    <Screen title={t("brand")} brand action={<RouteActions mode="rider" />}>
      <View style={styles.grow}>
        <MapView
          network={network}
          positions={positions.data}
          vehicleLines={vehicleLines}
          lines={selectedLine}
          fix={located.fix}
          onLocate={locate}
          onStop={(stop) => {
            setSelectedStop(stop);
            setSelectedVehicle(null);
            sheet.current?.snapToIndex(1);
          }}
          onVehicle={(position, line) => {
            setSelectedVehicle({ position, line });
            setSelectedStop(null);
            setSelectedLine(line.id);
            sheet.current?.snapToIndex(1);
          }}
        />
        <Panel sheetRef={sheet}>
          <View style={rider.heading}>
            <Copy variant="h1" accessibilityRole="header" style={styles.grow}>
              {t(showResults ? "results" : "planTrip")}
            </Copy>
            {showResults ? (
              <IconButton
                framed
                label={t("editTrip")}
                onPress={() => setShowResults(false)}
              >
                <Pencil size={20} color={colors.teal700} />
              </IconButton>
            ) : null}
          </View>
          {active.data ? (
            <Button
              icon={Route}
              kind="outline"
              label={t("activeTrip")}
              onPress={() =>
                router.push({
                  pathname: "/trip/[id]",
                  params: { id: active.data },
                })
              }
            />
          ) : null}
          {!session.online ? (
            <Banner message={t("offline")} />
          ) : !session.live ? (
            <Banner message={t("reconnecting")} />
          ) : null}
          {networkQuery.isLoading ? (
            <ActivityIndicator
              accessibilityLabel={t("loading")}
              color={colors.teal600}
            />
          ) : null}
          {networkQuery.isError && session.online ? (
            <>
              <Banner message={t("error")} />
              <Button
                kind="outline"
                label={t("retry")}
                onPress={() => {
                  void networkQuery.refetch();
                }}
              />
            </>
          ) : null}
          {networkQuery.isSuccess && !network.lines.length ? (
            <Banner message={t("networkEmpty")} />
          ) : null}
          {selectedStop ? (
            <Card style={rider.detail}>
              <View style={rider.heading}>
                <Copy variant="h2" style={styles.grow}>
                  {stopName(selectedStop)}
                </Copy>
                <IconButton
                  label={t("dismiss")}
                  onPress={() => setSelectedStop(null)}
                >
                  <X size={20} color={colors.ink500} />
                </IconButton>
              </View>
              <View style={styles.row}>
                {network.lines
                  .filter((line) => selectedStop.line_ids.includes(line.id))
                  .map((line) => (
                    <LineChip
                      key={line.id}
                      code={line.code}
                      color={line.color}
                    />
                  ))}
              </View>
              <View style={styles.row}>
                <Button
                  kind="outline"
                  label={t("from")}
                  onPress={() => {
                    search.setOrigin({ ...selectedStop, stop: selectedStop });
                    setShowResults(false);
                    setSelectedStop(null);
                  }}
                />
                <Button
                  kind="outline"
                  label={t("to")}
                  onPress={() => {
                    search.setDestination({
                      ...selectedStop,
                      stop: selectedStop,
                    });
                    setShowResults(false);
                    setSelectedStop(null);
                  }}
                />
              </View>
            </Card>
          ) : null}
          {selectedVehicle && tappedVehicle && tappedPosition ? (
            <Card style={rider.detail}>
              <View style={rider.heading}>
                <LineChip
                  code={selectedVehicle.line.code}
                  color={selectedVehicle.line.color}
                />
                <Copy style={styles.grow}>{t(selectedVehicle.line.type)}</Copy>
                {tappedVehicle.is_simulated ? (
                  <Copy variant="caption">{t("sim")}</Copy>
                ) : null}
                <IconButton
                  label={t("dismiss")}
                  onPress={() => {
                    setSelectedVehicle(null);
                    setSelectedLine(null);
                  }}
                >
                  <X size={20} color={colors.ink500} />
                </IconButton>
              </View>
              <SeatIndicator seats={tappedVehicle.seats_free} />
              <Copy>
                {tappedMatch
                  ? t("eta", {
                      min: number(tappedMatch.eta_min_s / 60),
                      max: number(tappedMatch.eta_max_s / 60),
                    })
                  : t("etaUnknown")}
              </Copy>
              <Copy variant="caption">
                {t("freshness", {
                  seconds: number(ageSeconds(tappedPosition.recorded_at, now)),
                })}
              </Copy>
            </Card>
          ) : null}
          {!showResults ? (
            <>
              {demoMode ? (
                <Button
                  kind="outline"
                  icon={Route}
                  label={t("sampleTrip")}
                  onPress={() => {
                    search.setOrigin({
                      coordinates: demoPickup.coordinates,
                      stop: demoPickup,
                    });
                    search.setDestination({
                      coordinates: demoDropoff.coordinates,
                      stop: demoDropoff,
                    });
                    searchNow();
                  }}
                />
              ) : null}
              <View style={rider.planner}>
                <View style={rider.pointRow}>
                  <View style={rider.pointIcon}>
                    <View style={rider.originDot} />
                  </View>
                  <View style={styles.grow}>
                    <PlacePicker
                      label={t("from")}
                      endpoint={search.origin}
                      stops={network.stops}
                      onFocus={focusPicker}
                      onSelect={(stop) =>
                        search.setOrigin({
                          coordinates: stop.coordinates,
                          stop,
                        })
                      }
                    />
                  </View>
                  <IconButton
                    label={t(demoMode ? "sampleLocation" : "myLocation")}
                    onPress={locate}
                  >
                    <Crosshair color={colors.teal700} size={22} />
                  </IconButton>
                </View>
                <View style={rider.divider} />
                <View style={rider.pointRow}>
                  <View style={rider.pointIcon}>
                    <MapPin size={20} color={colors.navy900} />
                  </View>
                  <View style={styles.grow}>
                    <PlacePicker
                      label={t("to")}
                      endpoint={search.destination}
                      stops={network.stops}
                      onFocus={focusPicker}
                      onSelect={(stop) =>
                        search.setDestination({
                          coordinates: stop.coordinates,
                          stop,
                        })
                      }
                    />
                  </View>
                  <IconButton label={t("swap")} onPress={search.swap}>
                    <ArrowDownUp color={colors.teal700} size={22} />
                  </IconButton>
                </View>
              </View>
              {located.denied ? (
                <>
                  <Banner message={t("locationWhy")} />
                  <Button
                    kind="outline"
                    label={t("settings")}
                    onPress={() => {
                      void Linking.openSettings();
                    }}
                  />
                </>
              ) : null}
              {located.failed ? <Banner message={t("locateFailed")} /> : null}
              <View style={rider.passengers}>
                <Copy strong style={styles.grow}>
                  {t("passenger")}
                </Copy>
                <Counter
                  value={search.passengers}
                  min={1}
                  max={4}
                  onChange={search.setPassengers}
                />
              </View>
              <Button
                icon={Search}
                label={t("search")}
                disabled={
                  !search.origin || !search.destination || !session.online
                }
                busy={results.isLoading}
                onPress={searchNow}
              />
            </>
          ) : (
            <View style={rider.summary}>
              <Route color={colors.teal700} size={22} />
              <View style={styles.grow}>
                <Copy strong>{endpointName(search.origin)}</Copy>
                <Copy variant="bodySm" tone={colors.ink500}>
                  {endpointName(search.destination)}
                </Copy>
              </View>
              <Copy variant="caption" strong tone={colors.teal700}>
                {t("count", { number: number(search.passengers) })}
              </Copy>
            </View>
          )}
          {request.isError ? (
            <Banner
              message={t(
                asError(request.error).includes("ACTIVE_REQUEST")
                  ? "activeExisting"
                  : "unavailable",
              )}
            />
          ) : null}
          {showResults && results.isLoading ? (
            <ActivityIndicator
              accessibilityLabel={t("loading")}
              color={colors.teal600}
            />
          ) : null}
          {showResults && results.isError ? (
            <>
              <Banner message={t("error")} />
              <Button
                kind="outline"
                label={t("retry")}
                onPress={() => void results.refetch()}
              />
            </>
          ) : null}
          {showResults && results.data ? (
            <>
              {shown.length === 0 ? (
                <Banner
                  message={t(results.data.lines.length ? "none" : "noLine")}
                />
              ) : null}
              {!results.data.lines.length
                ? network.stops
                    .filter((stop) =>
                      results.data.alternatives.includes(stop.id),
                    )
                    .map((stop) => (
                      <Button
                        key={stop.id}
                        kind="outline"
                        label={`${t("nearby")} · ${stopName(stop)}`}
                        onPress={() =>
                          search.setDestination({
                            coordinates: stop.coordinates,
                            stop,
                          })
                        }
                      />
                    ))
                : null}
              {shown.map((candidate) => {
                const line = network.lines.find(
                  ({ id }) => id === candidate.line_id,
                );
                const pickup = network.stops.find(
                  ({ id }) => id === candidate.pickup_id,
                );
                return line ? (
                  <VehicleCard
                    key={candidate.vehicle_id}
                    candidate={candidate}
                    line={line}
                    pickup={pickup}
                    party={search.passengers}
                    online={session.online && !request.isPending}
                    busy={
                      request.isPending &&
                      request.variables?.vehicle_id === candidate.vehicle_id
                    }
                    onRequest={() => {
                      setSelectedLine(line.id);
                      request.mutate(candidate);
                    }}
                  />
                ) : null;
              })}
            </>
          ) : null}
        </Panel>
      </View>
    </Screen>
  );
}

const rider = StyleSheet.create({
  heading: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: 44,
  },
  planner: {
    backgroundColor: colors.sand50,
    borderWidth: 1,
    borderColor: colors.line200,
    borderRadius: radius.lg,
    paddingHorizontal: space.sm,
  },
  pointRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xs,
    paddingVertical: space.xs,
    minHeight: 64,
  },
  pointIcon: {
    width: 36,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  originDot: {
    width: 14,
    height: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderColor: colors.teal600,
    borderWidth: 3,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.line200,
    marginStart: space.huge,
  },
  passengers: { flexDirection: "row", alignItems: "center", gap: space.sm },
  summary: {
    backgroundColor: colors.teal50,
    borderRadius: radius.md,
    padding: space.md,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  detail: { backgroundColor: colors.sand50 },
});
