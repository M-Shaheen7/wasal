import { Pressable, StyleSheet, View } from "react-native";
import { useCopy, type Language } from "../i18n";
import { useUi } from "../store/ui";
import { colors, radius, space } from "../theme/tokens";
import { Copy } from "./ui";

const choices = [
  { language: "ar", label: "arabic" },
  { language: "en", label: "english" },
] as const;

export function LanguageSelector() {
  const { t } = useCopy();
  const language = useUi((state) => state.language);
  const setLanguage = useUi((state) => state.setLanguage);

  return (
    <View style={styles.rail}>
      {choices.map(({ language: option, label }) => (
        <LanguageOption
          key={option}
          label={t(label)}
          selected={language === option}
          onPress={() => setLanguage(option)}
          language={option}
        />
      ))}
    </View>
  );
}

function LanguageOption({
  label,
  selected,
  onPress,
  language,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  language: Language;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLanguage={language}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        selected && styles.selected,
        pressed && styles.pressed,
      ]}
    >
      <Copy
        strong
        style={styles.label}
        tone={selected ? colors.teal700 : colors.ink500}
      >
        {label}
      </Copy>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rail: {
    flexDirection: "row",
    backgroundColor: colors.teal50,
    padding: space.xs,
    gap: space.xs,
    borderRadius: radius.md,
  },
  option: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.sm,
    justifyContent: "center",
    paddingHorizontal: space.sm,
  },
  selected: { backgroundColor: colors.white },
  pressed: { opacity: 0.7 },
  label: { textAlign: "center" },
});
