// src/shared/cloudinary.ts
import { v2 as cloudinary } from "cloudinary";
import type { Readable } from "node:stream";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export function uploadImage(file: Readable, folder: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        asset_folder: folder,
        resource_type: "image",
        format: "webp",
        transformation: [{ quality: "auto" }],
      },
      (err, res) => (err || !res ? reject(err) : resolve(res.secure_url)),
    );
    file.pipe(stream);
  });
}

// "RG Nu Gundam" -> "rg-nu-gundam"
export function toFolderName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function getPublicId(url: string): string | null {
  // https://res.cloudinary.com/<cloud>/image/upload/v123/folder/name.jpg -> folder/name
  const match = url.match(/\/upload\/(?:v\d+\/)?(.+)\.[a-z0-9]+$/i);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export async function deleteImages(urls: string[]): Promise<void> {
  const ids = urls.map(getPublicId).filter((id): id is string => id !== null);
  if (ids.length === 0) return;
  await cloudinary.api.delete_resources(ids);
}

// uploads all files into one folder; if any fails, removes the ones that succeeded
export async function uploadMany(
  files: Readable[],
  folder: string,
): Promise<string[]> {
  const results = await Promise.allSettled(
    files.map((f) => uploadImage(f, folder)),
  );
  const urls = results
    .filter(
      (r): r is PromiseFulfilledResult<string> => r.status === "fulfilled",
    )
    .map((r) => r.value);
  const failed = results.find(
    (r): r is PromiseRejectedResult => r.status === "rejected",
  );
  if (failed) {
    await deleteImages(urls).catch(console.error);
    throw failed.reason;
  }
  return urls;
}

// Moves images into another folder.
// Dynamic folder mode: the image URLs do not change, so nothing in the DB needs rewriting.
export async function moveImages(
  urls: string[],
  folder: string,
): Promise<void> {
  const ids = urls.map(getPublicId).filter((id): id is string => id !== null);
  await Promise.all(
    ids.map((id) => cloudinary.api.update(id, { asset_folder: folder })),
  );
}

// Removes a folder only if it's empty; Cloudinary refuses otherwise, which we ignore
export async function deleteFolderIfEmpty(path: string): Promise<void> {
  try {
    await cloudinary.api.delete_folder(path);
  } catch {
    // not empty (shared name) or doesn't exist, both fine
  }
}
