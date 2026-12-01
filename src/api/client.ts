import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

export const supabaseUrl =
  process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") ?? "";
export const publicKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const configured = Boolean(supabaseUrl && publicKey);
export const demoMode = process.env.EXPO_PUBLIC_DEMO_MODE === "true";

export const supabase = createClient(
  supabaseUrl || "http://127.0.0.1:54321",
  publicKey || "unconfigured",
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

export async function rpc<T>(
  name: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

export function asError(error: unknown): string {
  return typeof error === "object" && error !== null && "message" in error
    ? String(error.message)
    : "";
}
