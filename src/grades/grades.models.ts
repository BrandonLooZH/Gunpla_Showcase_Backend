import { z } from "zod";

export const GradeRegister = z.object({
  grade_name: z.string().min(1).max(50),
  grade_image: z.string().max(255).optional(),
});

const GradeFields = GradeRegister.partial();

export const GradeUpdateById = GradeFields.extend({
  grade_id: z.number().int().positive(),
}).refine((data) => Object.keys(data).some((key) => key !== "grade_id"), {
  message: "Provide at least one field to update",
});

export const GradeDelete = z.object({
  grade_id: z.number().int().positive(),
});

export const GradeIdParams = z.object({
  grade_id: z.coerce.number().int().positive(),
});

export type GradeRegisterType = z.infer<typeof GradeRegister>;
export type GradeUpdateType = Omit<z.infer<typeof GradeUpdateById>, "grade_id">
