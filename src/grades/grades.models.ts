import { z } from "zod";

export const GradeRegister = z.object({
  grade_name: z.string().min(1).max(50),
  grade_image: z.string().max(255).optional(),
});

export const GradeUpdate = GradeRegister.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "Provide at least one field to update" },
);

export const GradeIdParams = z.object({
  grade_id: z.coerce.number().int().positive(),
});

export type GradeRegisterType = z.infer<typeof GradeRegister>;
export type GradeUpdateType = z.infer<typeof GradeUpdate>;
