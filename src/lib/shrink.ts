/* Makes a big photo smaller in the browser, before it is sent. Vercel refuses anything above 4.5 MB, and small files arrive faster. */

const SEND_AS_IS = 2 * 1024 * 1024;
export const MOST = 4 * 1024 * 1024;
const LONGEST = 2400;
const SHORTEST = 300;

/** The new size. The long side gets 2400, but the short side never drops below what the store accepts. */
export function smaller(width: number, height: number) {
  const scale = Math.min(1, Math.max(LONGEST / Math.max(width, height), SHORTEST / Math.min(width, height)));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

const draw = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));

/** Gives a smaller copy, or the file itself when it is small already or this browser cannot read it. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  if (file.size <= SEND_AS_IS) return file;
  try {
    const photo = await createImageBitmap(file, { imageOrientation: "from-image" });
    const canvas = Object.assign(document.createElement("canvas"), smaller(photo.width, photo.height));
    const pen = canvas.getContext("2d")!;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(photo, 0, 0, canvas.width, canvas.height);
    photo.close();
    for (const quality of [0.9, 0.75, 0.5]) {
      let copy = await draw(canvas, "image/webp", quality);
      if (copy?.type !== "image/webp") {
        // Safari cannot write WebP. A JPG has no see-through parts, so they become white.
        pen.globalCompositeOperation = "destination-over";
        pen.fillStyle = "#fff";
        pen.fillRect(0, 0, canvas.width, canvas.height);
        copy = await draw(canvas, "image/jpeg", quality);
      }
      if (copy && copy.size <= MOST) return copy.size < file.size ? copy : file;
    }
  } catch {
    // The server says what is wrong with the file.
  }
  return file;
}
