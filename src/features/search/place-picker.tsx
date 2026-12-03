import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { MapPin } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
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
  onFocus,
}: {
  label: string;
  endpoint: Endpoint | null;
  stops: Stop[];
  onSelect: (stop: Stop) => void;
  onFocus: () => void;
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
      <Copy variant="caption" strong tone={colors.ink500}>
        {label}
      </Copy>
      <BottomSheetTextInput
        value={editing ? text : selected}
        placeholder={t("findStop")}
        accessibilityLabel={label}
        placeholderTextColor={colors.ink500}
        onFocus={() => {
          setText("");
          setEditing(true);
          onFocus();
        }}
        onBlur={() => setEditing(false)}
        onChangeText={(value) => {
          setText(value);
          setEditing(true);
        }}
        style={[
          picker.input,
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
                <MapPin size={16} color={colors.teal700} />
                <Copy style={styles.grow}>{name}</Copy>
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
  field: { gap: 0 },
  input: {
    paddingHorizontal: 0,
    paddingVertical: space.xs,
    color: colors.ink800,
    fontSize: 16,
    minHeight: 48,
  },
  suggestion: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    borderBottomWidth: 1,
    borderColor: colors.line200,
  },
});
