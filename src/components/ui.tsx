import { useMemo, type PropsWithChildren } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
} from "lucide-react-native";
import BottomSheet, { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { useCopy } from "../i18n";
import { colors, fonts, radius, space, type } from "../theme/tokens";

export function Copy({
  variant = "body",
  tone = colors.ink800,
  style,
  ...props
}: TextProps & { variant?: keyof typeof type; tone?: string }) {
  const { rtl } = useCopy();
  const heading = ["display", "h1", "h2", "h3"].includes(variant);
  const size = type[variant];
  return (
    <Text
      {...props}
      style={[
        {
          color: tone,
          fontFamily: heading
            ? rtl
              ? fonts.headingAr
              : fonts.headingLat
            : rtl
              ? fonts.bodyAr
              : fonts.bodyLat,
          fontSize: Math.max(12, size.size),
          lineHeight: size.line + (rtl ? 2 : 0),
          writingDirection: rtl ? "rtl" : "ltr",
          textAlign: rtl ? "right" : "left",
        },
        style,
      ]}
    />
  );
}

export function Button({
  label,
  onPress,
  disabled,
  busy,
  kind = "primary",
  driver = false,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  kind?: "primary" | "outline" | "danger";
  driver?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const foreground = disabled
    ? colors.ink500
    : kind === "outline"
      ? colors.teal700
      : colors.white;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{
        disabled: Boolean(disabled || busy),
        busy: Boolean(busy),
      }}
      accessibilityLabel={label}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: driver ? 56 : 52,
          backgroundColor: disabled
            ? colors.line200
            : kind === "outline"
              ? colors.white
              : kind === "danger"
                ? colors.navy900
                : pressed
                  ? colors.teal700
                  : colors.teal600,
          borderWidth: kind === "outline" ? 1.5 : 0,
          borderColor: colors.teal600,
        },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <Copy variant="h3" tone={foreground} style={styles.center}>
          {label}
        </Copy>
      )}
    </Pressable>
  );
}

export function IconButton({
  label,
  onPress,
  children,
  dark = false,
  disabled = false,
}: PropsWithChildren<{
  label: string;
  onPress: () => void;
  dark?: boolean;
  disabled?: boolean;
}>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.icon,
        (pressed || disabled) && {
          backgroundColor: dark ? colors.teal700 : colors.teal50,
        },
      ]}
    >
      {children}
    </Pressable>
  );
}

export function Card({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Banner({
  message,
  alert = false,
}: {
  message: string;
  alert?: boolean;
}) {
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.banner, alert && styles.alert]}
    >
      {alert ? <Bell color={colors.ink800} size={20} /> : null}
      <Copy variant="bodySm" style={styles.grow}>
        {message}
      </Copy>
    </View>
  );
}

export function LineChip({ code, color }: { code: string; color: string }) {
  return (
    <View style={[styles.chip, { borderColor: color }]}>
      <Text style={styles.code}>{code}</Text>
    </View>
  );
}

export function SeatIndicator({
  seats,
  full = false,
}: {
  seats: number;
  full?: boolean;
}) {
  const { number, t } = useCopy();
  const unavailable = full || seats === 0;
  return (
    <View
      style={[
        styles.seats,
        {
          backgroundColor: unavailable
            ? colors.danger50
            : seats <= 2
              ? colors.warning50
              : colors.success50,
        },
      ]}
    >
      <Copy variant="bodySm">
        {unavailable ? t("full") : t("seats", { number: number(seats) })}
      </Copy>
    </View>
  );
}

export function Screen({
  title,
  children,
  onBack,
  action,
}: PropsWithChildren<{
  title: string;
  onBack?: () => void;
  action?: React.ReactNode;
}>) {
  const { rtl, t } = useCopy();
  const Chevron = rtl ? ChevronRight : ChevronLeft;
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        {onBack ? (
          <IconButton label={t("back")} onPress={onBack} dark>
            <Chevron size={24} color={colors.white} />
          </IconButton>
        ) : null}
        <Copy variant="h2" tone={colors.white} style={styles.grow}>
          {title}
        </Copy>
        {action}
      </View>
      {children}
    </SafeAreaView>
  );
}

export function Panel({ children }: PropsWithChildren) {
  const snapPoints = useMemo(() => ["25%", "50%", "90%"], []);
  return (
    <BottomSheet
      index={1}
      snapPoints={snapPoints}
      enableDynamicSizing={false}
      backgroundStyle={styles.sheet}
      handleIndicatorStyle={styles.handle}
    >
      <BottomSheetScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {children}
      </BottomSheetScrollView>
    </BottomSheet>
  );
}

export function Counter({
  value,
  min,
  max,
  onChange,
  large = false,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  large?: boolean;
}) {
  const { t, number } = useCopy();
  return (
    <View style={styles.row}>
      <IconButton
        label={t("subtract")}
        onPress={() => onChange(value - 1)}
        disabled={value <= min}
      >
        <Minus color={colors.teal700} size={large ? 30 : 22} />
      </IconButton>
      <Copy variant={large ? "display" : "h2"} style={styles.count}>
        {number(value)}
      </Copy>
      <IconButton
        label={t("add")}
        onPress={() => onChange(value + 1)}
        disabled={value >= max}
      >
        <Plus color={colors.teal700} size={large ? 30 : 22} />
      </IconButton>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand50 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 58,
    gap: space.sm,
    paddingHorizontal: space.lg,
    backgroundColor: colors.navy900,
  },
  content: { padding: space.lg, gap: space.md },
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.sm,
  },
  grow: { flex: 1 },
  center: { textAlign: "center" },
  count: { minWidth: 42, textAlign: "center", fontVariant: ["tabular-nums"] },
  icon: {
    width: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
  },
  card: {
    padding: space.lg,
    gap: space.sm,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line200,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    backgroundColor: colors.teal50,
    padding: space.md,
    borderRadius: radius.md,
  },
  alert: {
    backgroundColor: colors.sun50,
    borderStartWidth: 4,
    borderStartColor: colors.sun400,
  },
  button: {
    minWidth: 48,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    justifyContent: "center",
    alignItems: "center",
  },
  chip: {
    borderWidth: 2,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    backgroundColor: colors.white,
  },
  code: {
    fontFamily: fonts.code,
    fontSize: 13,
    color: colors.navy900,
    writingDirection: "ltr",
  },
  seats: {
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    alignSelf: "flex-start",
  },
  sheet: {
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
    backgroundColor: colors.white,
  },
  handle: { backgroundColor: colors.ink300 },
  input: {
    borderWidth: 1,
    borderColor: colors.line200,
    borderRadius: radius.md,
    minHeight: 48,
    backgroundColor: colors.white,
    color: colors.ink800,
    fontSize: 15,
    paddingHorizontal: space.md,
  },
});
