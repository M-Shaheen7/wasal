import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { asError, rpc } from "../../api/client";
import { distanceMetres } from "../../lib/geo";
import { colors } from "../../theme/tokens";

const locationTask = "wasal-driver-location";
const storage = "wasal-driver-queue";
const pendingEnd = "wasal-driver-pending-end";

interface DriverPoint {
  lng: number;
  lat: number;
  recorded_at: string;
  heading: number | null;
  speed_mps: number | null;
}
interface StoredShift {
  id: string;
  trackingStartedAt?: number;
  points: DriverPoint[];
  last: DriverPoint | null;
}

let sequence: Promise<unknown> = Promise.resolve();
function serialized<T>(work: () => Promise<T>) {
  const operation = sequence.then(work, work);
  sequence = operation.catch(() => undefined);
  return operation;
}

async function flush(shift: StoredShift) {
  if (!shift.points.length) return;
  try {
    await rpc("post_positions", { session_id: shift.id, points: shift.points });
    await AsyncStorage.setItem(
      storage,
      JSON.stringify({ ...shift, points: [] }),
    );
  } catch (error) {
    if (asError(error).includes("NOT_YOUR_SHIFT")) {
      await stopNativeUpdates();
      await AsyncStorage.removeItem(storage);
    }
  }
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(
  locationTask,
  async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    await serialized(async () => {
      if (await AsyncStorage.getItem(pendingEnd)) return;
      const saved = await AsyncStorage.getItem(storage);
      if (!saved) return;
      const shift: StoredShift = JSON.parse(saved);
      const locations = [...data.locations].sort(
        (a, b) => a.timestamp - b.timestamp,
      );
      for (const { coords, timestamp } of locations) {
        if (shift.trackingStartedAt && timestamp < shift.trackingStartedAt)
          continue;
        const elapsed = shift.last
          ? (timestamp - Date.parse(shift.last.recorded_at)) / 1000
          : 0;
        if (shift.last && elapsed <= 0) continue;
        const travelled = shift.last
          ? distanceMetres(
              [shift.last.lng, shift.last.lat],
              [coords.longitude, coords.latitude],
            )
          : 0;
        const speed =
          coords.speed !== null && coords.speed >= 0
            ? coords.speed
            : shift.last && elapsed > 0 && elapsed <= 15
              ? travelled / elapsed
              : null;
        const wasSafe =
          shift.last?.speed_mps != null && shift.last.speed_mps <= 2;
        const isSafe = speed !== null && speed <= 2;
        if (shift.last && elapsed < 5 && travelled < 15 && wasSafe === isSafe) {
          continue;
        }
        const point: DriverPoint = {
          lng: coords.longitude,
          lat: coords.latitude,
          recorded_at: new Date(timestamp).toISOString(),
          heading:
            coords.heading !== null &&
            coords.heading >= 0 &&
            coords.heading < 360
              ? coords.heading
              : null,
          speed_mps: speed,
        };
        shift.points.push(point);
        shift.last = point;
      }
      shift.points = shift.points.slice(-50);
      await AsyncStorage.setItem(storage, JSON.stringify(shift));
      await flush(shift);
    });
  },
);

async function stopNativeUpdates() {
  if (await Location.hasStartedLocationUpdatesAsync(locationTask)) {
    await Location.stopLocationUpdatesAsync(locationTask);
  }
}

export const hasDriverUpdates = () =>
  Location.hasStartedLocationUpdatesAsync(locationTask);

export async function grantDriverLocation() {
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted) return false;
  return (await Location.requestBackgroundPermissionsAsync()).granted;
}

export async function startDriverUpdates(
  id: string,
  title: string,
  body: string,
) {
  await serialized(async () => {
    await AsyncStorage.setItem(
      storage,
      JSON.stringify({
        id,
        trackingStartedAt: Date.now(),
        points: [],
        last: null,
      } satisfies StoredShift),
    );
    try {
      await Location.startLocationUpdatesAsync(locationTask, {
        accuracy: Location.Accuracy.High,
        timeInterval: 1000,
        distanceInterval: 0,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: title,
          notificationBody: body,
          notificationColor: colors.teal600,
        },
      });
    } catch (error) {
      await AsyncStorage.removeItem(storage);
      throw error;
    }
  });
}

export async function endDriverSharing() {
  await AsyncStorage.setItem(pendingEnd, "true");
  await stopNativeUpdates();
  await serialized(async () => {
    await AsyncStorage.removeItem(storage);
    await rpc("end_shift");
    await AsyncStorage.removeItem(pendingEnd);
  });
}

export async function syncDriverQueue() {
  return serialized(async () => {
    if (await AsyncStorage.getItem(pendingEnd)) {
      await rpc("end_shift");
      await AsyncStorage.removeItem(pendingEnd);
      return;
    }
    const saved = await AsyncStorage.getItem(storage);
    if (saved) await flush(JSON.parse(saved) as StoredShift);
  });
}
