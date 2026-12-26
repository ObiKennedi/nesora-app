// File: nesora-app/src/components/ui/Logo.tsx
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { useTheme } from "@/theme/ThemeProvider";

export type LogoProps = {
  size?: number;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  suffix?: string;
};

export default function Logo({ size = 22, style, suffix }: LogoProps) {
  const { colors } = useTheme();
  const imgHeight = Math.round(size * 1.45);
  const imgWidth = Math.round(imgHeight * (540 / 284));

  return (
    <View style={[styles.container, style]} accessibilityRole="header" accessibilityLabel="BumCAST">
      <Image
        source={require("../../../assets/images/logo.png")}
        style={{ width: imgWidth, height: imgHeight }}
        contentFit="contain"
      />
      {suffix ? (
        <View style={[styles.suffixBadge, { backgroundColor: colors.chip, borderColor: colors.border }]}>
          <Text style={[styles.suffixText, { color: colors.text, fontSize: Math.max(10, Math.round(size * 0.45)) }]}>
            {suffix}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 1.5,
  },
  text: {
    fontWeight: "800",
  },
  suffixBadge: {
    marginLeft: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  suffixText: {
    fontWeight: "700",
    textTransform: "uppercase",
  },
});