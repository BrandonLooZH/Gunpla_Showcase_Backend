import type { Readable } from "node:stream";
import type { Pool } from "pg";
import type { SeriesRegisterType, SeriesUpdateType } from "./series.models.js";
import { deleteImages, uploadMany } from "../shared/cloudinary.js";

const SERIES_FOLDER = "series";
const SERIES_COLUMNS =
  "series_id, series_name, series_short_form, series_images";

// "Mobile Suit Gundam: Iron-Blooded Orphans" -> "series/Mobile_Suit_Gundam_Iron-Blooded_Orphans"
// Anything that isn't a letter, digit, underscore or hyphen becomes "_", so a "/" or "?"
// in a series name can't create nested folders or break the path.
const seriesFolder = (name: string) =>
  `${SERIES_FOLDER}/${name.trim().replace(/[^\w-]+/g, "_")}`;

export async function registerSeries(
  db: Pool,
  data: SeriesRegisterType,
  files: Readable[] = [],
) {
  // 1. Cloudinary first, into this series' own folder
  const urls = await uploadMany(files, seriesFolder(data.series_name));

  try {
    const { rows } = await db.query(
      `INSERT INTO "series" (series_name, series_short_form, series_images)
       VALUES ($1, $2, $3)
       RETURNING ${SERIES_COLUMNS}`,
      [data.series_name, data.series_short_form, urls], // 2. then the database
    );
    return rows[0];
  } catch (err) {
    await deleteImages(urls).catch(console.error); // no orphan images
    throw err;
  }
}

export async function getAllSeries(db: Pool) {
  const { rows } = await db.query(`SELECT ${SERIES_COLUMNS} FROM "series"`);
  return rows;
}

export async function getSeriesById(db: Pool, series_id: number) {
  const { rows } = await db.query(
    `SELECT ${SERIES_COLUMNS} FROM "series" WHERE series_id = $1`,
    [series_id],
  );
  return rows[0] ?? null;
}

// Updates name/short form and/or appends newly uploaded images
export async function updateSeriesById(
  db: Pool,
  series_id: number,
  data: SeriesUpdateType,
  files: Readable[] = [],
) {
  // don't upload anything for a series that doesn't exist
  const existing = await getSeriesById(db, series_id);
  if (!existing) return null;

  // 1. Cloudinary first. Uses the EXISTING name, because that's the folder
  //    this series' images already live in (a rename doesn't move them)
  const urls = await uploadMany(files, seriesFolder(existing.series_name));

  const fields: string[] = [];
  const values: unknown[] = [];

  if (data.series_name !== undefined) {
    values.push(data.series_name);
    fields.push(`series_name = $${values.length}`);
  }
  if (data.series_short_form !== undefined) {
    values.push(data.series_short_form);
    fields.push(`series_short_form = $${values.length}`);
  }
  if (urls.length > 0) {
    values.push(urls);
    fields.push(
      `series_images = array_cat(series_images, $${values.length}::text[])`,
    );
  }

  if (fields.length === 0) return existing; // nothing to change

  values.push(series_id);
  try {
    const { rows } = await db.query(
      `UPDATE "series" SET ${fields.join(", ")}
       WHERE series_id = $${values.length}
       RETURNING ${SERIES_COLUMNS}`,
      values,
    );
    if (!rows[0]) {
      await deleteImages(urls).catch(console.error);
      return null;
    }
    return rows[0];
  } catch (err) {
    await deleteImages(urls).catch(console.error);
    throw err;
  }
}

export async function removeSeriesImage(
  db: Pool,
  series_id: number,
  url: string,
) {
  const { rows } = await db.query(
    `UPDATE "series"
     SET series_images = array_remove(series_images, $1)
     WHERE series_id = $2 AND $1 = ANY(series_images)
     RETURNING ${SERIES_COLUMNS}`,
    [url, series_id],
  );
  if (!rows[0]) return null; // series not found OR url not in this series

  await deleteImages([url]).catch(console.error);
  return rows[0];
}

export async function deleteSeries(db: Pool, series_id: number) {
  // DB first on purpose: if gunpla still uses this series, the FK blocks the
  // delete and we haven't touched Cloudinary yet
  const { rows } = await db.query(
    `DELETE FROM "series" WHERE series_id = $1 RETURNING ${SERIES_COLUMNS}`,
    [series_id],
  );
  const deleted = rows[0] ?? null;

  if (deleted?.series_images?.length) {
    await deleteImages(deleted.series_images).catch(console.error);
  }
  return deleted;
}