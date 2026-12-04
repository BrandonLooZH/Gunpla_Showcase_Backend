import type { Pool } from "pg";
import type { GradeRegisterType, GradeUpdateType } from "./grades.models.js";

export async function registerGrade(db: Pool, data: GradeRegisterType) {
  const { rows } = await db.query(
    `INSERT INTO "grades" (grade_name, grade_image)
     VALUES ($1, $2)
     RETURNING grade_id, grade_name, grade_image`,
    [data.grade_name, data.grade_image],
  );

  return rows[0];
}

export async function getAllGrades(db: Pool) {
  const { rows } = await db.query(
    `SELECT grade_id, grade_name, grade_image FROM "grades"`,
  );
  return rows;
}

export async function getGradeById(db: Pool, grade_id: number) {
  const { rows } = await db.query(
    `SELECT grade_id, grade_name, grade_image FROM "grades" WHERE grade_id = $1`,
    [grade_id],
  );
  return rows[0] ?? null;
}

export async function updateGradeById(
  db: Pool,
  grade_id: number,
  data: GradeUpdateType,
) {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (data.grade_name !== undefined) {
    values.push(data.grade_name);
    fields.push(`grade_name = $${values.length}`);
  }

  if (data.grade_image !== undefined) {
    values.push(data.grade_image);
    fields.push(`grade_image = $${values.length}`);
  }

  if (fields.length === 0) {
    throw null; // No fields to update, throw an error or handle it as needed
  }

  values.push(grade_id);
  const { rows } = await db.query(
    `UPDATE "grades" SET ${fields.join(", ")} WHERE grade_id = $${values.length} RETURNING grade_id, grade_name, grade_image`,
    values,
  );
  return rows[0] ?? null;
}

export async function deleteGrade(db: Pool, grade_id: number) {
  const { rows } = await db.query(
    `DELETE FROM "grades" WHERE grade_id = $1 RETURNING grade_id, grade_name, grade_image`,
    [grade_id],
  );
  return rows[0] ?? null;
}
