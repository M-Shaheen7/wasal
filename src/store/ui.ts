import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Language } from "../i18n";
import type { Coordinate, Stop } from "../api/types";

type Role = "rider" | "driver";
export type Endpoint = { coordinates: Coordinate; stop?: Stop };

interface UiState {
  language: Language;
  role: Role;
  setLanguage: (language: Language) => void;
  setRole: (role: Role) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      language: "ar",
      role: "rider",
      setLanguage: (language) => set({ language }),
      setRole: (role) => set({ role }),
    }),
    { name: "wasal-ui", storage: createJSONStorage(() => AsyncStorage) },
  ),
);

interface SearchState {
  origin: Endpoint | null;
  destination: Endpoint | null;
  passengers: number;
  excluded: string[];
  setOrigin: (origin: Endpoint | null) => void;
  setDestination: (destination: Endpoint | null) => void;
  setPassengers: (passengers: number) => void;
  exclude: (id: string) => void;
  swap: () => void;
}

export const useSearch = create<SearchState>((set) => ({
  origin: null,
  destination: null,
  passengers: 1,
  excluded: [],
  setOrigin: (origin) => set({ origin, excluded: [] }),
  setDestination: (destination) => set({ destination, excluded: [] }),
  setPassengers: (passengers) => set({ passengers, excluded: [] }),
  exclude: (id) =>
    set(({ excluded }) => ({
      excluded: Array.from(new Set([...excluded, id])),
    })),
  swap: () =>
    set(({ origin, destination }) => ({
      origin: destination,
      destination: origin,
      excluded: [],
    })),
}));
