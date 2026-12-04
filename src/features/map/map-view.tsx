import {
  Camera,
  GeoJSONSource,
  Layer,
  Map as NativeMap,
  Marker,
  type CameraRef,
  type StyleSpecification,
} from "@maplibre/maplibre-react-native";
import { MapPin, Navigation, Shield } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Linking,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { demoMode } from "../../api/client";
import type {
  Coordinate,
  Line,
  Network,
  Position,
  Stop,
} from "../../api/types";
import { Copy, IconButton } from "../../components/ui";
import { TransitIcon } from "../../components/transit-icon";
import { useCopy } from "../../i18n";
import { ageSeconds, interpolate } from "../../lib/geo";
import { useClock } from "../../lib/use-clock";
import { colors, radius, space } from "../../theme/tokens";
import type { UserFix } from "./location";

const mapStyle =
  process.env.EXPO_PUBLIC_MAP_STYLE_URL ||
  "https://tiles.openfreemap.org/styles/liberty";
const blankStyle: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": colors.sand50 },
    },
  ],
};
const cairo: Coordinate = [31.24, 30.05];

interface TripOverlay {
  id: string;
  pickup: Stop;
  dropoff: Stop;
  coordinates: Coordinate[];
  vehicleId?: string;
}

interface Props {
  network: Network;
  positions?: Position[];
  lines?: string | null;
  fix?: UserFix | null;
  overlay?: TripOverlay;
  walkFrom?: Coordinate;
  onLocate?: () => void;
  onStop?: (stop: Stop) => void;
  onVehicle?: (position: Position, line: Line) => void;
  vehicleLines?: ReadonlyMap<string, string>;
}

function collection<G extends GeoJSON.Geometry>(
  features: GeoJSON.Feature<G>[],
): GeoJSON.FeatureCollection<G> {
  return { type: "FeatureCollection", features };
}

function path(coordinates: Coordinate[][]) {
  return collection(
    coordinates
      .filter((line) => line.length > 1)
      .map((line): GeoJSON.Feature<GeoJSON.LineString> => ({
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: line },
      })),
  );
}

function accuracyRing({
  accuracy,
  coordinates: [longitude, latitude],
}: UserFix) {
  const scale = 111_320;
  const longitudeScale = scale * Math.cos((latitude * Math.PI) / 180);
  const coordinates = Array.from({ length: 33 }, (_, index) => {
    const angle = (index * Math.PI) / 16;
    return [
      longitude + (Math.cos(angle) * accuracy) / longitudeScale,
      latitude + (Math.sin(angle) * accuracy) / scale,
    ];
  });
  return collection([
    {
      type: "Feature",
      properties: {},
      geometry: { type: "Polygon", coordinates: [coordinates] },
    },
  ]);
}

