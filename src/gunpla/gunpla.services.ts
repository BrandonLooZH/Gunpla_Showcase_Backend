import type { Pool } from "pg";
import type { GunplaCreateType, GunplaUpdateType } from "./gunpla.models.js";

const COLUMNS =
  "gunpla_id, gunpla_series_id, gunpla_name, owner_id, gunpla_grade, gunpla_images";

export async function createGunpla(
  db: Pool,
  owner_id: number,
  data: GunplaCreateType,
) {
  const { rows } = await db.query(
    `INSERT INTO "gunpla" (gunpla_series_id, gunpla_name, owner_id, gunpla_grade, gunpla_images)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${COLUMNS}`,
    [
      data.gunpla_series_id,
      data.gunpla_name,
      owner_id,
      data.gunpla_grade,
      data.gunpla_images ?? [],
    ],
  );
  return rows[0];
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

export async function updateGunpla(
  db: Pool,
  gunpla_id: number,
  data: GunplaUpdateType,
) {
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
  if (data.gunpla_images !== undefined) {
    values.push(data.gunpla_images);
    fields.push(`gunpla_images = $${values.length}`);
  }

  if (fields.length === 0) return null;

  values.push(gunpla_id);
  const { rows } = await db.query(
    `UPDATE "gunpla" SET ${fields.join(", ")}
     WHERE gunpla_id = $${values.length}
     RETURNING ${COLUMNS}`,
    values,
  );
  return rows[0] ?? null;
}

export async function deleteGunpla(db: Pool, gunpla_id: number) {
  const { rows } = await db.query(
    `DELETE FROM "gunpla" WHERE gunpla_id = $1 RETURNING gunpla_id`,
    [gunpla_id],
  );
  return rows[0] ?? null;
}