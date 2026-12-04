import { z } from "zod";

export const GradeRegister = z.object({
  grade_name: z.string().min(1).max(50),
});

export const GradeUpdate = GradeRegister.partial();

export const GradeIdParams = z.object({
  grade_id: z.coerce.number().int().positive(),
});

export type GradeRegisterType = z.infer<typeof GradeRegister>;
export type GradeUpdateType = z.infer<typeof GradeUpdate>;
