import { z } from "zod";

const GunplaBase = z.object({
  gunpla_series_id: z.coerce.number().int().positive(),
  gunpla_name: z.string().trim().min(1),
  gunpla_grade: z.coerce.number().int().positive(),
  is_favorite: z.stringbool(),
});

export const GunplaCreate = GunplaBase.extend({
  is_favorite: z.stringbool().default(false),
});

export const GunplaUpdate = GunplaBase.partial();

export const GunplaIdParams = z.object({
  gunpla_id: z.coerce.number().int().positive(),
});

export type GunplaCreateType = z.infer<typeof GunplaCreate>;
export type GunplaUpdateType = z.infer<typeof GunplaUpdate>;
