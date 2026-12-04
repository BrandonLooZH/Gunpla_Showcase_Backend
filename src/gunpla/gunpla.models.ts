import { z } from "zod";

export const GunplaCreate = z.object({
  gunpla_series_id: z.number().int().positive(),
  gunpla_name: z.string().min(1).max(100),
  gunpla_grade: z.number().int().positive(),
  gunpla_images: z.array(z.string().url()).optional(),
});

export const GunplaUpdate = GunplaCreate.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "Provide at least one field to update" },
);

export const GunplaIdParams = z.object({
  gunpla_id: z.coerce.number().int().positive(),
});

export type GunplaCreateType = z.infer<typeof GunplaCreate>;
export type GunplaUpdateType = z.infer<typeof GunplaUpdate>;