// File: nesora-app/src/components/watch/WatchPlayer.tsx
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useEventListener } from "expo";
import { isPictureInPictureSupported, useVideoPlayer, VideoView } from "expo-video";
import { AlertCircle, Check, HardDrive, PictureInPicture2, Play, RotateCcw, RotateCw, Settings } from "lucide-react-native";
import { useQueryClient } from "@tanstack/react-query";
import Button from "@/components/ui/Button";
import { api } from "@/lib/api";
import { formatDuration, formatStorage, formatStorageDetailed } from "@/lib/format";
import { openOnWeb } from "@/lib/handoff";
import { publicStream, signedStream } from "@/lib/mux";
import type { AdvanceResult, ConsentResult, HeartbeatResult, Me, PlaybackQuality, PlaybackSource, QualityResult, StartResult } from "@/lib/types";

export type QualityOption = PlaybackQuality;

type ConcreteQuality = Exclude<QualityOption, "auto">;

const ALL_QUALITY_TIERS: ConcreteQuality[] = ["2160p", "1440p", "1080p", "720p", "480p", "360p"];

// Square max bounding boxes so both landscape (1920x1080) and portrait (1080x1920) tracks pass maxResolution.
const QUALITY_DIMENSIONS: Record<ConcreteQuality, { width: number; height: number }> = {
  "2160p": { width: 3840, height: 3840 },
  "1440p": { width: 2560, height: 2560 },
  "1080p": { width: 1920, height: 1920 },
  "720p": { width: 1280, height: 1280 },
  "480p": { width: 854, height: 854 },
  "360p": { width: 640, height: 640 },
};

const QUALITY_LABELS: Record<QualityOption, string> = {
  auto: "Auto (Recommended)",
  "2160p": "2160p (4K UHD)",
  "1440p": "1440p (2K QHD)",
  "1080p": "1080p (Full HD)",
  "720p": "720p (HD)",
  "480p": "480p (SD)",
  "360p": "360p (Data Saver)",
};

const SHORT_QUALITY_LABEL: Record<QualityOption, string> = {
  auto: "Auto",
  "2160p": "4K",
  "1440p": "2K",
  "1080p": "1080p",
  "720p": "720p",
  "480p": "480p",
  "360p": "360p",
};

const QUALITY_SUBTITLES: Record<QualityOption, string> = {
  auto: "Automatically adapts to your network",
  "2160p": "Ultra HD 4K clarity, highest data usage",
  "1440p": "Quad HD 2K clarity, high data usage",
  "1080p": "Crisp Full HD picture",
  "720p": "High definition, balanced data",
  "480p": "Standard definition, lighter data",
  "360p": "Saves mobile data and storage",
};

function tierForSize(size?: { width?: number; height?: number } | null): ConcreteQuality | null {
  if (!size) return null;
  const w = size.width ?? 0;
  const h = size.height ?? 0;
  const res = w && h ? Math.min(w, h) : h || w;
  if (!res) return null;
  if (res >= 1800) return "2160p";
  if (res >= 1200) return "1440p";
  if (res >= 900) return "1080p";
  if (res >= 600) return "720p";
  if (res >= 420) return "480p";
  return "360p";
}

// The same flow as the website player (component/watch/WatchPlayer.tsx):
//   tap Play → free minute (or the trailer) → "Continue watching?" → Yes →
//   the full video plays and storage is charged every 15 s of real playback.
// Out of storage → "Top up on nesora.org" → back in the app it resumes where it stopped.

type Props = {
  videoId: string;
  title?: string;
  channelName?: string;
  posterUrl: string | null;
  durationSec: number | null;
  hasTrailer: boolean;
  isFree: boolean;
  isPaidWatch?: boolean;
  freeSec: number;
  ratePerMinLabel: string;
  pricePerHourLabel: string;
  fullCostLabel?: string;
  initialBalanceMicroMb: string;
};

type Stage = "idle" | "loading" | "preview" | "prompt" | "paid" | "free" | "insufficient" | "finished" | "error";

const TOKEN_REFRESH_MS = 90_000;

// Where each video was left off (this app session), so "Resume" works after a top-up.
const resumePositions = new Map<string, number>();

function sourceUrl(source: PlaybackSource, quality?: QualityOption) {
  return source.kind === "video" ? signedStream(source.playbackId, source.token) : publicStream(source.playbackId, quality);
}

