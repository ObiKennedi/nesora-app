// File: nesora-app/src/components/feed/VideoCard.tsx
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { formatDuration, formatPrice, timeAgo } from "@/lib/format";
import type { FeedVideo } from "@/lib/types";
import { useTheme } from "@/theme/ThemeProvider";

/** Full-width video card: thumbnail + price + duration, then title + relative time. */
function VideoCard({ video, replace }: { video: FeedVideo; replace?: boolean }) {
  const { colors } = useTheme();
  const router = useRouter();
  const open = () => {
    const href = { pathname: "/watch/[id]" as const, params: { id: video.id } };
    if (replace) router.replace(href);
    else router.push(href);
  };

  const isPaid = Number(video.priceKobo ?? 0) > 0;
  const priceLabel = formatPrice(video.priceKobo);

  return (
    <View style={styles.card}>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={video.title}>
        <View style={[styles.thumb, { backgroundColor: colors.raised }]}>
          {video.thumbnailUrl ? <Image source={{ uri: video.thumbnailUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
          <View style={[styles.priceTag, isPaid && styles.priceTagPaid]}>
            <Text style={styles.priceTagText}>{priceLabel}</Text>
          </View>
          {video.durationSec ? (
            <View style={styles.duration}>
              <Text style={styles.durationText}>{formatDuration(video.durationSec)}</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
      <Pressable onPress={open} style={styles.body}>
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            {video.title}
          </Text>
          <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={1}>
            {timeAgo(video.publishedAt)}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

export default memo(VideoCard);

const styles = StyleSheet.create({
  card: { marginBottom: 20 },
  thumb: { width: "100%", aspectRatio: 16 / 9, justifyContent: "flex-end", alignItems: "flex-end" },
  priceTag: { position: "absolute", left: 8, bottom: 8, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: "rgba(0,0,0,0.8)" },
  priceTagPaid: { backgroundColor: "#00bf62" },
  priceTagText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  duration: { margin: 8, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, backgroundColor: "rgba(0,0,0,0.8)" },
  durationText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  body: { paddingHorizontal: 12, paddingTop: 10 },
  text: { flex: 1, gap: 3 },
  title: { fontSize: 15, fontWeight: "600", lineHeight: 20 },
  meta: { fontSize: 12 },
});
