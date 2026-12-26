// File: nesora-app/src/app/(tabs)/index.tsx
import { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from "react-native";
import AppHeader from "@/components/AppHeader";
import CategoryChips from "@/components/feed/CategoryChips";
import InterestsModal from "@/components/feed/InterestsModal";
import ShortsShelf from "@/components/feed/ShortsShelf";
import StoryPreviews from "@/components/feed/StoryPreviews";
import VideoCard from "@/components/feed/VideoCard";
import EmptyState from "@/components/feedback/EmptyState";
import { useCategories, useHomeFeed } from "@/hooks/use-home-feed";
import { useMe } from "@/hooks/use-me";
import { ApiError } from "@/lib/api";
import type { FeedVideo, ShortCard } from "@/lib/types";
import { useTheme } from "@/theme/ThemeProvider";

type Row =
  | { type: "video"; key: string; video: FeedVideo }
  | { type: "shelf"; key: string; shorts: ShortCard[] };

const LAYER_EVERY = 2; // 2 long videos -> row of Shorts -> 2 long videos
const SHORTS_PER_ROW = 6;

export default function HomeScreen() {
  const { colors } = useTheme();
  const [category, setCategory] = useState<string | null>(null);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1_000_000_000));
  const [refreshing, setRefreshing] = useState(false);
  const { data: me } = useMe();
  const categories = useCategories();
  const feed = useHomeFeed(category, seed);

  const rows = useMemo<Row[]>(() => {
    const raw = feed.data?.pages.flatMap((p) => p.videos.items) ?? [];
    const seen = new Set<string>();
    const videos = raw.filter((v) => {
      if (seen.has(v.id)) return false;
      seen.add(v.id);
      return true;
    });

    const shorts = feed.data?.pages[0]?.shorts ?? [];
    const shortChunks: ShortCard[][] = [];
    for (let i = 0; i < shorts.length; i += SHORTS_PER_ROW) {
      shortChunks.push(shorts.slice(i, i + SHORTS_PER_ROW));
    }

    const out: Row[] = [];
    let chunkCursor = 0;
    videos.forEach((video, idx) => {
      out.push({ type: "video", key: video.id, video });
      if ((idx + 1) % LAYER_EVERY === 0 && chunkCursor < shortChunks.length) {
        out.push({ type: "shelf", key: `shelf-${chunkCursor}`, shorts: shortChunks[chunkCursor] });
        chunkCursor += 1;
      }
    });

    if (videos.length < LAYER_EVERY && shortChunks.length > 0) {
      out.push({ type: "shelf", key: "shelf-0", shorts: shortChunks[0] });
    }

    return out;
  }, [feed.data]);

  const stories = feed.data?.pages[0]?.stories ?? [];

  const handleRefresh = () => {
    setRefreshing(true);
    setSeed(Math.floor(Math.random() * 1_000_000_000));
    setTimeout(() => setRefreshing(false), 600);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <AppHeader />
      {categories.data?.length ? (
        <View style={{ backgroundColor: colors.bg }}>
          <CategoryChips categories={categories.data} selected={category} onSelect={setCategory} />
        </View>
      ) : null}
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        renderItem={({ item }) => (item.type === "video" ? <VideoCard video={item.video} /> : <ShortsShelf shorts={item.shorts} />)}
        ListHeaderComponent={stories.length ? <StoryPreviews stories={stories} /> : undefined}
        onEndReached={() => feed.hasNextPage && !feed.isFetchingNextPage && feed.fetchNextPage()}
        onEndReachedThreshold={0.6}
        refreshControl={
          <RefreshControl refreshing={refreshing || (feed.isRefetching && !feed.isFetchingNextPage)} onRefresh={handleRefresh} tintColor={colors.muted} />
        }
        ListEmptyComponent={
          feed.isPending ? (
            <ActivityIndicator style={styles.loading} color={colors.muted} />
          ) : feed.isError ? (
            <EmptyState title="Couldn't load videos" text={feed.error instanceof ApiError ? feed.error.message : "Check your connection and try again."} action={{ label: "Try again", onPress: () => feed.refetch() }} />
          ) : (
            <EmptyState
              title={category ? "Nothing here yet" : "No videos yet"}
              text={category ? "No videos in this category yet. Try another one." : "New videos on BumCAST will show up here."}
            />
          )
        }
        ListFooterComponent={feed.isFetchingNextPage ? <ActivityIndicator style={styles.more} color={colors.muted} /> : undefined}
        removeClippedSubviews={false}
        initialNumToRender={4}
        windowSize={7}
      />
      <InterestsModal visible={Boolean(me?.showInterestsPicker && categories.data?.length)} categories={categories.data ?? []} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { marginTop: 64 },
  more: { marginVertical: 24 },
});
