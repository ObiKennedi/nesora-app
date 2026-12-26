// File: nesora-app/src/components/feed/StoryPreviews.tsx
import { useCallback, useEffect, useRef, useState } from "react";
import { Dimensions, FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useEvent } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { Pause, Play, Volume2, VolumeX, X } from "lucide-react-native";
import { formatDuration, formatPrice } from "@/lib/format";
import { publicStream, signedStream } from "@/lib/mux";
import type { StoryPreview } from "@/lib/types";
import { useTheme } from "@/theme/ThemeProvider";

const STORY_DURATION_MS = 10_000;

export default function StoryPreviews({ stories }: { stories: StoryPreview[] }) {
  const { colors } = useTheme();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [seenIds, setSeenIds] = useState<Set<string>>(() => new Set());

  const openStory = useCallback(
    (idx: number) => {
      const s = stories[idx];
      if (!s) return;
      setActiveIndex(idx);
      setSeenIds((prev) => {
        const next = new Set(prev);
        next.add(s.id);
        return next;
      });
    },
    [stories],
  );

  const markSeen = useCallback((id: string) => {
    setSeenIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  if (stories.length === 0) return null;

  return (
    <View style={[styles.strip, { borderBottomColor: colors.border, backgroundColor: colors.bg }]}>
      <FlatList
        horizontal
        data={stories}
        keyExtractor={(s) => s.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={({ item, index }) => {
          const seen = seenIds.has(item.id);
          const isPaid = Number(item.priceKobo ?? 0) > 0;
          const priceLabel = formatPrice(item.priceKobo);
          return (
            <Pressable
              onPress={() => openStory(index)}
              style={styles.item}
              accessibilityRole="button"
              accessibilityLabel={`Preview ${item.title}`}
            >
              <View style={[styles.ring, { borderColor: seen ? colors.border : "#00bf62" }]}>
                <View style={[styles.inner, { backgroundColor: colors.raised }]}>
                  {item.thumbnailUrl ? (
                    <Image source={{ uri: item.thumbnailUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
                  ) : null}
                </View>
                <View style={[styles.badge, { borderColor: colors.bg, backgroundColor: isPaid ? "#00bf62" : "rgba(15,15,15,0.9)" }]}>
                  <Text style={styles.badgeText}>{priceLabel}</Text>
                </View>
              </View>
              <Text style={[styles.itemTitle, { color: colors.text }]} numberOfLines={1}>
                {item.title}
              </Text>
            </Pressable>
          );
        }}
      />

      {activeIndex !== null ? (
        <StoryViewerModal
          stories={stories}
          activeIndex={activeIndex}
          onChangeIndex={(nextIdx) => {
            if (nextIdx === null || nextIdx < 0 || nextIdx >= stories.length) {
              setActiveIndex(null);
            } else {
              markSeen(stories[nextIdx].id);
              setActiveIndex(nextIdx);
            }
          }}
        />
      ) : null}
    </View>
  );
}

function StoryViewerModal({
  stories,
  activeIndex,
  onChangeIndex,
}: {
  stories: StoryPreview[];
  activeIndex: number;
  onChangeIndex: (index: number | null) => void;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const story = stories[activeIndex];
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const elapsedRef = useRef(0);

  const goNext = useCallback(() => {
    elapsedRef.current = 0;
    setProgress(0);
    setPaused(false);
    if (activeIndex + 1 >= stories.length) onChangeIndex(null);
    else onChangeIndex(activeIndex + 1);
  }, [activeIndex, stories.length, onChangeIndex]);

  const goPrev = useCallback(() => {
    elapsedRef.current = 0;
    setProgress(0);
    setPaused(false);
    onChangeIndex(Math.max(0, activeIndex - 1));
  }, [activeIndex, onChangeIndex]);

  useEffect(() => {
    elapsedRef.current = 0;
    setProgress(0);
    setPaused(false);
  }, [activeIndex]);

  useEffect(() => {
    if (paused) return;
    let last = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      elapsedRef.current += now - last;
      last = now;
      const pct = Math.min(100, (elapsedRef.current / STORY_DURATION_MS) * 100);
      setProgress(pct);
      if (elapsedRef.current >= STORY_DURATION_MS) {
        goNext();
      }
    }, 60);
    return () => clearInterval(timer);
  }, [paused, goNext]);

  if (!story) return null;

  const streamUrl = story.previewPlaybackId
    ? story.previewToken
      ? signedStream(story.previewPlaybackId, story.previewToken)
      : publicStream(story.previewPlaybackId)
    : null;

  const priceLabel = formatPrice(story.priceKobo);

  const handleTap = (pageX: number) => {
    const width = Dimensions.get("window").width || 380;
    if (pageX < width * 0.32) goPrev();
    else goNext();
  };

  const watchFullVideo = () => {
    const targetId = story.targetId ?? story.id;
    const isShortTarget = story.targetKind === "SHORT";
    onChangeIndex(null);
    if (isShortTarget) {
      router.push({ pathname: "/shorts/[id]" as never, params: { id: targetId } });
    } else {
      router.push({ pathname: "/watch/[id]", params: { id: targetId } });
    }
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => onChangeIndex(null)}>
      <View style={styles.modalRoot}>
        {/* Instant poster background */}
        {story.thumbnailUrl ? (
          <Image source={{ uri: story.thumbnailUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : null}

        {/* Live video preview player */}
        {streamUrl ? (
          <StoryVideoPlayer key={story.id} uri={streamUrl} muted={muted} paused={paused} onReachedEnd={goNext} />
        ) : null}

        {/* Tap overlay for prev/next */}
        <Pressable style={StyleSheet.absoluteFill} onPress={(e) => handleTap(e.nativeEvent.pageX)} />

        {/* Top segmented progress bars & header */}
        <View style={[styles.topBar, { paddingTop: insets.top + 10 }]} pointerEvents="box-none">
          <View style={styles.bars}>
            {stories.map((s, idx) => (
              <View key={s.id} style={styles.bar}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: idx < activeIndex ? "100%" : idx === activeIndex ? `${progress}%` : "0%",
                    },
                  ]}
                />
              </View>
            ))}
          </View>

          <View style={styles.header}>
            <View style={styles.meta}>
              {story.thumbnailUrl ? <Image source={{ uri: story.thumbnailUrl }} style={styles.miniThumb} contentFit="cover" /> : null}
              <Text style={styles.previewLabel}>Preview</Text>
              {story.durationSec ? <Text style={styles.durationText}>{formatDuration(story.durationSec)}</Text> : null}
            </View>

            <View style={styles.controls}>
              <Pressable onPress={() => setMuted((m) => !m)} style={styles.ctrlBtn} hitSlop={6} accessibilityLabel={muted ? "Unmute" : "Mute"}>
                {muted ? <VolumeX size={18} color="#fff" /> : <Volume2 size={18} color="#fff" />}
              </Pressable>
              <Pressable onPress={() => setPaused((p) => !p)} style={styles.ctrlBtn} hitSlop={6} accessibilityLabel={paused ? "Play" : "Pause"}>
                {paused ? <Play size={18} color="#fff" /> : <Pause size={18} color="#fff" />}
              </Pressable>
              <Pressable onPress={() => onChangeIndex(null)} style={styles.ctrlBtn} hitSlop={6} accessibilityLabel="Close preview">
                <X size={20} color="#fff" />
              </Pressable>
            </View>
          </View>
        </View>

        {/* Bottom title + Watch Full Video button */}
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 20 }]}>
          <Text style={styles.storyTitle} numberOfLines={2}>
            {story.title}
          </Text>
          <Pressable
            onPress={watchFullVideo}
            accessibilityRole="button"
            accessibilityLabel={`Watch full video ${story.title}`}
            style={({ pressed }) => [styles.cta, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Play size={16} color="#fff" fill="#fff" />
            <Text style={styles.ctaText}>
              {story.targetKind === "SHORT" ? `Watch Short · ${priceLabel}` : `Watch Full Video · ${priceLabel}`}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function StoryVideoPlayer({
  uri,
  muted,
  paused,
  onReachedEnd,
}: {
  uri: string;
  muted: boolean;
  paused: boolean;
  onReachedEnd: () => void;
}) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.muted = muted;
    p.staysActiveInBackground = false;
    p.bufferOptions = {
      preferredForwardBufferDuration: 10,
      minBufferForPlayback: 1.5,
      maxBufferBytes: 10 * 1024 * 1024,
    };
    p.play();
  });
  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });

  useEffect(() => {
    player.muted = muted;
  }, [player, muted]);

  useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [player, paused]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      if (player.currentTime >= STORY_DURATION_MS / 1000) {
        player.pause();
        onReachedEnd();
      }
    }, 250);
    return () => clearInterval(timer);
  }, [isPlaying, player, onReachedEnd]);

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
      surfaceType="textureView"
    />
  );
}

