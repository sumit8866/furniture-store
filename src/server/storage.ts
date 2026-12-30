import "server-only";
import { randomBytes } from "node:crypto";
import { Binary } from "mongodb";
import sharp from "sharp";
import { Problem } from "@/lib/problem";
import { getDb } from "./db/client";

/*
 * Keeps uploaded pictures in the database, so they are in every backup and the store needs no disk of its own.
 * This is the only file that knows where pictures live: change it to use Amazon S3 or Cloudinary when there are very many.
 */

const NAME = /^[a-z0-9]{24}\.webp$/;
export const MAX_PICTURE_BYTES = 15 * 1024 * 1024;

/**
 * Saves a photo and gives its address in the shop. The photo is drawn again as a new WebP file:
 * that makes it small, turns it the right way up, and drops hidden data such as the place it was taken.
 */
export async function savePicture(bytes: Uint8Array, largest = 1800): Promise<string> {
  let picture: Buffer;
  try {
    const image = sharp(bytes, { limitInputPixels: 80_000_000, failOn: "error" });
    const { format, width = 0, height = 0 } = await image.metadata();
    if (!["jpeg", "png", "webp", "avif", "heif"].includes(format ?? "")) throw new Problem("Use a JPG, PNG or WebP photo.");
    if (Math.min(width, height) < 300) throw new Problem("This photo is too small. Use one with at least 300 pixels on each side.");
    picture = await image.rotate().resize({ width: largest, height: largest, fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem("This file could not be read as a photo. Use a JPG, PNG or WebP photo.");
  }
  const name = `${randomBytes(12).toString("hex")}.webp`;
  await getDb().photos.insert({ name, data: picture });
  return `/media/${name}`;
}

export async function readPicture(name: string): Promise<Uint8Array | null> {
  if (!NAME.test(name)) return null;
  const data: unknown = (await getDb().photos.one({ name }, { pick: ["data"] }))?.data;
  // MongoDB gives files back in its own wrapping.
  return data instanceof Binary ? data.value() : ((data as Uint8Array | undefined) ?? null);
}

/** Deletes an uploaded photo. Sample drawings are not saved here, so they are left alone. */
export async function deletePicture(url: string) {
  const name = url.replace("/media/", "");
  if (url.startsWith("/media/") && NAME.test(name)) await getDb().photos.remove({ name });
}
