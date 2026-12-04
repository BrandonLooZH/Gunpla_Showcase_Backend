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

export const UserUpdate = UserRegister.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "Provide at least one field to update" },
);

export const UserIdParams = z.object({
  user_id: z.coerce.number().int().positive(),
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
export type UserUpdateType = z.infer<typeof UserUpdate>;
export type UserPublicType = z.infer<typeof UserPublic>;

// database row shape
export type User = {
  user_id: number;
  username: string;
  password: string;
  email: string;
  role: string;
};


