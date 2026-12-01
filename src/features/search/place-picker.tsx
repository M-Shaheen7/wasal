import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import type { Stop } from "../../api/types";
import { Copy, styles } from "../../components/ui";
import { useCopy } from "../../i18n";
import { normalizedName } from "../../lib/geo";
import type { Endpoint } from "../../store/ui";
import { colors, fonts, space } from "../../theme/tokens";

export function PlacePicker({
  label,
  endpoint,
  stops,
  onSelect,
}: {
  label: string;
  endpoint: Endpoint | null;
  stops: Stop[];
  onSelect: (stop: Stop) => void;
}) {
  const { t, rtl, language } = useCopy();
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const selected = endpoint?.stop
    ? language === "ar"
      ? endpoint.stop.name_ar
      : endpoint.stop.name_en
    : endpoint
      ? t("myLocation")
      : "";
  const needle = normalizedName(text);
  const suggestions = (
    needle
      ? stops.filter(
          (stop) =>
            normalizedName(stop.name_ar).includes(needle) ||
            normalizedName(stop.name_en).includes(needle),
        )
      : stops
  ).slice(0, 5);
  return (
    <View style={picker.field}>
      <Copy variant="caption">{label}</Copy>
      <TextInput
        value={editing ? text : selected}
        placeholder={t("findStop")}
        accessibilityLabel={label}
        onFocus={() => {
          setText("");
          setEditing(true);
        }}
        onBlur={() => setEditing(false)}
        onChangeText={(value) => {
          setText(value);
          setEditing(true);
        }}
        style={[
          styles.input,
          {
            fontFamily: rtl ? fonts.bodyAr : fonts.bodyLat,
            textAlign: rtl ? "right" : "left",
          },
        ]}
      />
      {editing ? (
        <View>
          {suggestions.map((stop) => {
            const name = language === "ar" ? stop.name_ar : stop.name_en;
            return (
              <Pressable
                key={stop.id}
                accessibilityRole="button"
                onPress={() => {
                  onSelect(stop);
                  setEditing(false);
                }}
                style={picker.suggestion}
              >
                <Copy>{name}</Copy>
              </Pressable>
            );
          })}
          {!suggestions.length ? (
            <Copy variant="bodySm">{t("stopEmpty")}</Copy>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const picker = StyleSheet.create({
  field: { gap: space.xs },
  suggestion: {
    minHeight: 48,
    justifyContent: "center",
    borderBottomWidth: 1,
    borderColor: colors.line200,
  },
});
