import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { Transport } from "../api/types";
import { colors } from "../theme/tokens";

export function TransitIcon({
  type,
  size = 22,
}: {
  type: Transport;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      {type === "metro" ? (
        <>
          <Rect
            x="5"
            y="2"
            width="14"
            height="17"
            rx="4"
            fill={colors.navy900}
          />
          <Rect x="7.5" y="5" width="9" height="6" rx="1" fill={colors.white} />
          <Circle cx="9" cy="15" r="1.25" fill={colors.white} />
          <Circle cx="15" cy="15" r="1.25" fill={colors.white} />
          <Path
            d="M8 19 6 22M16 19l2 3"
            stroke={colors.navy900}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      ) : type === "bus" ? (
        <>
          <Rect
            x="1"
            y="5"
            width="22"
            height="13"
            rx="3"
            fill={colors.navy900}
          />
          <Path d="M4 8h4v4H4zM10 8h4v4h-4zM16 8h4v7h-4z" fill={colors.white} />
          <Circle cx="6" cy="18" r="2.4" fill={colors.navy900} />
          <Circle cx="18" cy="18" r="2.4" fill={colors.navy900} />
        </>
      ) : (
        <>
          <Path
            d="M2 11c0-3 2-5 5-5h7c2 0 4 1 5 3l3 4v4H2z"
            fill={colors.navy900}
          />
          <Path d="M5 9h6v4H5zM13 9h3l3 4h-6z" fill={colors.white} />
          <Circle cx="7" cy="17" r="2.4" fill={colors.navy900} />
          <Circle cx="17" cy="17" r="2.4" fill={colors.navy900} />
        </>
      )}
    </Svg>
  );
}
