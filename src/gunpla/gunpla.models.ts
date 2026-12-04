import { z } from "zod";

export const GunplaCreate = z.object({
  gunpla_series_id: z.coerce.number().int().positive(),
  gunpla_name: z.string().trim().min(1),
  gunpla_grade: z.coerce.number().int().positive(),
});

export const GunplaUpdate = GunplaCreate.partial();

export const GunplaIdParams = z.object({
  gunpla_id: z.coerce.number().int().positive(),
});

export type GunplaCreateType = z.infer<typeof GunplaCreate>;
export type GunplaUpdateType = z.infer<typeof GunplaUpdate>;
