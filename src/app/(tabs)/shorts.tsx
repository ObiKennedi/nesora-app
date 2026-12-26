// File: nesora-app/src/app/(tabs)/shorts.tsx
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import AppHeader from "@/components/AppHeader";
import CategoryChips from "@/components/feed/CategoryChips";
import EmptyState from "@/components/feedback/EmptyState";
import { useCategories } from "@/hooks/use-home-feed";
import { api, ApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import type { ShortCard, ShortsLibraryResponse } from "@/lib/types";
import { useTheme } from "@/theme/ThemeProvider";

/**
 * Netflix-style Shorts Library: categorized horizontal poster shelves when viewing All,
 * or a 3-column poster grid when filtered by category. Tapping any poster opens /shorts/[id].
 */
export default function ShortsLibraryScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [category, setCategory] = useState<string | null>(null);
  const categories = useCategories();

  const library = useQuery({
    queryKey: ["shorts-library", category],
    queryFn: () => api<ShortsLibraryResponse>("/feed/shorts-library", { query: { category } }),
  });

  const openShort = (id: string) => router.push({ pathname: "/shorts/[id]" as never, params: { id } });

  const renderPoster = (item: ShortCard, gridMode = false) => {
    const isPaid = Number(item.priceKobo ?? 0) > 0;
    const priceLabel = formatPrice(item.priceKobo);
    return (
      <Pressable
        key={item.id}
        onPress={() => openShort(item.id)}
        accessibilityRole="button"
        accessibilityLabel={item.title}
        style={({ pressed }) => [gridMode ? styles.gridCard : styles.rowCard, { opacity: pressed ? 0.85 : 1 }]}
      >
        <View style={[styles.poster, { backgroundColor: colors.raised }]}>
          {item.thumbnailUrl ? (
            <Image source={{ uri: item.thumbnailUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
          ) : null}
          <View style={styles.scrim} />
          <View style={styles.overlay}>
            <Text style={styles.posterTitle} numberOfLines={2}>
              {item.title}
            </Text>
            <View style={[styles.badge, isPaid && styles.badgePaid]}>
              <Text style={styles.badgeText}>{isPaid ? priceLabel : "FREE"}</Text>
            </View>
          </View>
        </View>
      </Pressable>
    );
  };

  const isEmpty = category
    ? (library.data?.gridItems.length ?? 0) === 0
    : (library.data?.rows.length ?? 0) === 0;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <AppHeader />
      {categories.data?.length ? (
        <View style={{ backgroundColor: colors.bg }}>
          <CategoryChips categories={categories.data} selected={category} onSelect={setCategory} />
        </View>
      ) : null}

      {library.isPending ? (
        <ActivityIndicator style={styles.loading} color={colors.muted} />
      ) : library.isError ? (
        <EmptyState
          title="Couldn't load Shorts"
          text={library.error instanceof ApiError ? library.error.message : "Check your connection and try again."}
          action={{ label: "Try again", onPress: () => library.refetch() }}
        />
      ) : isEmpty ? (
        <EmptyState
          title="No Shorts yet"
          text={category ? "No Shorts in this category yet." : "Short videos on BumCAST will appear here."}
          action={category ? { label: "All Shorts", onPress: () => setCategory(null) } : undefined}
        />
      ) : category ? (
        <FlatList
          data={library.data?.gridItems ?? []}
          keyExtractor={(s) => s.id}
          numColumns={3}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.gridWrap}
          renderItem={({ item }) => renderPoster(item, true)}
          refreshControl={
            <RefreshControl refreshing={library.isRefetching} onRefresh={() => { void library.refetch(); }} tintColor={colors.muted} />
          }
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={library.isRefetching} onRefresh={() => { void library.refetch(); }} tintColor={colors.muted} />
          }
        >
          {(library.data?.rows ?? []).map((row) => (
            <View key={row.id} style={styles.section}>
              <View style={styles.sectionHead}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>{row.title}</Text>
                {row.slug ? (
                  <Pressable onPress={() => setCategory(row.slug)} hitSlop={6}>
                    <Text style={[styles.moreLink, { color: colors.accent }]}>Explore all</Text>
                  </Pressable>
                ) : null}
              </View>
              <FlatList
                horizontal
                data={row.items}
                keyExtractor={(s) => `${row.id}-${s.id}`}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.track}
                renderItem={({ item }) => renderPoster(item, false)}
              />
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { marginTop: 64 },
  scrollContent: { paddingTop: 10, paddingBottom: 32, gap: 22 },
  section: { gap: 10 },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12 },
  sectionTitle: { fontSize: 17, fontWeight: "800", letterSpacing: -0.2 },
  moreLink: { fontSize: 12.5, fontWeight: "700" },
  track: { gap: 8, paddingHorizontal: 12 },
  rowCard: { width: 126 },
  gridWrap: { padding: 12, gap: 8, paddingBottom: 32 },
  gridRow: { gap: 8 },
  gridCard: { flex: 1, maxWidth: "32%" },
  poster: { width: "100%", aspectRatio: 2 / 3, borderRadius: 8, overflow: "hidden", justifyContent: "flex-end" },
  scrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.28)" },
  overlay: { padding: 7, gap: 5, alignItems: "center", backgroundColor: "rgba(0,0,0,0.58)" },
  posterTitle: { color: "#fff", fontSize: 11.5, fontWeight: "700", lineHeight: 15, textAlign: "center" },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: "rgba(20,20,20,0.9)" },
  badgePaid: { backgroundColor: "#00bf62" },
  badgeText: { color: "#fff", fontSize: 9.5, fontWeight: "800", letterSpacing: 0.4 },
});
