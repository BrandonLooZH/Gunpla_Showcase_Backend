import type { Readable } from "node:stream";
import type { Pool } from "pg";
import type { GradeRegisterType, GradeUpdateType } from "./grades.models.js";
import { uploadImage, deleteImages } from "../shared/cloudinary.js";

const GRADE_FOLDER = "grades";
const GRADE_COLUMNS = "grade_id, grade_name, grade_image";

export async function registerGrade(
  db: Pool,
  data: GradeRegisterType,
  file?: Readable,
) {
  // 1. Cloudinary first
  const url = file ? await uploadImage(file, GRADE_FOLDER) : null;

  try {
    // 2. then the database
    const { rows } = await db.query(
      `INSERT INTO "grades" (grade_name, grade_image)
       VALUES ($1, $2)
       RETURNING ${GRADE_COLUMNS}`,
      [data.grade_name, url],
    );
    return rows[0];
  } catch (err) {
    if (url) await deleteImages([url]).catch(console.error); // no orphan image
    throw err;
  }
}

export async function getAllGrades(db: Pool) {
  const { rows } = await db.query(`SELECT ${GRADE_COLUMNS} FROM "grades"`);
  return rows;
}

export async function getGradeById(db: Pool, grade_id: number) {
  const { rows } = await db.query(
    `SELECT ${GRADE_COLUMNS} FROM "grades" WHERE grade_id = $1`,
    [grade_id],
  );
  return rows[0] ?? null;
}

// Updates the name and/or replaces the image
export async function updateGradeById(
  db: Pool,
  grade_id: number,
  data: GradeUpdateType,
  file?: Readable,
) {
  // don't upload anything for a grade that doesn't exist
  const existing = await getGradeById(db, grade_id);
  if (!existing) return null;

  const url = file ? await uploadImage(file, GRADE_FOLDER) : null;

  const fields: string[] = [];
  const values: unknown[] = [];

  if (data.grade_name !== undefined) {
    values.push(data.grade_name);
    fields.push(`grade_name = $${values.length}`);
  }
  if (url) {
    values.push(url);
    fields.push(`grade_image = $${values.length}`);
  }

  if (fields.length === 0) return existing; // nothing to change

  values.push(grade_id);
  try {
    const { rows } = await db.query(
      `UPDATE "grades" SET ${fields.join(", ")}
       WHERE grade_id = $${values.length}
       RETURNING ${GRADE_COLUMNS}`,
      values,
    );
    if (!rows[0]) {
      // row vanished between the check and the update
      if (url) await deleteImages([url]).catch(console.error);
      return null;
    }

    // DB succeeded, so now it's safe to remove the replaced image
    if (url && existing.grade_image) {
      await deleteImages([existing.grade_image]).catch(console.error);
    }
    return rows[0];
  } catch (err) {
    if (url) await deleteImages([url]).catch(console.error);
    throw err;
  }
}

export async function deleteGrade(db: Pool, grade_id: number) {
  // DB first on purpose: if gunpla still uses this grade, the FK blocks the
  // delete and Cloudinary hasn't been touched yet
  const { rows } = await db.query(
    `DELETE FROM "grades" WHERE grade_id = $1 RETURNING ${GRADE_COLUMNS}`,
    [grade_id],
  );
  const deleted = rows[0] ?? null;

  if (deleted?.grade_image) {
    await deleteImages([deleted.grade_image]).catch(console.error);
  }
  return deleted;
}

// Clears the grade's image: DB first, then Cloudinary (same order as the other deletes)
export async function removeGradeImage(db: Pool, grade_id: number) {
  // one statement: lock the row, remember the old URL, set the column to NULL
  const { rows } = await db.query(
    `UPDATE "grades" g
     SET grade_image = NULL
     FROM (
       SELECT grade_id, grade_image FROM "grades"
       WHERE grade_id = $1 FOR UPDATE
     ) old
     WHERE g.grade_id = old.grade_id AND old.grade_image IS NOT NULL
     RETURNING g.grade_id, g.grade_name, g.grade_image, old.grade_image AS old_image`,
    [grade_id],
  );
  if (!rows[0]) return null; // grade not found OR it has no image

  const { old_image, ...grade } = rows[0];
  await deleteImages([old_image]).catch(console.error);
  return grade;
}