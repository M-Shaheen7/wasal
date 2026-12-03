import { Check } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import type { TripStatus } from "../../api/types";
import { Copy } from "../../components/ui";
import { useCopy, type Message } from "../../i18n";
import { colors, radius, space } from "../../theme/tokens";

const steps: { status: TripStatus; copy: Message }[] = [
  { status: "accepted", copy: "reserved" },
  { status: "approaching", copy: "approaching" },
  { status: "at_pickup", copy: "at_pickup" },
  { status: "onboard", copy: "onboard" },
  { status: "completed", copy: "completed" },
];

export function Stepper({ status }: { status: TripStatus }) {
  const { t } = useCopy();
  const current = steps.findIndex((step) => step.status === status);
  if (current < 0) return null;
  return (
    <View style={styles.list}>
      <View style={styles.track}>
        <View style={[styles.trackProgress, { width: `${current * 25}%` }]} />
      </View>
      {steps.map((step, index) => (
        <View
          key={step.status}
          style={styles.step}
          accessibilityLabel={t(step.copy)}
          accessibilityState={{ selected: index === current }}
        >
          <View
            style={[
              styles.dot,
              index === current && styles.current,
              index < current && styles.past,
            ]}
          >
            {index < current ? <Check size={12} color={colors.white} /> : null}
          </View>
          <Copy
            variant="caption"
            strong={index === current}
            tone={index <= current ? colors.teal700 : colors.ink500}
            style={styles.label}
          >
            {t(step.copy)}
          </Copy>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: space.sm,
  },
  track: {
    position: "absolute",
    start: "10%",
    end: "10%",
    top: space.sm + 9,
    height: 2,
    backgroundColor: colors.line200,
  },
  trackProgress: { height: 2, backgroundColor: colors.teal600 },
  step: { flex: 1, alignItems: "center", gap: space.xs },
  dot: {
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    backgroundColor: colors.line200,
    alignItems: "center",
    justifyContent: "center",
  },
  current: {
    backgroundColor: colors.white,
    borderColor: colors.teal600,
    borderWidth: 3,
  },
  past: { backgroundColor: colors.teal700 },
  label: { textAlign: "center" },
});
