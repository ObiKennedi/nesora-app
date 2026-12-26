// File: nesora-app/src/components/feed/ShortsShelf.tsx
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { ChevronRight, Zap } from "lucide-react-native";
import { formatPrice } from "@/lib/format";
import type { ShortCard } from "@/lib/types";
import { useTheme } from "@/theme/ThemeProvider";

export default function ShortsShelf({ shorts, title = "Shorts" }: { shorts: ShortCard[]; title?: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  if (shorts.length === 0) return null;

  return (
    <View style={styles.shelf}>
      <View style={styles.head}>
        <View style={styles.headLeft}>
          <Zap size={20} color={colors.accent} fill={colors.accent} />
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        </View>
        <Pressable
          onPress={() => router.navigate("/(tabs)/shorts")}
          accessibilityRole="button"
          accessibilityLabel="Open full Shorts library"
          style={({ pressed }) => [styles.allBtn, { backgroundColor: colors.chip, opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={[styles.allBtnText, { color: colors.accent }]}>All Shorts</Text>
          <ChevronRight size={14} color={colors.accent} />
        </Pressable>
      </View>
      <FlatList
        horizontal
        data={shorts}
        keyExtractor={(s) => s.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={({ item }) => {
          const isPaid = Number(item.priceKobo ?? 0) > 0;
          return (
            <Pressable
              style={styles.card}
              onPress={() => router.push({ pathname: "/shorts/[id]" as never, params: { id: item.id } })}
              accessibilityRole="button"
              accessibilityLabel={item.title}
            >
              <View style={[styles.thumb, { backgroundColor: colors.raised }]}>
                {item.thumbnailUrl ? <Image source={{ uri: item.thumbnailUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
                <View style={[styles.priceTag, isPaid && styles.priceTagPaid]}>
                  <Text style={styles.priceTagText}>{formatPrice(item.priceKobo)}</Text>
                </View>
              </View>
              <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={2}>
                {item.title}
              </Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  shelf: { marginBottom: 24 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, marginBottom: 10 },
  headLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 18, fontWeight: "700" },
  allBtn: { flexDirection: "row", alignItems: "center", gap: 2, height: 30, paddingLeft: 12, paddingRight: 8, borderRadius: 999 },
  allBtnText: { fontSize: 12.5, fontWeight: "700" },
  row: { gap: 10, paddingHorizontal: 12 },
  card: { width: 142, gap: 4 },
  thumb: { width: 142, aspectRatio: 2 / 3, borderRadius: 10, overflow: "hidden" },
  priceTag: { position: "absolute", left: 8, bottom: 8, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: "rgba(0,0,0,0.8)" },
  priceTagPaid: { backgroundColor: "#00bf62" },
  priceTagText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  cardTitle: { fontSize: 13.5, fontWeight: "600", marginTop: 4 },
});
