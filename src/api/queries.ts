import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { demoMode, rpc, supabase } from "./client";
import { demoDb, demoPositions, tickDemo } from "./demo";
import type {
  Coordinate,
  Network,
  Position,
  SearchResult,
  Shift,
  Trip,
  Vehicle,
} from "./types";

const networkCache = demoMode
  ? "wasal-demo-network-v1"
  : "wasal-map-network-v1";
export const emptyNetwork: Network = { lines: [], stops: [] };
export const searchArgs = (
  origin: Coordinate,
  destination: Coordinate,
  passengers: number,
) => ({
  origin_lon: origin[0],
  origin_lat: origin[1],
  destination_lon: destination[0],
  destination_lat: destination[1],
  passengers,
});

export function useNetwork(enabled = true) {
  const queryClient = useQueryClient();
  useEffect(() => {
    void AsyncStorage.getItem(networkCache)
      .then((stored) => {
        if (stored && !queryClient.getQueryData(["network"])) {
          queryClient.setQueryData(["network"], JSON.parse(stored) as Network, {
            updatedAt: 1,
          });
        }
      })
      .catch(() => undefined);
  }, [queryClient]);
  return useQuery({
    queryKey: ["network"],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const network = await rpc<Network>("map_network");
      void AsyncStorage.setItem(networkCache, JSON.stringify(network)).catch(
        () => undefined,
      );
      return network;
    },
  });
}

export function useVehicles(enabled = true) {
  return useQuery({
    queryKey: ["vehicles"],
    enabled,
    queryFn: async () => {
      if (demoMode) return demoDb.getState().fleet;
      const { data, error } = await supabase
        .from("vehicles")
        .select("id,line_id,type,capacity,seats_free,is_simulated");
      if (error) throw error;
      return data as Vehicle[];
    },
  });
}

export function usePositions(enabled = true) {
  return useQuery({
    queryKey: ["positions"],
    enabled,
    refetchInterval: demoMode ? 1500 : false,
    queryFn: async () => {
      if (demoMode) return demoPositions();
      const { data, error } = await supabase
        .from("vehicle_positions_latest")
        .select(
          "vehicle_id,longitude,latitude,heading,speed_mps,recorded_at,source",
        )
        .gt("recorded_at", new Date(Date.now() - 90_000).toISOString());
      if (error) throw error;
      return data as Position[];
    },
  });
}

export function useTripSearch(args: ReturnType<typeof searchArgs> | null) {
  return useQuery({
    queryKey: ["search", args],
    enabled: args !== null,
    queryFn: () => rpc<SearchResult>("search_trip", args ?? undefined),
  });
}

export function useShift() {
  return useQuery({
    queryKey: ["shift"],
    queryFn: async () => {
      if (demoMode) return demoDb.getState().shift;
      const { data, error } = await supabase
        .from("driver_sessions")
        .select("id,vehicle_id,line_id")
        .is("ended_at", null)
        .maybeSingle();
      if (error) throw error;
      return data as Shift | null;
    },
  });
}

export function useTrip(id: string) {
  return useQuery({
    queryKey: ["trip", id],
    enabled: Boolean(id),
    queryFn: () => rpc<Trip | null>("get_trip", { request_id: id }),
  });
}

export function useLiveUpdates(userId: string | null) {
  const client = useQueryClient();
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!userId) return;
    if (demoMode) {
      const unsubscribe = demoDb.subscribe(() => {
        void client.invalidateQueries(undefined, { cancelRefetch: false });
      });
      tickDemo();
      const clock = setInterval(tickDemo, 1000);
      return () => {
        clearInterval(clock);
        unsubscribe();
      };
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    const pending = new Set<string>();
    const invalidate = (...keys: string[]) => {
      keys.forEach((key) => pending.add(key));
      if (timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        for (const key of pending)
          void client.invalidateQueries(
            { queryKey: [key] },
            { cancelRefetch: false },
          );
        pending.clear();
      }, 120);
    };

    const channel = supabase
      .channel(`wasal:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "vehicles" },
        () => invalidate("vehicles", "search", "assigned"),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "vehicle_positions_latest" },
        () => invalidate("positions", "search"),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "seat_requests" },
        () => invalidate("trip", "activeTrip", "inbox"),
      )
      .subscribe((state) => {
        if (!active) return;
        setConnected(state === "SUBSCRIBED");
        if (state === "SUBSCRIBED") {
          invalidate(
            "network",
            "vehicles",
            "positions",
            "search",
            "inbox",
            "trip",
            "shift",
            "activeTrip",
            "assigned",
          );
        }
      });
    return () => {
      active = false;
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [client, userId]);
  return demoMode || connected;
}
