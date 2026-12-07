import type { Readable } from "node:stream";
import type { Pool } from "pg";
import type { GunplaCreateType, GunplaUpdateType } from "./gunpla.models.js";
import {
  uploadMany,
  deleteImages,
  moveImages,
  deleteFolderIfEmpty,
  toFolderName,
} from "../shared/cloudinary.js";

const COLUMNS =
  "gunpla_id, gunpla_series_id, gunpla_name, owner_id, gunpla_grade, gunpla_images, is_favorite";

// gunpla/<name>, created by Cloudinary on first upload
function gunplaFolder(name: string): string {
  return `gunpla/${toFolderName(name) || "unnamed"}`;
}

export async function createGunpla(
  db: Pool,
  owner_id: number,
  data: GunplaCreateType,
  files: Readable[] = [],
) {
  // 1. Cloudinary first
  const urls = await uploadMany(files, gunplaFolder(data.gunpla_name));

  try {
    // 2. then the database
    const { rows } = await db.query(
      `INSERT INTO "gunpla" (gunpla_series_id, gunpla_name, owner_id, gunpla_grade, gunpla_images, is_favorite)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${COLUMNS}`,
      [
        data.gunpla_series_id,
        data.gunpla_name,
        owner_id,
        data.gunpla_grade,
        urls,
        data.is_favorite,
      ],
    );
    return rows[0];
  } catch (err) {
    await deleteImages(urls).catch(console.error); // no orphan images
    throw err;
  }
}

export async function getAllGunpla(db: Pool) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM "gunpla" ORDER BY gunpla_id`,
  );
  return rows;
}

export async function getGunplaById(db: Pool, gunpla_id: number) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM "gunpla" WHERE gunpla_id = $1`,
    [gunpla_id],
  );
  return rows[0] ?? null;
}

// Updates fields and/or appends newly uploaded images
export async function updateGunpla(
  db: Pool,
  gunpla_id: number,
  data: GunplaUpdateType,
  files: Readable[] = [],
) {
  const existing = await getGunplaById(db, gunpla_id);
  if (!existing) return null;

  const oldFolder = gunplaFolder(existing.gunpla_name);
  const newFolder = gunplaFolder(data.gunpla_name ?? existing.gunpla_name);

  // new images go straight into the folder for the name the gunpla will have
  const urls = await uploadMany(files, newFolder);

  const fields: string[] = [];
  const values: unknown[] = [];

  if (data.gunpla_series_id !== undefined) {
    values.push(data.gunpla_series_id);
    fields.push(`gunpla_series_id = $${values.length}`);
  }
  if (data.gunpla_name !== undefined) {
    values.push(data.gunpla_name);
    fields.push(`gunpla_name = $${values.length}`);
  }
  if (data.gunpla_grade !== undefined) {
    values.push(data.gunpla_grade);
    fields.push(`gunpla_grade = $${values.length}`);
  }
  if (urls.length > 0) {
    values.push(urls);
    fields.push(
      `gunpla_images = array_cat(gunpla_images, $${values.length}::text[])`,
    );
  }

  if (data.is_favorite !== undefined) {
    values.push(data.is_favorite);
    fields.push(`is_favorite = $${values.length}`);
  }

  if (fields.length === 0) return existing; // nothing to change

  values.push(gunpla_id);
  let updated;
  try {
    const { rows } = await db.query(
      `UPDATE "gunpla" SET ${fields.join(", ")}
       WHERE gunpla_id = $${values.length}
       RETURNING ${COLUMNS}`,
      values,
    );
    updated = rows[0];
  } catch (err) {
    await deleteImages(urls).catch(console.error);
    throw err;
  }

  if (!updated) {
    await deleteImages(urls).catch(console.error);
    return null;
  }

  // DB succeeded (so a duplicate-name error can never leave images moved).
  // Now move the images that were already there into the new folder.
  if (newFolder !== oldFolder && existing.gunpla_images.length > 0) {
    await moveImages(existing.gunpla_images, newFolder).catch(console.error);
    await deleteFolderIfEmpty(oldFolder);
  }

  return updated;
}

export async function removeGunplaImage(
  db: Pool,
  gunpla_id: number,
  url: string,
) {
  const { rows } = await db.query(
    `UPDATE "gunpla"
     SET gunpla_images = array_remove(gunpla_images, $1)
     WHERE gunpla_id = $2 AND $1 = ANY(gunpla_images)
     RETURNING ${COLUMNS}`,
    [url, gunpla_id],
  );
  if (!rows[0]) return null; // gunpla not found OR url not in this gunpla

  await deleteImages([url]).catch(console.error);
  return rows[0];
}

export async function deleteGunpla(db: Pool, gunpla_id: number) {
  const { rows } = await db.query(
    `DELETE FROM "gunpla" WHERE gunpla_id = $1 RETURNING ${COLUMNS}`,
    [gunpla_id],
  );
  const deleted = rows[0] ?? null;

  if (deleted?.gunpla_images?.length) {
    await deleteImages(deleted.gunpla_images).catch(console.error);
  }
  return deleted;
}