function VehicleMarker({
  position,
  line,
  selected,
  reduceMotion,
  stale,
  onPress,
}: {
  position: Position;
  line: Line;
  selected: boolean;
  reduceMotion: boolean;
  stale: boolean;
  onPress?: () => void;
}) {
  const { t } = useCopy();
  const actual = useRef<Coordinate>([position.longitude, position.latitude]);
  const [shown, show] = useState<Coordinate>([
    position.longitude,
    position.latitude,
  ]);
  useEffect(() => {
    const target: Coordinate = [position.longitude, position.latitude];
    const start = actual.current;
    const began = Date.now();
    let frame = 0;
    let last = 0;
    const step = () => {
      const now = Date.now();
      const elapsed = now - began;
      const progress = reduceMotion ? 1 : Math.min(1, elapsed / 1000);
      if (progress === 1 || now - last >= 30) {
        last = now;
        actual.current = interpolate(start, target, progress);
        show(actual.current);
      }
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [position.longitude, position.latitude, reduceMotion]);
  return (
    <Marker lngLat={shown} onPress={onPress}>
      <View
        pointerEvents="none"
        style={[styles.markerWrap, stale && { opacity: 0.5 }]}
      >
        <View
          style={[
            styles.marker,
            { borderColor: line.color },
            selected && styles.selectedMarker,
          ]}
        >
          <TransitIcon type={line.type} />
          {position.heading !== null ? (
            <Navigation
              fill={line.color}
              color={line.color}
              size={12}
              style={[
                styles.heading,
                { transform: [{ rotate: `${position.heading - 45}deg` }] },
              ]}
            />
          ) : null}
        </View>
        <Copy variant="caption" style={styles.mapCode}>
          {line.code}
          {position.source === "sim" ? ` · ${t("sim")}` : ""}
        </Copy>
      </View>
    </Marker>
  );
}

export function MapView({
  network,
  positions,
  lines,
  fix,
  overlay,
  walkFrom,
  onLocate,
  onStop,
  onVehicle,
  vehicleLines,
}: Props) {
  const { t, language } = useCopy();
  const { height } = useWindowDimensions();
  const demoPlanner = demoMode && Boolean(onLocate);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const camera = useRef<CameraRef>(null);
  const fitted = useRef<string | null>(null);
  const now = useClock(3000);
  const byLine = useMemo(
    () => new Map(network.lines.map((line) => [line.id, line])),
    [network.lines],
  );
  const byStop = useMemo(
    () => new Map(network.stops.map((stop) => [stop.id, stop])),
    [network.stops],
  );

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const listener = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (ready && fix && !overlay)
      camera.current?.easeTo({
        center: fix.coordinates,
        zoom: 16,
        duration: reduceMotion ? 0 : 350,
      });
  }, [ready, fix, overlay, reduceMotion]);
  useEffect(() => {
    if (!ready || !overlay) return;
    const vehicle = positions?.find(
      (position) => position.vehicle_id === overlay.vehicleId,
    );
    const fitKey = `${overlay.id}:${vehicle ? "vehicle" : "route"}`;
    if (fitted.current === fitKey) return;
    fitted.current = fitKey;
    const points = [
      overlay.pickup.coordinates,
      overlay.dropoff.coordinates,
      ...overlay.coordinates,
    ];
    if (walkFrom) points.push(walkFrom);
    if (vehicle) points.push([vehicle.longitude, vehicle.latitude]);
    const longitudes = points.map(([lng]) => lng);
    const latitudes = points.map(([, lat]) => lat);
    camera.current?.fitBounds(
      [
        Math.min(...longitudes) - 0.001,
        Math.min(...latitudes) - 0.001,
        Math.max(...longitudes) + 0.001,
        Math.max(...latitudes) + 0.001,
      ],
      {
        padding: { top: 62, bottom: 42, left: 36, right: 36 },
        duration: reduceMotion ? 0 : 500,
      },
    );
  }, [ready, overlay, positions, walkFrom, reduceMotion]);

  const route = useMemo(
    () =>
      collection(
        network.lines.map((line): GeoJSON.Feature<GeoJSON.LineString> => ({
          type: "Feature",
          id: line.id,
          properties: {
            color: line.color,
            selected: line.id === lines || line.id === overlay?.id,
          },
          geometry: { type: "LineString", coordinates: line.coordinates },
        })),
      ),
    [network.lines, lines, overlay?.id],
  );
  const stops = useMemo(
    () =>
      collection(
        network.stops.map((stop): GeoJSON.Feature<GeoJSON.Point> => ({
          type: "Feature",
          id: stop.id,
          properties: {
            stopId: stop.id,
            label: language === "ar" ? stop.name_ar : stop.name_en,
            safe: stop.is_safe_pickup,
            color: byLine.get(stop.line_ids[0] ?? "")?.color ?? colors.teal600,
          },
          geometry: { type: "Point", coordinates: stop.coordinates },
        })),
      ),
    [network.stops, byLine, language],
  );

  const vehicleMarkers = positions?.map((position) => {
    const age = ageSeconds(position.recorded_at, now);
    const line = byLine.get(vehicleLines?.get(position.vehicle_id) ?? "");
    if (!line || age >= 90) return null;
    return (
      <VehicleMarker
        key={position.vehicle_id}
        position={position}
        line={line}
        reduceMotion={reduceMotion}
        selected={overlay?.vehicleId === position.vehicle_id}
        stale={age > 30}
        onPress={onVehicle ? () => onVehicle(position, line) : undefined}
      />
    );
  });

  return (
    <View style={styles.container}>
      <NativeMap
        style={StyleSheet.absoluteFill}
        mapStyle={failed ? blankStyle : mapStyle}
        androidView="texture"
        attribution={false}
        logo={false}
        onDidFinishLoadingStyle={() => setReady(true)}
        onDidFailLoadingMap={() => {
          setReady(false);
          setFailed(true);
        }}
      >
        <Camera
          ref={camera}
          initialViewState={
            demoPlanner
              ? {
                  center: [31.232, 30.045],
                  zoom: 12.5,
                  padding: { bottom: height * 0.5 },
                }
              : { center: cairo, zoom: 11 }
          }
        />
        <GeoJSONSource id="wasal-lines" data={route}>
          <Layer
            id="line-casing"
            type="line"
            filter={["==", ["get", "selected"], true]}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{ "line-color": colors.white, "line-width": 9 }}
          />
          <Layer
            id="line-route"
            type="line"
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-color": ["get", "color"],
              "line-width": ["case", ["get", "selected"], 7, 5],
              "line-opacity":
                lines || overlay
                  ? ["case", ["get", "selected"], 1, 0.35]
                  : 0.85,
            }}
          />
        </GeoJSONSource>
        <GeoJSONSource
          id="wasal-stops"
          data={stops}
          onPress={(event) => {
            const id = event.nativeEvent.features[0]?.properties?.stopId;
            const stop = typeof id === "string" ? byStop.get(id) : undefined;
            if (stop) onStop?.(stop);
          }}
        >
          <Layer
            id="stop-points"
            type="circle"
            minzoom={12}
            paint={{
              "circle-radius": ["case", ["get", "safe"], 6, 3],
              "circle-color": [
                "case",
                ["get", "safe"],
                colors.teal600,
                colors.white,
              ],
              "circle-stroke-width": 2,
              "circle-stroke-color": ["get", "color"],
            }}
          />
          {!failed ? (
            <Layer
              id="stop-labels"
              type="symbol"
              minzoom={15}
              layout={{
                "text-field": ["get", "label"],
                "text-size": 13,
                "text-anchor": "top",
                "text-offset": [0, 0.6],
              }}
              paint={{
                "text-color": colors.ink800,
                "text-halo-color": colors.white,
                "text-halo-width": 1.5,
              }}
            />
          ) : null}
        </GeoJSONSource>
        {network.stops
          .filter((stop) => stop.is_safe_pickup)
          .map((stop) => (
            <Marker
              key={stop.id}
              lngLat={stop.coordinates}
              onPress={onStop ? () => onStop(stop) : undefined}
            >
              <View pointerEvents="none" style={styles.shield}>
                <Shield size={12} color={colors.white} />
              </View>
            </Marker>
          ))}
        {overlay ? (
          <>
            <GeoJSONSource
              id="wasal-trip-route"
              data={path([overlay.coordinates])}
            >
              <Layer
                id="trip-route"
                type="line"
                paint={{ "line-color": colors.teal700, "line-width": 7 }}
              />
            </GeoJSONSource>
            {walkFrom ? (
              <GeoJSONSource
                id="wasal-walk"
                data={path([[walkFrom, overlay.pickup.coordinates]])}
              >
                <Layer
                  id="walk-path"
                  type="line"
                  paint={{
                    "line-color": colors.ink800,
                    "line-width": 3,
                    "line-dasharray": [2, 2],
                  }}
                />
              </GeoJSONSource>
            ) : null}
            <Marker lngLat={overlay.pickup.coordinates}>
              <MapPin color={colors.coral500} fill={colors.coral50} size={30} />
            </Marker>
            <Marker lngLat={overlay.dropoff.coordinates}>
              <MapPin color={colors.navy900} fill={colors.white} size={30} />
            </Marker>
          </>
        ) : null}
        {vehicleMarkers}
        {fix ? (
          <>
            <GeoJSONSource id="accuracy" data={accuracyRing(fix)}>
              <Layer
                id="accuracy-circle"
                type="fill"
                paint={{ "fill-color": colors.info600, "fill-opacity": 0.18 }}
              />
            </GeoJSONSource>
            <Marker lngLat={fix.coordinates}>
              <View style={styles.userDot} />
            </Marker>
          </>
        ) : null}
      </NativeMap>
      <Pressable
        accessibilityRole="link"
        style={styles.attribution}
        onPress={() => {
          void Linking.openURL("https://www.openstreetmap.org/copyright").catch(
            () => undefined,
          );
        }}
      >
        <Copy variant="caption" tone={colors.ink500}>
          {t("attribution")}
        </Copy>
      </Pressable>
      {onLocate ? (
        <View style={styles.locate}>
          <IconButton
            label={t(demoMode ? "sampleLocation" : "locate")}
            onPress={onLocate}
            framed
          >
            <Navigation color={colors.teal700} size={23} />
          </IconButton>
        </View>
      ) : null}
      {failed ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setReady(false);
            setFailed(false);
          }}
          style={styles.retry}
        >
          <Copy variant="caption">{t("mapRetry")}</Copy>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.sand50 },
  attribution: {
    position: "absolute",
    top: space.sm,
    start: space.sm,
    paddingHorizontal: space.sm,
    minHeight: 48,
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line200,
  },
  locate: {
    position: "absolute",
    top: space.sm,
    end: space.sm,
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    elevation: 3,
  },
  retry: {
    position: "absolute",
    top: 60,
    start: space.sm,
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: space.sm,
    backgroundColor: colors.white,
    borderRadius: radius.md,
  },
  markerWrap: { alignItems: "center" },
  marker: {
    width: 36,
    height: 36,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedMarker: { width: 43, height: 43, backgroundColor: colors.teal50 },
  heading: {
    position: "absolute",
    top: -6,
    end: -5,
    backgroundColor: colors.white,
    borderRadius: radius.pill,
  },
  mapCode: {
    backgroundColor: colors.white,
    color: colors.navy900,
    writingDirection: "ltr",
    paddingHorizontal: space.xs,
    borderRadius: radius.sm,
  },
  shield: {
    backgroundColor: colors.teal600,
    padding: 2,
    borderRadius: radius.pill,
  },
  userDot: {
    width: 16,
    height: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.info600,
    borderWidth: 2,
    borderColor: colors.white,
  },
});
