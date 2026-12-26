// File: nesora-app/src/components/AppHeader.tsx
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Plus, Search, Wallet } from "lucide-react-native";
import Logo from "@/components/ui/Logo";
import { useMe } from "@/hooks/use-me";
import { formatNaira } from "@/lib/format";
import { openOnWeb } from "@/lib/handoff";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/colors";

/**
 * Top bar: logo · wallet balance · + (fund wallet) · search.
 */
export default function AppHeader() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { data: me } = useMe();
  const walletText =
    me?.storage.label && me.storage.label.startsWith("₦")
      ? me.storage.label
      : me?.storage.balanceMicroMb !== undefined
        ? formatNaira(me.storage.balanceMicroMb)
        : "—";

  return (
    <View style={[styles.bar, { paddingTop: insets.top + 6, backgroundColor: colors.bg }]}>
      <View style={styles.logoWrap}>
        <Logo />
      </View>
      <View style={styles.end}>
        <Pressable
          onPress={() => router.push("/storage")}
          accessibilityRole="button"
          accessibilityLabel={`Wallet balance ${walletText}`}
          style={({ pressed }) => [styles.pill, styles.storagePill, { backgroundColor: colors.chip, opacity: pressed ? 0.7 : 1 }]}
        >
          <Wallet size={14} color={colors.accent} />
          <Text style={[styles.pillText, styles.storageText, { color: colors.text }]} numberOfLines={1} ellipsizeMode="tail">
            {walletText}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => openOnWeb("/storage")}
          accessibilityRole="button"
          accessibilityLabel="Fund wallet"
          hitSlop={4}
          style={({ pressed }) => [styles.plusBtn, { backgroundColor: colors.chip, opacity: pressed ? 0.7 : 1 }]}
        >
          <Plus size={19} color={colors.text} strokeWidth={2.4} />
        </Pressable>
        <Pressable onPress={() => router.push("/search")} style={styles.icon} accessibilityRole="button" accessibilityLabel="Search" hitSlop={4}>
          <Search size={21} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, paddingLeft: 12, paddingRight: 8, paddingBottom: 8 },
  logoWrap: { flexShrink: 0 },
  end: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6 },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, height: 32, paddingHorizontal: 10, borderRadius: radius.pill },
  storagePill: { flexShrink: 1, minWidth: 0, maxWidth: 132 },
  pillText: { fontSize: 13, fontWeight: "600" },
  storageText: { flexShrink: 1 },
  plusBtn: { width: 32, height: 32, borderRadius: 16, flexShrink: 0, alignItems: "center", justifyContent: "center" },
  icon: { width: 36, height: 36, flexShrink: 0, alignItems: "center", justifyContent: "center" },
});
