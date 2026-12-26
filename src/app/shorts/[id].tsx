// File: nesora-app/src/app/shorts/[id].tsx
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Dimensions, FlatList, Pressable, StyleSheet, Text, View, type ListViewToken } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ChevronLeft } from "lucide-react-native";
import ShortSlide from "@/components/shorts/ShortSlide";
import { useShortsFeed } from "@/hooks/use-shorts-feed";
import type { ShortItem } from "@/lib/types";

/** Full-screen vertical swipeable Shorts player pinned to the selected Short ID. */
export default function ShortPlayerScreen() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const feed = useShortsFeed(id ?? null, null);
  const [height, setHeight] = useState(() => Math.round(Dimensions.get("window").height));
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(false);
  const listRef = useRef<FlatList<ShortItem>>(null);

  const shorts = useMemo(() => {
    const seen = new Set<string>();
    return (feed.data?.pages.flatMap((p) => p.items) ?? []).filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true)));
  }, [feed.data]);

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.index != null) setActiveIndex(first.index);
  }).current;

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 50,
    minimumViewTime: 0,
  }).current;

  const toggleMute = useCallback(() => setMuted((m) => !m), []);

  const renderItem = useCallback(
    ({ item, index }: { item: ShortItem; index: number }) => (
      <ShortSlide
        short={item}
        height={height}
        active={focused && index === activeIndex}
        mounted={Math.abs(index - activeIndex) <= 1}
        muted={muted}
        onToggleMute={toggleMute}
      />
    ),
    [focused, activeIndex, height, muted, toggleMute],
  );

  return (
    <View
      style={styles.root}
      onLayout={(e) => {
        const next = Math.round(e.nativeEvent.layout.height);
        if (next > 0) setHeight((prev) => (prev === next ? prev : next));
      }}
    >
      <StatusBar style="light" />
      {height > 0 && (
        <FlatList
          ref={listRef}
          data={shorts}
          keyExtractor={(s) => s.id}
          renderItem={renderItem}
          pagingEnabled
          snapToInterval={height}
          snapToAlignment="start"
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          onEndReached={() => feed.hasNextPage && !feed.isFetchingNextPage && feed.fetchNextPage()}
          onEndReachedThreshold={2}
          windowSize={5}
          initialNumToRender={2}
          maxToRenderPerBatch={3}
          removeClippedSubviews={false}
          ListEmptyComponent={
            <View style={[styles.center, { height, paddingTop: insets.top }]}>
              {feed.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : feed.isError ? (
                <Text style={styles.emptyText} onPress={() => feed.refetch()}>
                  Couldn&apos;t load Shorts. Tap to try again.
                </Text>
              ) : (
                <Text style={styles.emptyText}>Short not available.</Text>
              )}
            </View>
          }
        />
      )}

      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/shorts"))}
        style={[styles.backBtn, { top: insets.top + 10 }]}
        accessibilityRole="button"
        accessibilityLabel="Back to Shorts library"
        hitSlop={8}
      >
        <ChevronLeft size={26} color="#fff" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000" },
  center: { alignItems: "center", justifyContent: "center" },
  emptyText: { color: "#fff", fontSize: 16 },
  backBtn: {
    position: "absolute",
    left: 10,
    zIndex: 40,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.48)",
    alignItems: "center",
    justifyContent: "center",
  },
});
