import type { Pool } from "pg";
import argon2 from "argon2";
import type {
  UserRegisterType,
  UserLoginType,
  UserUpdateType,
} from "./credentials.models.js";

export async function registerUser(db: Pool, data: UserRegisterType) {
  const hash = await argon2.hash(data.password);

  const { rows } = await db.query(
    `INSERT INTO "users" (username, email, password)
     VALUES ($1, $2, $3)
     RETURNING user_id, username, email`,
    [data.username, data.email, hash],
  );

  return rows[0]; // no password in here
}

export async function loginUser(db: Pool, data: UserLoginType) {
  const { rows } = await db.query(
    'SELECT user_id, username, email, password, role FROM "users" WHERE email = $1',
    [data.email],
  );

  const user = rows[0];
  if (!user) return null; // no such email

  const ok = await argon2.verify(user.password, data.password);
  if (!ok) return null; // wrong password

  // return the user without the password hash
  return {
    user_id: user.user_id,
    username: user.username,
    email: user.email,
    role: user.role,
  };
}

export async function updateUser(
  db: Pool,
  user_id: number,
  data: UserUpdateType,
) {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (data.username !== undefined) {
    values.push(data.username);
    fields.push(`username = $${values.length}`);
  }
  if (data.email !== undefined) {
    values.push(data.email);
    fields.push(`email = $${values.length}`);
  }
  if (data.password !== undefined) {
    values.push(await argon2.hash(data.password)); // hash before saving
    fields.push(`password = $${values.length}`);
  }

  if (fields.length === 0) return null; // nothing to change

  values.push(user_id); // the last placeholder is the id
  const { rows } = await db.query(
    `UPDATE "users"
     SET ${fields.join(", ")}
     WHERE user_id = $${values.length}
     RETURNING user_id, username, email`,
    values,
  );

  return rows[0] ?? null; // null if no user has that id
}

export async function deleteUser(db: Pool, user_id: number) {
  const { rows } = await db.query(
    `DELETE FROM "users" WHERE user_id = $1 RETURNING user_id`,
    [user_id],
  );

  return rows[0] ?? null;
}