export default function WatchPlayer(props: Props) {
  const { videoId, posterUrl, durationSec, hasTrailer, isFree, isPaidWatch, freeSec } = props;
  const queryClient = useQueryClient();

  const [stage, setStage] = useState<Stage>("idle");
  const [balance, setBalance] = useState(props.initialBalanceMicroMb);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resumeAt, setResumeAt] = useState<number | null>(resumePositions.get(videoId) ?? null);
  const [quality, setQuality] = useState<QualityOption>("auto");
  const [availableQualities, setAvailableQualities] = useState<QualityOption[]>(["auto", "2160p", "1440p", "1080p", "720p", "480p", "360p"]);
  const [activeTier, setActiveTier] = useState<ConcreteQuality | null>(null);
  const [qualitySheetOpen, setQualitySheetOpen] = useState(false);
  const [switchingQuality, setSwitchingQuality] = useState(false);

  const [seekBadge, setSeekBadge] = useState<null | { dir: "rewind" | "forward"; seconds: number }>(null);
  const seekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxPaidSec = useRef(freeSec);
  const stageRef = useRef<Stage>("idle");
  const qualityRef = useRef<QualityOption>("auto");
  const currentSourceRef = useRef<PlaybackSource | null>(null);
  const videoViewRef = useRef<VideoView>(null);
  const isFullscreen = useRef(false);
  const isPip = useRef(false);
  const pipSupported = isPictureInPictureSupported();
  const balanceRef = useRef(props.initialBalanceMicroMb);
  const sessionId = useRef<string | null>(null);
  const mode = useRef<"FIRST_MINUTE" | "TRAILER" | null>(null);
  const seq = useRef(0);
  const played = useRef(0);
  const heartbeatSec = useRef(15);
  const tokenExpiresAt = useRef(0);
  const pendingSeekRef = useRef<number | null>(null);
  const pendingAutoPlayRef = useRef(false);
  const awaitingNewSourceRef = useRef(false);
  const justSeekedToRef = useRef<{ target: number; until: number } | null>(null);
  const seekFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPositionRef = useRef(0);
  const advancingRef = useRef(false);

  // Keep idle balance synced with fresh watch screen data.
  useEffect(() => {
    if (stageRef.current === "idle") {
      balanceRef.current = props.initialBalanceMicroMb;
      setBalance(props.initialBalanceMicroMb);
    }
  }, [props.initialBalanceMicroMb]);

  const go = useCallback((next: Stage) => {
    stageRef.current = next;
    setStage(next);
  }, []);

  const exitFullscreen = useCallback(() => {
    try {
      videoViewRef.current?.exitFullscreen();
    } catch {
      // ignore
    }
    try {
      if (isPip.current) {
        videoViewRef.current?.stopPictureInPicture();
      }
    } catch {
      // ignore
    }
  }, []);

  const updateBalance = useCallback(
    (newBalance: string) => {
      balanceRef.current = newBalance;
      setBalance(newBalance);
      queryClient.setQueryData<Me>(["me"], (old) => {
        if (!old) return old;
        return {
          ...old,
          storage: {
            balanceMicroMb: newBalance,
            label: formatStorage(newBalance),
          },
        };
      });
      queryClient.invalidateQueries({ queryKey: ["storage"] });
    },
    [queryClient]
  );

  const player = useVideoPlayer(null, (p) => {
    p.timeUpdateEventInterval = 0.5;
    p.staysActiveInBackground = true;
    p.showNowPlayingNotification = true;
    p.bufferOptions = {
      preferredForwardBufferDuration: 15,
      minBufferForPlayback: 2,
      maxBufferBytes: 15 * 1024 * 1024,
    };
  });

  const seekBy = useCallback(async (seconds: number) => {
    const dur = player.duration || durationSec || 1000;
    const target = Math.max(0, Math.min(dur, player.currentTime + seconds));

    if (stageRef.current === "free") {
      player.currentTime = target;
      lastPositionRef.current = target;
      setSeekBadge({ dir: seconds > 0 ? "forward" : "rewind", seconds: Math.abs(seconds) });
      if (seekTimer.current) clearTimeout(seekTimer.current);
      seekTimer.current = setTimeout(() => setSeekBadge(null), 700);
      return;
    }

    if (stageRef.current === "preview") {
      if (mode.current === "FIRST_MINUTE" && target >= freeSec - 0.25) {
        player.pause();
        player.currentTime = freeSec;
        lastPositionRef.current = freeSec;
        exitFullscreen();
        go("prompt");
        return;
      }
      player.currentTime = target;
      lastPositionRef.current = target;
      setSeekBadge({ dir: seconds > 0 ? "forward" : "rewind", seconds: Math.abs(seconds) });
      if (seekTimer.current) clearTimeout(seekTimer.current);
      seekTimer.current = setTimeout(() => setSeekBadge(null), 700);
      return;
    }

    if (stageRef.current === "paid") {
      if (target <= maxPaidSec.current) {
        player.currentTime = target;
        lastPositionRef.current = target;
        setSeekBadge({ dir: seconds > 0 ? "forward" : "rewind", seconds: Math.abs(seconds) });
        if (seekTimer.current) clearTimeout(seekTimer.current);
        seekTimer.current = setTimeout(() => setSeekBadge(null), 700);
        return;
      }

      const id = sessionId.current;
      if (!id || advancingRef.current) return;

      setSeekBadge({ dir: seconds > 0 ? "forward" : "rewind", seconds: Math.abs(seconds) });
      if (seekTimer.current) clearTimeout(seekTimer.current);
      seekTimer.current = setTimeout(() => setSeekBadge(null), 700);

      advancingRef.current = true;
      try {
        const res = await api<AdvanceResult>("/playback/advance", {
          method: "POST",
          body: { sessionId: id, targetSec: target },
        });
        if (res.state === "ok") {
          maxPaidSec.current = Math.max(maxPaidSec.current, res.maxPaidSec);
          updateBalance(res.balanceMicroMb);
          player.currentTime = target;
          lastPositionRef.current = target;
        } else if (res.state === "insufficient") {
          player.currentTime = res.maxPaidSec;
          lastPositionRef.current = res.maxPaidSec;
          player.pause();
          exitFullscreen();
          updateBalance(res.balanceMicroMb);
          remember(res.maxPaidSec);
          go("insufficient");
        }
      } catch {
        player.currentTime = Math.min(player.currentTime, maxPaidSec.current);
      } finally {
        advancingRef.current = false;
      }
    }
  }, [player, durationSec, freeSec, exitFullscreen, updateBalance, go]);

  // ---- session lifecycle -----------------------------------------------------

  const endSession = useCallback(() => {
    const id = sessionId.current;
    if (!id) return;
    sessionId.current = null;
    const rawPos = player.currentTime;
    const positionSec =
      typeof rawPos === "number" && Number.isFinite(rawPos) && rawPos > 0
        ? rawPos
        : lastPositionRef.current;
    api("/playback/end", {
      method: "POST",
      body: {
        sessionId: id,
        ...(typeof positionSec === "number" && Number.isFinite(positionSec) && positionSec > 0 ? { positionSec } : {}),
      },
    })
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ["me"] });
        queryClient.invalidateQueries({ queryKey: ["storage"] });
        queryClient.invalidateQueries({ queryKey: ["watch", videoId] });
      })
      .catch(() => {});
  }, [player, queryClient, videoId]);

  const endSessionRef = useRef(endSession);
  endSessionRef.current = endSession;

  // Leaving the screen ends the session (exact watched seconds are settled).
  useEffect(() => () => endSessionRef.current(), []);

  const applyQualityConstraint = useCallback(
    (targetQuality: QualityOption) => {
      try {
        player.maxResolution = targetQuality === "auto" ? null : QUALITY_DIMENSIONS[targetQuality];
      } catch {
        // ignore
      }
    },
    [player]
  );

  const flushPendingSeekAndPlay = useCallback(() => {
    if (seekFallbackTimerRef.current) {
      clearTimeout(seekFallbackTimerRef.current);
      seekFallbackTimerRef.current = null;
    }
    if (pendingSeekRef.current !== null) {
      const target = pendingSeekRef.current;
      pendingSeekRef.current = null;
      justSeekedToRef.current = { target, until: Date.now() + 2500 };
      try {
        player.currentTime = target;
        lastPositionRef.current = target;
      } catch {
        // ignore
      }
    }
    if (pendingAutoPlayRef.current) {
      pendingAutoPlayRef.current = false;
      try {
        player.play();
      } catch {
        // ignore
      }
    }
  }, [player]);

  useEffect(() => {
    return () => {
      if (seekFallbackTimerRef.current) clearTimeout(seekFallbackTimerRef.current);
    };
  }, []);

  async function playSource(next: PlaybackSource, at: number, targetQuality: QualityOption = qualityRef.current, autoPlay = true) {
    currentSourceRef.current = next;
    if (next.kind === "video") tokenExpiresAt.current = next.tokenExpiresAt;
    player.staysActiveInBackground = true;
    player.showNowPlayingNotification = true;

    if (seekFallbackTimerRef.current) {
      clearTimeout(seekFallbackTimerRef.current);
      seekFallbackTimerRef.current = null;
    }

    const seekTarget = Number.isFinite(at) && at > 0 ? at : 0;
    // Pause before replacing when seeking into a non-zero offset so ExoPlayer/AVPlayer
    // never briefly plays from 0:00 or discards currentTime before the new HLS manifest is ready.
    if (seekTarget > 0) {
      try {
        player.pause();
      } catch {
        // ignore
      }
      awaitingNewSourceRef.current = true;
      pendingSeekRef.current = seekTarget;
      pendingAutoPlayRef.current = autoPlay;
      justSeekedToRef.current = null;
      lastPositionRef.current = seekTarget;
    } else {
      awaitingNewSourceRef.current = false;
      pendingSeekRef.current = null;
      pendingAutoPlayRef.current = autoPlay;
      justSeekedToRef.current = null;
      lastPositionRef.current = 0;
    }

    await player.replaceAsync({
      uri: sourceUrl(next, targetQuality),
      contentType: "hls",
      metadata: {
        title: props.title || "Nesora Video",
        artist: props.channelName || "Nesora",
        artwork: posterUrl ?? undefined,
      },
    });
    applyQualityConstraint(targetQuality);

    if (seekTarget === 0) {
      if (autoPlay) {
        pendingAutoPlayRef.current = false;
        player.play();
      }
    } else {
      // Safety net in case the native player was already ready without emitting a new loading/sourceLoad event.
      seekFallbackTimerRef.current = setTimeout(() => {
        if (pendingSeekRef.current !== null && player.status === "readyToPlay") {
          awaitingNewSourceRef.current = false;
          flushPendingSeekAndPlay();
        }
      }, 1500);
    }
  }

  async function handleSelectQuality(q: QualityOption) {
    setQuality(q);
    qualityRef.current = q;
    setQualitySheetOpen(false);
    if (q !== "auto") setActiveTier(q);
    applyQualityConstraint(q);

    const activeStage = stageRef.current;
    const isPlayingStage = activeStage === "paid" || activeStage === "free" || activeStage === "preview";
    if (!isPlayingStage || !currentSourceRef.current) {
      return;
    }

    const pos = player.currentTime > 0 ? player.currentTime : lastPositionRef.current;
    const wasPlaying = player.playing;
    setSwitchingQuality(true);
    try {
      if (currentSourceRef.current.kind === "trailer") {
        await playSource(currentSourceRef.current, pos, q, wasPlaying);
      } else {
        const res = await api<QualityResult>("/playback/quality", {
          method: "POST",
          body: { videoId, sessionId: sessionId.current, quality: q },
        });
        if (res.ok) {
          await playSource(res.source, pos, q, wasPlaying);
        }
      }
    } catch {
      // keep playing current source if request fails
    } finally {
      setSwitchingQuality(false);
    }
  }

  async function handleMinimizePip() {
    try {
      isPip.current = true;
      player.staysActiveInBackground = true;
      player.showNowPlayingNotification = true;
      await videoViewRef.current?.startPictureInPicture();
    } catch {
      isPip.current = false;
      Alert.alert(
        "Picture-in-Picture",
        "Picture-in-Picture requires PiP permission enabled for Nesora in your device settings.",
      );
    }
  }

  async function consent(at: number | null) {
    const id = sessionId.current;
    if (!id) return;
    setBusy(true);
    try {
      const result = await api<ConsentResult>("/playback/consent", { method: "POST", body: { sessionId: id } });
      if (result.state === "insufficient") {
        updateBalance(result.balanceMicroMb);
        exitFullscreen();
        go("insufficient");
        return;
      }
      if (result.state === "ended") {
        setError("This session timed out. Tap play to start again.");
        go("error");
        return;
      }
      const startPos = at ?? result.startAt;
      heartbeatSec.current = result.heartbeatSec;
      maxPaidSec.current = result.maxPaidSec ?? startPos;
      updateBalance(result.balanceMicroMb);
      seq.current = 0;
      played.current = 0;
      go("paid");
      await playSource(result.source, startPos);
    } catch {
      setError("Couldn't continue. Check your connection and try again.");
      go("error");
    } finally {
      setBusy(false);
    }
  }

  async function start(options: { resumeFrom?: number } = {}) {
    go("loading");
    setError(null);
    try {
      const result = await api<StartResult>("/playback/start", { method: "POST", body: { videoId } });
      if (result.stage === "unavailable") {
        setError("This video isn't available right now.");
        go("error");
        return;
      }
      if (result.stage === "free") {
        go("free");
        await playSource(result.source, options.resumeFrom ?? 0);
        return;
      }
      sessionId.current = result.sessionId;
      mode.current = result.mode;
      maxPaidSec.current = result.mode === "TRAILER" ? 0 : freeSec;

      // Back after topping up: skip the free part and continue where they were.
      if (options.resumeFrom) {
        await consent(options.resumeFrom);
        return;
      }
      go("preview");
      await playSource(result.source, 0);
    } catch {
      setError("Couldn't start the video. Check your connection and try again.");
      go("error");
    }
  }

  function declineContinue() {
    endSession();
    player.pause();
    go("finished");
  }

  async function resumeAfterTopUp() {
    const at = (player.currentTime > 0 ? player.currentTime : lastPositionRef.current) || resumeAt || null;
    if (sessionId.current) await consent(at);
    else void start({ resumeFrom: at ?? undefined });
  }

  function remember(seconds: number | null) {
    if (seconds && seconds > 0) resumePositions.set(videoId, Math.floor(seconds));
    else resumePositions.delete(videoId);
    setResumeAt(seconds && seconds > 0 ? Math.floor(seconds) : null);
  }

  // ---- playback events -----------------------------------------------------

  useEventListener(player, "statusChange", ({ status, error: playerError }) => {
    if (status === "loading") {
      awaitingNewSourceRef.current = false;
    } else if (status === "readyToPlay") {
      if (!awaitingNewSourceRef.current) {
        flushPendingSeekAndPlay();
      }
    } else if (status === "error") {
      const s = stageRef.current;
      if (s === "preview" || s === "paid" || s === "free" || s === "loading") {
        awaitingNewSourceRef.current = false;
        pendingSeekRef.current = null;
        pendingAutoPlayRef.current = false;
        setError(playerError?.message || "Couldn't load the video stream. Check your connection and try again.");
        go("error");
      }
    }
  });

  useEventListener(player, "timeUpdate", ({ currentTime }) => {
    // Ignore stale 0:00 updates while a source replacement seek is still pending.
    if (pendingSeekRef.current !== null || advancingRef.current) return;

    // Guard against ExoPlayer occasionally resetting position back near 0:00 right after a source switch seek.
    const recentSeek = justSeekedToRef.current;
    if (recentSeek) {
      if (Date.now() > recentSeek.until) {
        justSeekedToRef.current = null;
      } else if (recentSeek.target >= 5 && currentTime < Math.min(2, recentSeek.target - 3)) {
        justSeekedToRef.current = null;
        try {
          player.currentTime = recentSeek.target;
          lastPositionRef.current = recentSeek.target;
        } catch {
          // ignore
        }
        return;
      } else if (currentTime >= recentSeek.target - 2) {
        justSeekedToRef.current = null;
      }
    }

    if (Number.isFinite(currentTime) && currentTime >= 0) {
      lastPositionRef.current = currentTime;
    }

    // Backstop for the server-side clip: stop exactly at the end of the free minute.
    if (stageRef.current === "preview" && mode.current === "FIRST_MINUTE" && currentTime >= freeSec - 0.25) {
      player.pause();
      try {
        player.currentTime = freeSec;
      } catch {
        // ignore
      }
      exitFullscreen();
      go("prompt");
      return;
    }

    // Mirror web's handleSeeked: if the viewer drags the native scrubber forward past
    // already-paid footage, charge the forward jump immediately via /playback/advance.
    if (stageRef.current === "paid" && currentTime > maxPaidSec.current + heartbeatSec.current + 1) {
      const id = sessionId.current;
      if (!id) return;
      const target = currentTime;
      advancingRef.current = true;
      player.pause();
      api<AdvanceResult>("/playback/advance", {
        method: "POST",
        body: { sessionId: id, targetSec: target },
      })
        .then((res) => {
          if (stageRef.current !== "paid") return;
          if (res.state === "ok") {
            maxPaidSec.current = Math.max(maxPaidSec.current, res.maxPaidSec);
            updateBalance(res.balanceMicroMb);
            player.currentTime = target;
            lastPositionRef.current = target;
            player.play();
          } else if (res.state === "insufficient") {
            player.currentTime = res.maxPaidSec;
            lastPositionRef.current = res.maxPaidSec;
            exitFullscreen();
            updateBalance(res.balanceMicroMb);
            remember(res.maxPaidSec);
            go("insufficient");
          }
        })
        .catch(() => {
          try {
            player.currentTime = maxPaidSec.current;
            lastPositionRef.current = maxPaidSec.current;
          } catch {
            // ignore
          }
        })
        .finally(() => {
          advancingRef.current = false;
        });
    }
  });

  useEventListener(player, "playToEnd", () => {
    if (pendingSeekRef.current !== null) return;
    const s = stageRef.current;
    if (s === "preview") {
      exitFullscreen();
      go("prompt");
    } else if (s === "paid" || s === "free") {
      exitFullscreen();
      remember(null);
      endSession();
      go("finished");
    }
  });

  useEventListener(player, "sourceLoad", (payload) => {
    awaitingNewSourceRef.current = false;
    if (player.status === "readyToPlay") {
      flushPendingSeekAndPlay();
    }
    const tracks = payload.availableVideoTracks ?? player.availableVideoTracks ?? [];
    // Only refresh the full quality list when loading a multi-rendition manifest (not a single-resolution lock).
    if (tracks.length > 1) {
      const found = new Set<ConcreteQuality>();
      for (const track of tracks) {
        const tier = tierForSize(track.size);
        if (tier) found.add(tier);
      }
      if (found.size > 0) {
        const ordered = ALL_QUALITY_TIERS.filter((t) => found.has(t));
        setAvailableQualities(["auto", ...ordered]);
      }
    }
    const currentTier = tierForSize(player.videoTrack?.size);
    if (currentTier) setActiveTier(currentTier);
  });

  useEventListener(player, "videoTrackChange", ({ videoTrack }) => {
    const tier = tierForSize(videoTrack?.size);
    if (tier) setActiveTier(tier);
  });

  // Allow seamless PiP and background playback without racing AppState to pause the player.
  // When returning to foreground after topping up storage on the website, resume automatically.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      queryClient.invalidateQueries({ queryKey: ["me"] });
      if (stageRef.current === "insufficient") void resumeAfterTopUp();
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);

  // ---- metering: count real playback seconds, heartbeat every block ------------

  useEffect(() => {
    if (stage !== "paid") return;

    const tick = setInterval(() => {
      // Only count NEW unwatched seconds beyond already-paid footage — rewinding never counts!
      const freeFloor = mode.current === "TRAILER" ? 0 : freeSec;
      if (
        pendingSeekRef.current === null &&
        !advancingRef.current &&
        player.playing &&
        player.status === "readyToPlay" &&
        player.currentTime > freeFloor &&
        player.currentTime > maxPaidSec.current
      ) {
        played.current += 1;
      }
    }, 1000);

    const beat = setInterval(async () => {
      // CRITICAL: NEVER send heartbeat or count storage when paused, seeking, or rewound inside already-paid footage!
      if (pendingSeekRef.current !== null || advancingRef.current || !player.playing || player.status !== "readyToPlay") {
        return;
      }
      const needToken = tokenExpiresAt.current - Date.now() < TOKEN_REFRESH_MS;
      const pastPaid = player.currentTime > maxPaidSec.current;
      if (!needToken && (played.current === 0 || !pastPaid)) {
        return;
      }

      const id = sessionId.current;
      if (!id) return;
      const playedSec = pastPaid ? played.current : 0;
      const pos = player.currentTime;
      seq.current += 1;
      try {
        const result = await api<HeartbeatResult>("/playback/heartbeat", {
          method: "POST",
          body: {
            sessionId: id,
            seq: seq.current,
            playedSec,
            needToken,
            positionSec: pos,
            quality: qualityRef.current,
          },
        });
        played.current = Math.max(0, played.current - playedSec);

        if (result.state === "ok") {
          if (result.maxPaidSec !== undefined) maxPaidSec.current = Math.max(maxPaidSec.current, result.maxPaidSec);
          updateBalance(result.balanceMicroMb);
          if (result.source) {
            const refreshPos = player.currentTime > 0 ? player.currentTime : pos;
            await playSource(result.source, refreshPos); // fresh short-lived token, resumed at exact spot
          }
        } else if (result.state === "insufficient") {
          player.pause();
          updateBalance(result.balanceMicroMb);
          remember(player.currentTime || pos);
          exitFullscreen();
          go("insufficient");
        } else {
          // Session was settled or ended (e.g. idle timeout). Pause playback and reset to idle — NEVER auto-restart!
          player.pause();
          exitFullscreen();
          sessionId.current = null;
          remember(player.currentTime || pos);
          go("idle");
        }
      } catch {
        seq.current -= 1; // retry the same sequence number next time
      }
    }, heartbeatSec.current * 1000);

    return () => {
      clearInterval(tick);
      clearInterval(beat);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  // ---- render ----------------------------------------------------------------

  const videoVisible = stage === "preview" || stage === "paid" || stage === "free" || stage === "prompt" || stage === "insufficient";
  const controls = stage === "preview" || stage === "paid" || stage === "free";
  const isTall = stage === "prompt" || stage === "insufficient" || stage === "error";

  return (
    // On phones, the prompt card needs a taller box, but we avoid overriding `aspectRatio`
    // with `undefined` on the same style, because React Native's Yoga does not unset aspect-ratio
    // when `undefined` is passed, causing width = minHeight * 16/9 = 533px (overflowing screens).
    <View style={[styles.player, isTall ? styles.playerTall : styles.player169]}>
      {videoVisible ? (
        <VideoView
          ref={videoViewRef}
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          nativeControls={controls}
          fullscreenOptions={{ enable: controls }}
          allowsPictureInPicture={controls}
          startsPictureInPictureAutomatically={controls}
          surfaceType="textureView"
          onPictureInPictureStart={() => {
            isPip.current = true;
            player.staysActiveInBackground = true;
          }}
          onPictureInPictureStop={() => {
            isPip.current = false;
            // Keep staysActiveInBackground = true so background audio playback continues if desired.
          }}
          onFullscreenEnter={() => {
            isFullscreen.current = true;
          }}
          onFullscreenExit={() => {
            isFullscreen.current = false;
          }}
        />
      ) : posterUrl ? (
        <Image source={{ uri: posterUrl }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : null}

      {stage === "preview" ? (
        <View style={styles.badge} pointerEvents="none">
          <Text style={styles.badgeText}>{mode.current === "TRAILER" ? "Trailer · free" : `Free preview · ${formatDuration(freeSec)} (no space used)`}</Text>
        </View>
      ) : null}

      {stage === "free" && isPaidWatch ? (
        <View style={styles.badge} pointerEvents="none">
          <Text style={styles.badgeText}>Free rewatch</Text>
        </View>
      ) : null}

      

            {seekBadge ? (
        <View style={[styles.seekBadge, seekBadge.dir === "rewind" ? styles.seekBadgeLeft : styles.seekBadgeRight]} pointerEvents="none">
          {seekBadge.dir === "rewind" ? <RotateCcw size={30} color="#fff" /> : <RotateCw size={30} color="#fff" />}
          <Text style={styles.seekBadgeText}>{seekBadge.seconds}s</Text>
        </View>
      ) : null}

      <View style={styles.topControls}>
        {controls && pipSupported ? (
          <Pressable
            style={styles.qualityBtn}
            onPress={handleMinimizePip}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Minimize video (Picture-in-Picture)"
          >
            <PictureInPicture2 size={14} color="#fff" />
          </Pressable>
        ) : null}
        <Pressable
          style={styles.qualityBtn}
          onPress={() => setQualitySheetOpen(true)}
          disabled={switchingQuality}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Change video quality"
        >
          <Settings size={13} color="#fff" />
          <Text style={styles.qualityBtnText}>
            {switchingQuality
              ? "Switching…"
              : quality === "auto"
                ? activeTier
                  ? `Auto · ${SHORT_QUALITY_LABEL[activeTier]}`
                  : "Auto"
                : SHORT_QUALITY_LABEL[quality]}
          </Text>
        </Pressable>
      </View>

      {(stage === "idle" || stage === "loading" || stage === "finished") && (
        <View style={styles.overlay}>
          <Pressable
            onPress={() => start()}
            disabled={stage === "loading"}
            accessibilityRole="button"
            accessibilityLabel={stage === "finished" ? "Watch again" : "Play"}
            style={styles.play}
          >
            {stage === "loading" ? (
              <ActivityIndicator color="#fff" />
            ) : stage === "finished" ? (
              <RotateCcw size={30} color="#fff" />
            ) : (
              <Play size={32} color="#fff" fill="#fff" />
            )}
          </Pressable>
          <Text style={styles.hint}>
            {stage === "loading"
              ? "Loading…"
              : isPaidWatch
                ? `Free to rewatch · ${formatDuration(durationSec)}`
                : isFree
                  ? `Free · ${formatDuration(durationSec)}`
                  : hasTrailer
                    ? `Trailer first · ${formatDuration(durationSec)}`
                    : `First minute free · ${formatDuration(durationSec)}`}
          </Text>
          {stage === "idle" && resumeAt && (!isFree || isPaidWatch) ? (
            <Button title={`Resume from ${formatDuration(resumeAt)}`} size="sm" onPress={() => start({ resumeFrom: resumeAt })} />
          ) : null}
        </View>
      )}

      {stage === "prompt" && (
        <View style={[styles.overlay, styles.dim]} accessibilityViewIsModal>
          <View style={styles.card}>
            <View style={styles.cardBadge}>
              <AlertCircle size={14} color="#c2490a" />
              <Text style={styles.cardBadgeText}>Free Preview Ended</Text>
            </View>
            <Text style={styles.cardTitle}>Free minute exhausted</Text>
            <Text style={styles.cardText}>
              {mode.current === "TRAILER" ? "You've finished the free trailer. " : "You've exhausted your free minute. "}
              Continue watching using your storage space at {props.ratePerMinLabel}/min.
            </Text>
            <Balance value={balance} />
            <View style={styles.cardActions}>
              <Button title="Not now" onPress={declineContinue} disabled={busy} size="sm" />
              <Button
                title={busy ? "Starting…" : `Continue (${props.ratePerMinLabel}/min)`}
                variant="accent"
                onPress={() => consent(null)}
                loading={busy}
                size="sm"
              />
            </View>
          </View>
        </View>
      )}

      {stage === "insufficient" && (
        <View style={[styles.overlay, styles.dim]} accessibilityViewIsModal>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>You&apos;re out of storage</Text>
            <Text style={styles.cardText}>Top up on nesora.org to keep watching. You&apos;ll pick up right where you stopped.</Text>
            <Balance value={balance} />
            <View style={styles.cardActions}>
              <Button title="I've topped up" onPress={resumeAfterTopUp} disabled={busy} size="sm" />
              <Button
                title="Top up on nesora.org"
                variant="accent"
                size="sm"
                onPress={() => {
                  remember(player.currentTime);
                  openOnWeb("/storage");
                }}
              />
            </View>
          </View>
        </View>
      )}

      {stage === "error" && (
        <View style={[styles.overlay, styles.dim]}>
          <Text style={styles.error}>{error}</Text>
          <Button title="Try again" variant="primary" size="sm" onPress={() => start()} />
        </View>
      )}

      <Modal
        visible={qualitySheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQualitySheetOpen(false)}
      >
        <Pressable style={styles.qualityBackdrop} onPress={() => setQualitySheetOpen(false)}>
          <Pressable style={styles.qualitySheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.qualitySheetTitle}>Video Quality</Text>
            <ScrollView style={styles.qualityScroll} bounces={false}>
              {availableQualities.map((q) => (
                <Pressable
                  key={q}
                  style={[styles.qualityOption, quality === q && styles.qualityOptionActive]}
                  onPress={() => handleSelectQuality(q)}
                >
                  <View style={styles.qualityOptionTextGroup}>
                    <Text style={[styles.qualityOptionTitle, quality === q && styles.qualityOptionTitleActive]}>
                      {q === "auto" && activeTier ? `Auto (${SHORT_QUALITY_LABEL[activeTier]})` : QUALITY_LABELS[q]}
                    </Text>
                    <Text style={styles.qualityOptionSub}>{QUALITY_SUBTITLES[q]}</Text>
                  </View>
                  {quality === q ? <Check size={18} color="#c2490a" /> : null}
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

    </View>
  );
}

function Balance({ value }: { value: string }) {
  return (
    <View style={styles.balance}>
      <HardDrive size={15} color="#c2490a" />
      <Text style={styles.balanceText}>You have {formatStorageDetailed(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  player: { width: "100%", maxWidth: "100%", backgroundColor: "#000", overflow: "hidden" },
  player169: { aspectRatio: 16 / 9 },
  playerTall: { minHeight: 310 },
  badge: { position: "absolute", left: 10, top: 10, backgroundColor: "rgba(0,0,0,0.65)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  consumingBadge: {
    position: "absolute",
    left: 10,
    top: 10,
    backgroundColor: "rgba(18, 18, 18, 0.88)",
    borderColor: "rgba(194, 73, 10, 0.6)",
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  consumingDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#c2490a",
  },
  consumingBadgeText: { color: "#c2490a", fontSize: 12, fontWeight: "600" },
  overlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  dim: { backgroundColor: "rgba(0,0,0,0.72)" },
  play: { width: 68, height: 68, borderRadius: 34, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  hint: { color: "#fff", fontSize: 13, fontWeight: "600", textShadowColor: "rgba(0,0,0,0.7)", textShadowRadius: 3 },
  card: { width: "100%", maxWidth: 400, backgroundColor: "#212121", borderRadius: 14, padding: 14, gap: 8, alignSelf: "center" },
  cardBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    backgroundColor: "rgba(194, 73, 10, 0.15)",
    borderColor: "rgba(194, 73, 10, 0.35)",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  cardBadgeText: { color: "#c2490a", fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  cardTitle: { color: "#fff", fontSize: 17, fontWeight: "700" },
  cardText: { color: "#d0d0d0", fontSize: 13, lineHeight: 18, flexShrink: 1 },
  balance: { flexDirection: "row", alignItems: "center", gap: 6 },
  balanceText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  cardActions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 8, marginTop: 4, flexWrap: "wrap" },
  error: { color: "#fff", textAlign: "center" },
  topControls: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    zIndex: 10,
  },
  qualityBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(0, 0, 0, 0.65)",
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
  },
  qualityBtnText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
  },
  qualityBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.72)",
    justifyContent: "flex-end",
  },
  qualitySheet: {
    backgroundColor: "#18181b",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingTop: 16,
    paddingBottom: 28,
    paddingHorizontal: 16,
    maxHeight: "75%",
    gap: 6,
  },
  qualityScroll: {
    flexGrow: 0,
  },
  qualitySheetTitle: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 4,
  },
  qualityOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: "rgba(255, 255, 255, 0.04)",
  },
  qualityOptionActive: {
    backgroundColor: "rgba(194, 73, 10, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(194, 73, 10, 0.4)",
  },
  qualityOptionTextGroup: {
    flex: 1,
    marginRight: 10,
  },
  qualityOptionTitle: {
    color: "#e4e4e7",
    fontSize: 13,
    fontWeight: "600",
  },
  qualityOptionTitleActive: {
    color: "#c2490a",
  },
  qualityOptionSub: {
    color: "#a1a1aa",
    fontSize: 11,
    marginTop: 1,
  },
  seekBadge: {
    position: "absolute",
    top: "50%",
    marginTop: -38,
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "rgba(0,0,0,0.72)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 35,
  },
  seekBadgeLeft: {
    left: 40,
  },
  seekBadgeRight: {
    right: 40,
  },
  seekBadgeText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
});
