import type { Pool } from "pg";
import type { SeriesRegisterType, SeriesUpdateType } from "./series.models.js";

export async function registerSeries(db: Pool, data: SeriesRegisterType) {
  const { rows } = await db.query(
    `INSERT INTO "series" (series_name, series_short_form, series_images)
     VALUES ($1, $2, $3)
     RETURNING series_id, series_name, series_short_form, series_image`,
    [data.series_name, data.series_short_form, data.series_images],
  );

  return rows[0];
}

export async function getAllSeries(db: Pool) {
  const { rows } = await db.query(
    `SELECT series_id, series_name, series_short_form, series_images FROM "series"`,
  );
  return rows;
}

export async function getSeriesById(db: Pool, series_id: number) {
  const { rows } = await db.query(
    `SELECT series_id, series_name, series_short_form, series_images FROM "series" WHERE series_id = $1`,
    [series_id],
  );
  return rows[0] ?? null;
}

export async function updateSeriesById(
  db: Pool,
  series_id: number,
  data: SeriesUpdateType,
) {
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

  if (data.series_images !== undefined) {
    values.push(data.series_images);
    fields.push(`series_images = $${values.length}`);
  }

  if (fields.length === 0) return null;

  values.push(series_id);
  const { rows } = await db.query(
    `UPDATE "series" SET ${fields.join(", ")} WHERE series_id = $${values.length} RETURNING series_id, series_name, series_short_form, series_images`,
    values,
  );
  return rows[0] ?? null;
}

export async function deleteSeries(db: Pool, series_id: number) {
  const { rows } = await db.query(
    `DELETE FROM "series" WHERE series_id = $1 RETURNING series_id, series_name, series_short_form, series_images`,
    [series_id],
  );
  return rows[0] ?? null;
}
