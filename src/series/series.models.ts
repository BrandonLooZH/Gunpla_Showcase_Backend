import { z } from "zod";

export const SeriesRegister = z.object({
  series_name: z.string().min(1).max(50),
  series_short_form: z.string().min(1).max(50),
});

export const SeriesUpdate = SeriesRegister.partial();

export const SeriesIdParams = z.object({
  series_id: z.coerce.number().int().positive(),
});

export type SeriesRegisterType = z.infer<typeof SeriesRegister>;
export type SeriesUpdateType = z.infer<typeof SeriesUpdate>;
