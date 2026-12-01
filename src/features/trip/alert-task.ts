import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { AppRegistry, Platform } from "react-native";

export const pickupChannel = "wasal-pickup";
export const requestChannel = "wasal-requests";
export const alertKey = (id: string) => `wasal-pickup-alert:${id}`;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function notificationPermission(
  pickupLabel: string,
  requestLabel: string,
) {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(pickupChannel, {
      name: pickupLabel,
      importance: AndroidImportance.HIGH,
    });
    await Notifications.setNotificationChannelAsync(requestChannel, {
      name: requestLabel,
      importance: AndroidImportance.HIGH,
      sound: "request.wav",
    });
  }
  return (await Notifications.requestPermissionsAsync()).granted;
}

type PickupAlert = { requestId: string; title: string; body: string };
const posting = new Set<string>();

export async function showPickupAlert({ requestId, title, body }: PickupAlert) {
  if (posting.has(requestId)) return;
  posting.add(requestId);
  try {
    if (await AsyncStorage.getItem(alertKey(requestId))) return;
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    const identifier = `wasal-pickup:${requestId}`;
    const presented = await Notifications.getPresentedNotificationsAsync();
    if (!presented.some(({ request }) => request.identifier === identifier)) {
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: { title, body, data: { requestId } },
        trigger:
          Platform.OS === "android" ? { channelId: pickupChannel } : null,
      });
    }
    await AsyncStorage.setItem(alertKey(requestId), "shown");
  } finally {
    posting.delete(requestId);
  }
}

AppRegistry.registerHeadlessTask("WasalPickupAlert", () => showPickupAlert);
