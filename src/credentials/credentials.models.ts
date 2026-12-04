import { z } from "zod";

const PasswordRule = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(64, "Password must be at most 64 characters")
  .regex(/[a-z]/, "Password needs a lowercase letter")
  .regex(/[A-Z]/, "Password needs an uppercase letter")
  .regex(/[0-9]/, "Password needs a number")
  .regex(/[^A-Za-z0-9]/, "Password needs a special character");

// incoming data (validated)
export const UserRegister = z.object({
  username: z.string().min(3),
  email: z.string().email(),
  password: PasswordRule,
});

export const UserLogin = z.object({
  email: z.string().email(),
  password: z.string(),
});

const UserUpdateFields = UserRegister.partial();

// for the admin route
export const UserUpdateById = UserUpdateFields.extend({
  user_id: z.number().int().positive().optional(),
}).refine((data) => Object.keys(data).some((key) => key !== "user_id"), {
  message: "Provide at least one field to update",
});

export const UserDelete = z.object({
  user_id: z.number().int().positive().optional(),
});

// outgoing data (never includes the password)
export const UserPublic = z.object({
  user_id: z.number(),
  username: z.string(),
  email: z.string().email(),
  role: z.string(),
});

// types generated from the schemas
export type UserRegisterType = z.infer<typeof UserRegister>;
export type UserLoginType = z.infer<typeof UserLogin>;
export type UserUpdateType = Omit<z.infer<typeof UserUpdateById>, "user_id">;
export type UserDeleteType = z.infer<typeof UserDelete>;
export type UserPublicType = z.infer<typeof UserPublic>;

// database row shape
export type User = {
  user_id: number;
  username: string;
  password: string;
  email: string;
  role: string;
};


