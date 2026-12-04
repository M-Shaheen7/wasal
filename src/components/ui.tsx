import {
  useMemo,
  type ComponentRef,
  type PropsWithChildren,
  type Ref,
} from "react";
import {
  ActivityIndicator,
  Image,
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
  type LucideIcon,
} from "lucide-react-native";
import BottomSheet, { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { useCopy } from "../i18n";
import { colors, fonts, radius, space, type } from "../theme/tokens";

export function Copy({
  variant = "body",
  tone = colors.ink800,
  strong = false,
  style,
  ...props
}: TextProps & {
  variant?: keyof typeof type;
  tone?: string;
  strong?: boolean;
}) {
  const { rtl } = useCopy();
  const heading = ["display", "h1", "h2", "h3"].includes(variant);
  const size = type[variant];
  return (
    <Text
      {...props}
      style={[
        {
          color: tone,
          fontFamily:
            variant === "display"
              ? rtl
                ? fonts.displayAr
                : fonts.displayLat
              : heading
                ? rtl
                  ? fonts.headingAr
                  : fonts.headingLat
                : rtl
                  ? strong
                    ? fonts.bodyArBold
                    : fonts.bodyAr
                  : strong
                    ? fonts.bodyLatBold
                    : fonts.bodyLat,
          fontSize: Math.max(12, size.size),
          lineHeight: size.line + (rtl ? 2 : 0),
          writingDirection: rtl ? "rtl" : "ltr",
          textAlign: "start",
        },
        style,
      ]}
    />
  );
}

export function Button({
  label,
  onPress,
  onLongPress,
  delayLongPress,
  accessibilityHint,
  disabled,
  busy,
  kind = "primary",
  driver = false,
  icon: Icon,
  style,
}: {
  label: string;
  onPress: () => void;
  onLongPress?: () => void;
  delayLongPress?: number;
  accessibilityHint?: string;
  disabled?: boolean;
  busy?: boolean;
  kind?: "primary" | "outline" | "danger" | "quiet";
  driver?: boolean;
  icon?: LucideIcon;
  style?: StyleProp<ViewStyle>;
}) {
  const foreground = disabled
    ? colors.ink500
    : kind === "outline" || kind === "quiet"
      ? colors.teal700
      : kind === "danger"
        ? colors.navy900
        : colors.white;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{
        disabled: Boolean(disabled || busy),
        busy: Boolean(busy),
      }}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      disabled={disabled || busy}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: driver ? 56 : kind === "quiet" ? 48 : 52,
          backgroundColor: disabled
            ? colors.line200
            : kind === "outline"
              ? pressed
                ? colors.teal50
                : colors.white
              : kind === "quiet"
                ? pressed
                  ? colors.teal50
                  : "transparent"
                : kind === "danger"
                  ? pressed
                    ? colors.coral50
                    : colors.danger50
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
        <>
          {Icon ? <Icon size={20} color={foreground} /> : null}
          <Copy
            variant={kind === "quiet" ? "bodySm" : "h3"}
            strong
            tone={foreground}
            style={styles.buttonLabel}
          >
            {label}
          </Copy>
        </>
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
  framed = false,
  large = false,
}: PropsWithChildren<{
  label: string;
  onPress: () => void;
  dark?: boolean;
  disabled?: boolean;
  framed?: boolean;
  large?: boolean;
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
        large && styles.largeIcon,
        framed && !dark && styles.framedIcon,
        framed && dark && styles.darkIcon,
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
    <View style={styles.chip}>
      <View style={[styles.lineSwatch, { backgroundColor: color }]} />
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
  brand = false,
}: PropsWithChildren<{
  title?: string;
  onBack?: () => void;
  action?: React.ReactNode;
  brand?: boolean;
}>) {
  const { rtl, t } = useCopy();
  const Chevron = rtl ? ChevronRight : ChevronLeft;
  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      {title ? (
        <View style={styles.header}>
          {onBack ? (
            <IconButton label={t("back")} onPress={onBack} dark>
              <Chevron size={24} color={colors.white} />
            </IconButton>
          ) : null}
          {brand ? <BrandMark /> : null}
          <Copy variant="h2" tone={colors.white} style={styles.grow}>
            {title}
          </Copy>
          {action}
        </View>
      ) : null}
      <SafeAreaView style={styles.surface} edges={["bottom"]}>
        {children}
      </SafeAreaView>
    </SafeAreaView>
  );
}

