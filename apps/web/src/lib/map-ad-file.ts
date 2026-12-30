/** Turns a picked file into what an entry needs: a still picture, and the file itself if it moves. */
import { MAP_AD_MAX_POSTER_CHARS, MAP_AD_MAX_VIDEO_SECONDS, mediaProblem } from "@skyarc/shared";
import { fileToLogoDataUrl } from "./city3d-logo";

export const AD_FILE_TYPES = "image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm";

const POSTER_SIDE = 768;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export interface AdFile {
  poster: string;
  media?: File;
}

const toPoster = (file: File) => fileToLogoDataUrl(file, POSTER_SIDE, MAP_AD_MAX_POSTER_CHARS);

async function stillOf(source: CanvasImageSource, width: number, height: number): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(source, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("This browser could not read a picture from the file.");
  return toPoster(new File([blob], "still.png", { type: "image/png" }));
}

async function videoStill(file: File): Promise<string> {
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  const url = URL.createObjectURL(file);
  const until = (event: string) =>
    new Promise<void>((resolve, reject) => {
      video.addEventListener(event, () => resolve(), { once: true });
      video.addEventListener("error", () => reject(new Error("This video cannot be played. Use MP4 (H.264) or WebM.")), { once: true });
    });
  try {
    const loaded = until("loadeddata");
    video.src = url;
    await loaded;
    if (video.duration > MAP_AD_MAX_VIDEO_SECONDS + 0.5) throw new Error(`Use a video of ${MAP_AD_MAX_VIDEO_SECONDS} seconds or less.`);
    const sought = until("seeked");
    video.currentTime = Math.min(0.1, video.duration / 2);
    await sought;
    return await stillOf(video, video.videoWidth, video.videoHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function readAdFile(file: File): Promise<AdFile> {
  if (/^image\/(png|jpeg|webp)$/.test(file.type)) {
    if (file.size > MAX_IMAGE_BYTES) throw new Error("Use an image of 5 MB or less.");
    return { poster: await toPoster(file) };
  }
  const problem = mediaProblem(file.type, file.size, new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (problem) throw new Error(file.type.startsWith("image/") || file.type.startsWith("video/") ? problem : "Use an image, GIF, MP4 or WebM file.");
  if (file.type === "image/gif") {
    const bitmap = await createImageBitmap(file);
    return { poster: await stillOf(bitmap, bitmap.width, bitmap.height), media: file };
  }
  return { poster: await videoStill(file), media: file };
}
