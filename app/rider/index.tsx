import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect, router } from "expo-router";
import { ArrowDownUp, Crosshair } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, Linking, View } from "react-native";
import { asError, rpc } from "../../src/api/client";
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
import { colors } from "../../src/theme/tokens";

export default function RiderScreen() {
  const { t, language, number } = useCopy();
  const session = useSession();
  const enabled = Boolean(session.session);
  const query = useQueryClient();
  const now = useClock(3000);
  const search = useSearch();
  const [submitted, setSubmitted] = useState(false);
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
  const locate = () =>
    Alert.alert(t("locate"), t("locationWhy"), [
      { text: t("dismiss"), style: "cancel" },
      {
        text: t("grant"),
        onPress: () => {
          void located.locate(true);
        },
      },
    ]);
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
    <Screen title={t("brand")} action={<RouteActions />}>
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
          }}
          onVehicle={(position, line) => {
            setSelectedVehicle({ position, line });
            setSelectedStop(null);
            setSelectedLine(line.id);
          }}
        />
        <Panel>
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
            <Card>
              <Copy variant="h2">{stopName(selectedStop)}</Copy>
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
                    setSelectedStop(null);
                  }}
                />
              </View>
            </Card>
          ) : null}
          {selectedVehicle && tappedVehicle && tappedPosition ? (
            <Card>
              <View style={styles.row}>
                <LineChip
                  code={selectedVehicle.line.code}
                  color={selectedVehicle.line.color}
                />
                <Copy>{t(selectedVehicle.line.type)}</Copy>
                {tappedVehicle.is_simulated ? (
                  <Copy variant="caption">{t("sim")}</Copy>
                ) : null}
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
          <Card>
            <View style={styles.row}>
              <View style={styles.grow}>
                <PlacePicker
                  label={t("from")}
                  endpoint={search.origin}
                  stops={network.stops}
                  onSelect={(stop) =>
                    search.setOrigin({ coordinates: stop.coordinates, stop })
                  }
                />
              </View>
              <IconButton label={t("myLocation")} onPress={locate}>
                <Crosshair color={colors.teal700} size={22} />
              </IconButton>
            </View>
            <View style={styles.row}>
              <View style={styles.grow}>
                <PlacePicker
                  label={t("to")}
                  endpoint={search.destination}
                  stops={network.stops}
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
            <View style={styles.row}>
              <Copy style={styles.grow}>{t("passenger")}</Copy>
              <Counter
                value={search.passengers}
                min={1}
                max={4}
                onChange={search.setPassengers}
              />
            </View>
            <Button
              label={t("search")}
              disabled={
                !search.origin || !search.destination || !session.online
              }
              busy={results.isLoading}
              onPress={() => {
                if (submitted) void results.refetch();
                else setSubmitted(true);
              }}
            />
          </Card>
          {active.data ? (
            <Button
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
          {request.isError ? (
            <Banner
              message={t(
                asError(request.error).includes("ACTIVE_REQUEST")
                  ? "activeExisting"
                  : "unavailable",
              )}
            />
          ) : null}
          {results.isError ? <Banner message={t("error")} /> : null}
          {results.data ? (
            <>
              <Copy variant="h2">{t("results")}</Copy>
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