const styles = StyleSheet.create({
  strip: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
  },
  row: {
    gap: 14,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 14,
  },
  item: {
    width: 76,
    alignItems: "center",
    gap: 7,
  },
  ring: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 2.5,
    padding: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  inner: {
    width: "100%",
    height: "100%",
    borderRadius: 32,
    overflow: "hidden",
  },
  badge: {
    position: "absolute",
    bottom: -5,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  badgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "800",
  },
  itemTitle: {
    fontSize: 11.5,
    fontWeight: "500",
    textAlign: "center",
    width: "100%",
  },
  modalRoot: {
    flex: 1,
    backgroundColor: "#000",
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    paddingBottom: 16,
    backgroundColor: "rgba(0,0,0,0.42)",
  },
  bars: {
    flexDirection: "row",
    gap: 4,
    marginBottom: 10,
  },
  bar: {
    flex: 1,
    height: 2.5,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.32)",
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    backgroundColor: "#00bf62",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  miniThumb: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: "#00bf62",
  },
  previewLabel: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  durationText: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 12,
    fontWeight: "600",
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  ctrlBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 24,
    gap: 12,
    backgroundColor: "rgba(0,0,0,0.68)",
  },
  storyTitle: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 22,
  },
  cta: {
    height: 48,
    borderRadius: 999,
    backgroundColor: "#00bf62",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  ctaText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
  },
});
