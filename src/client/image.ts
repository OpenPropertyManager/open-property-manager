import { AppError } from "./backends";

/** Shrinks a picture in the browser. Redrawing it also drops location data from the photo. */
export async function shrinkImage(file: File, maxSide: number, maxLength: number): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 25_000_000) throw new AppError("error.image");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new AppError("error.image");
  });
  let scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  for (let quality = 0.8; quality > 0.3; quality -= 0.15, scale *= 0.8) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", quality);
    if (data.length <= maxLength) return data;
  }
  throw new AppError("error.image");
}
