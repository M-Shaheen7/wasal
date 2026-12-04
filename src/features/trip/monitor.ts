import AsyncStorage from "@react-native-async-storage/async-storage";
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
import { demoMode, publicKey, rpc, supabaseUrl } from "../../api/client";
import i18n from "../../i18n";
import { alertKey } from "./alert-task";

const monitor =
  Platform.OS === "android"
    ? requireOptionalNativeModule<{
        start(options: Record<string, string>): Promise<void>;
        stop(): Promise<void>;
      }>("WasalAlert")
    : null;

export const supportsPickupMonitor = !demoMode && Boolean(monitor);

export async function startPickupMonitor(requestId: string) {
  if (!monitor || (await AsyncStorage.getItem(alertKey(requestId)))) return;
  const token = await rpc<string | null>("pickup_alert_token", {
    request_id: requestId,
  });
  if (!token) return;
  await monitor.start({
    requestId,
    token,
    endpoint: `${supabaseUrl}/rest/v1/rpc/poll_pickup_alert`,
    apiKey: publicKey,
    monitor: i18n.t("monitorTrip"),
    stopLabel: i18n.t("stopMonitoring"),
    title: i18n.t("alertTitle"),
    body: i18n.t("alertBody", { line: "__LINE__" }),
  });
}

export async function stopPickupMonitor() {
  await monitor?.stop();
}
