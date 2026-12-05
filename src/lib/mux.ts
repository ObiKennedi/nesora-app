// File: nesora-app/src/lib/mux.ts
// Mux HLS URLs. Shorts and trailers are public; long videos need the signed
// token the playback API returns.
export function publicStream(playbackId: string, quality?: string) {
  const base = `https://stream.mux.com/${playbackId}.m3u8`;
  if (quality && quality !== "auto") {
    const q = encodeURIComponent(quality);
    return `${base}?min_resolution=${q}&max_resolution=${q}`;
  }
  return base;
}

export function signedStream(playbackId: string, token: string) {
  return `https://stream.mux.com/${playbackId}.m3u8?token=${encodeURIComponent(token)}`;
}