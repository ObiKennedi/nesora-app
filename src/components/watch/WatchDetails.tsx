// File: nesora-app/src/components/watch/WatchDetails.tsx
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { timeAgo } from "@/lib/format";
import type { WatchVideo } from "@/lib/types";
import { useTheme } from "@/theme/ThemeProvider";
import { radius } from "@/theme/colors";

/** Title, publish date, and expandable description — under the player. */
export default function WatchDetails({ video }: { video: WatchVideo }) {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: colors.text }]}>{video.title}</Text>
      <Text style={[styles.stats, { color: colors.muted }]}>{timeAgo(video.publishedAt)}</Text>

      {video.description ? (
        <Pressable onPress={() => setExpanded((e) => !e)} style={[styles.description, { backgroundColor: colors.raised }]}>
          <Text style={[styles.descriptionText, { color: colors.text }]} numberOfLines={expanded ? undefined : 3}>
            {video.description}
          </Text>
          {video.description.length > 140 || video.description.includes("\n") ? (
            <Text style={[styles.more, { color: colors.muted }]}>{expanded ? "Show less" : "…more"}</Text>
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 12, gap: 10 },
  title: { fontSize: 18, fontWeight: "700", lineHeight: 24 },
  stats: { fontSize: 12, marginTop: -4 },
  description: { borderRadius: radius.md, padding: 12, gap: 4 },
  descriptionText: { fontSize: 14, lineHeight: 20 },
  more: { fontSize: 13, fontWeight: "600" },
});
