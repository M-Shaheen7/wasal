import * as Location from "expo-location";
import { useCallback, useEffect, useState } from "react";
import type { Coordinate } from "../../api/types";
import { useSearch } from "../../store/ui";

export interface UserFix {
  coordinates: Coordinate;
  accuracy: number;
}

export function useLocate() {
  const [fix, setFix] = useState<UserFix | null>(null);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const [failed, setFailed] = useState(false);
  const setOrigin = useSearch((state) => state.setOrigin);

  const locate = useCallback(
    async (asOrigin: boolean, prompt = true) => {
      setBusy(true);
      setFailed(false);
      setDenied(false);
      try {
        const permission = prompt
          ? await Location.requestForegroundPermissionsAsync()
          : await Location.getForegroundPermissionsAsync();
        if (!permission.granted) {
          if (prompt) setDenied(true);
          return;
        }
        const { coords } = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        const result: UserFix = {
          coordinates: [coords.longitude, coords.latitude],
          accuracy: coords.accuracy ?? 0,
        };
        setFix(result);
        if (asOrigin && (prompt || !useSearch.getState().origin))
          setOrigin(result);
      } catch {
        setFailed(true);
      } finally {
        setBusy(false);
      }
    },
    [setOrigin],
  );
  useEffect(() => {
    if (useSearch.getState().origin) return;
    let active = true;
    void Location.getForegroundPermissionsAsync()
      .then(({ granted }) => {
        if (granted && active) void locate(true, false);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [locate]);
  return { fix, locate, failed, denied, busy };
}