export function BrandMark({ large = false }: { large?: boolean }) {
  return (
    <Image
      accessible={false}
      source={require("../../assets/brand/splash.png")}
      style={large ? styles.largeMark : styles.mark}
    />
  );
}

export type PanelRef = ComponentRef<typeof BottomSheet>;

export function Panel({
  children,
  sheetRef,
}: PropsWithChildren<{ sheetRef: Ref<PanelRef> }>) {
  const snapPoints = useMemo(() => ["20%", "55%", "89%"], []);
  return (
    <BottomSheet
      ref={sheetRef}
      index={1}
      snapPoints={snapPoints}
      enableDynamicSizing={false}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      style={styles.sheetShadow}
      backgroundStyle={styles.sheet}
      handleIndicatorStyle={styles.handle}
    >
      <BottomSheetScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.sheetContent}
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
  capacity,
  disabled = false,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  large?: boolean;
  capacity?: string;
  disabled?: boolean;
}) {
  const { t, number } = useCopy();
  return (
    <View style={large ? styles.largeCounter : styles.counter}>
      <IconButton
        label={t("subtract")}
        onPress={() => onChange(value - 1)}
        disabled={disabled || value <= min}
        framed
        large={large}
      >
        <Minus color={colors.teal700} size={large ? 30 : 22} />
      </IconButton>
      <View style={styles.counterValue}>
        <Copy
          variant={large ? "display" : "h3"}
          style={[styles.count, large && styles.largeCount]}
        >
          {number(value)}
        </Copy>
        {capacity ? (
          <Copy variant="caption" tone={colors.ink500} style={styles.center}>
            {capacity}
          </Copy>
        ) : null}
      </View>
      <IconButton
        label={t("add")}
        onPress={() => onChange(value + 1)}
        disabled={disabled || value >= max}
        framed
        large={large}
      >
        <Plus color={colors.teal700} size={large ? 30 : 22} />
      </IconButton>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.navy900 },
  surface: { flex: 1, backgroundColor: colors.sand50 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 64,
    gap: space.md,
    paddingHorizontal: space.lg,
    backgroundColor: colors.navy900,
  },
  content: { padding: space.lg, gap: space.md },
  sheetContent: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.xl,
    gap: space.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.sm,
  },
  grow: { flex: 1 },
  center: { textAlign: "center" },
  buttonLabel: { textAlign: "center", flexShrink: 1 },
  mark: { width: 36, height: 36, borderRadius: radius.md },
  largeMark: { width: 56, height: 56, borderRadius: radius.lg },
  count: { minWidth: 28, textAlign: "center", fontVariant: ["tabular-nums"] },
  largeCount: { fontSize: 50, lineHeight: 62, color: colors.navy900 },
  counter: { flexDirection: "row", alignItems: "center", gap: space.xs },
  largeCounter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  counterValue: { alignItems: "center" },
  icon: {
    width: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
  },
  largeIcon: { width: 64, minHeight: 64 },
  framedIcon: { backgroundColor: colors.teal50 },
  darkIcon: { borderWidth: 1, borderColor: colors.teal700 },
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
    flexDirection: "row",
    gap: space.sm,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    borderWidth: 1,
    borderColor: colors.line200,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    backgroundColor: colors.white,
  },
  lineSwatch: { width: 8, height: 8, borderRadius: radius.pill },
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
  sheetShadow: {
    elevation: 8,
    shadowColor: colors.navy900,
    shadowOpacity: 0.12,
    shadowRadius: 16,
  },
  handle: { backgroundColor: colors.ink300, width: 36 },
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
