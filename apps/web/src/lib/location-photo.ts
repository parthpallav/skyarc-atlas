/** Phone photos are often larger than the web host accepts (about 4.5 MB), so shrink them first. */
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const MAX_SIDE = 2560;
const QUALITIES = [0.9, 0.8, 0.65, 0.5];

export type PhotoEncoder = (file: File, quality: number) => Promise<Blob>;

const encodeJpeg: PhotoEncoder = async (file, quality) => {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("No picture");
  return blob;
};

export async function preparePhoto(file: File, encode: PhotoEncoder = encodeJpeg): Promise<Blob> {
  if (file.size <= MAX_PHOTO_BYTES) return file;
  for (const quality of QUALITIES) {
    const blob = await encode(file, quality).catch(() => {
      throw new Error("This photo cannot be read here. Use a JPEG or PNG photo.");
    });
    if (blob.size <= MAX_PHOTO_BYTES) return blob;
  }
  throw new Error("This photo is too large. Use a smaller one.");
}
