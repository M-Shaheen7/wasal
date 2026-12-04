import {
  onlineManager,
  focusManager,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import NetInfo from "@react-native-community/netinfo";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState } from "react-native";
import { useStore } from "zustand";
import { configured, demoMode, supabase } from "../../api/client";
import { demoDb } from "../../api/demo";
import { useLiveUpdates } from "../../api/queries";
import type { Profile } from "../../api/types";

type SessionIdentity = { user: { id: string } };

const SessionContext = createContext<{
  session: SessionIdentity | null;
  busy: boolean;
  online: boolean;
  live: boolean;
}>({ session: null, busy: true, online: true, live: false });

export function SessionProvider({ children }: PropsWithChildren) {
  const Provider = demoMode ? DemoSessionProvider : SupabaseSessionProvider;
  return <Provider>{children}</Provider>;
}

function DemoSessionProvider({ children }: PropsWithChildren) {
  const profile = useStore(demoDb, (state) => state.profile);
  const [busy, setBusy] = useState(!demoDb.persist.hasHydrated());
  const live = useLiveUpdates(profile?.id ?? null);
  useEffect(() => {
    if (!demoDb.persist.hasHydrated()) {
      void Promise.resolve(demoDb.persist.rehydrate()).finally(() =>
        setBusy(false),
      );
    }
  }, []);
  return (
    <SessionContext.Provider
      value={{
        session: profile ? { user: { id: profile.id } } : null,
        busy,
        online: true,
        live,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

function SupabaseSessionProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<SessionIdentity | null>(null);
  const [busy, setBusy] = useState(configured);
  const [online, setOnline] = useState(true);
  const live = useLiveUpdates(session?.user.id ?? null);

  useEffect(() => {
    if (!configured) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === "SIGNED_OUT") queryClient.clear();
      setSession(next);
      setBusy(false);
    });
    const handle = AppState.addEventListener("change", (state) => {
      focusManager.setFocused(state === "active");
      if (state === "active") supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    const unsubscribe = NetInfo.addEventListener((state) => {
      const isOnline =
        state.isConnected !== false && state.isInternetReachable !== false;
      onlineManager.setOnline(isOnline);
      setOnline(isOnline);
    });
    return () => {
      subscription.unsubscribe();
      handle.remove();
      unsubscribe();
    };
  }, [queryClient]);

  return (
    <SessionContext.Provider value={{ session, busy, online, live }}>
      {children}
    </SessionContext.Provider>
  );
}

export const useSession = () => useContext(SessionContext);

export function useProfile() {
  const { session } = useSession();
  return useQuery({
    queryKey: ["profile", session?.user.id],
    enabled: Boolean(session),
    queryFn: async () => {
      if (demoMode) return demoDb.getState().profile;
      const { data, error } = await supabase
        .from("profiles")
        .select("id,display_name,role,demo_operator")
        .maybeSingle();
      if (error) throw error;
      return data as Profile | null;
    },
  });
}
