/** Turns a slot's GIF or video into something that can be drawn frame by frame. */

export interface MediaPlayer {
  frame(nowMs: number): CanvasImageSource | null;
}

const players = new Map<string, Promise<MediaPlayer | null>>();

async function videoPlayer(blob: Blob): Promise<MediaPlayer> {
  const video = document.createElement("video");
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.src = URL.createObjectURL(blob);
  await video.play();
  return { frame: () => (video.readyState >= 2 ? video : null) };
}

/** Needs ImageDecoder; a browser without it keeps showing the still first frame. */
async function gifPlayer(blob: Blob): Promise<MediaPlayer | null> {
  const Decoder = (globalThis as { ImageDecoder?: any }).ImageDecoder;
  if (!Decoder) return null;
  const decoder = new Decoder({ data: await blob.arrayBuffer(), type: "image/gif" });
  await decoder.tracks.ready;
  await decoder.completed;
  const frames: { image: ImageBitmap; until: number }[] = [];
  let total = 0;
  const count = Math.min(decoder.tracks.selectedTrack.frameCount, 200);
  for (let i = 0; i < count; i += 1) {
    const { image } = await decoder.decode({ frameIndex: i });
    total += (image.duration ?? 100_000) / 1000;
    frames.push({ image: await createImageBitmap(image), until: total });
    image.close();
  }
  return { frame: (now) => frames.find((f) => now % total < f.until)?.image ?? null };
}

export function loadMedia(adId: string, type: string): Promise<MediaPlayer | null> {
  const known = players.get(adId);
  if (known) return known;
  // Loaded on demand, so the board logic can be tested without the web app around it.
  const loading = import("./api")
    .then(({ createWebApiClient }) => createWebApiClient().getMapAdMedia(adId))
    .then((blob) => (type === "image/gif" ? gifPlayer(blob) : videoPlayer(blob)))
    .catch((error) => {
      console.error("Could not play the board's file", error);
      players.delete(adId);
      return null;
    });
  players.set(adId, loading);
  return loading;
}
