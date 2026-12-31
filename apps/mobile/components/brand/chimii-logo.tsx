import { useTheme } from "@react-navigation/native";
import { Image } from "react-native";

interface ChimiiLogoProps {
  size?: number;
}

export function ChimiiLogo({ size = 48 }: ChimiiLogoProps) {
  const { colors } = useTheme();
  return (
    <Image
      source={require("../../assets/chimii-brand.png")}
      tintColor={colors.text}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessible={false}
      accessibilityIgnoresInvertColors
    />
  );
}
