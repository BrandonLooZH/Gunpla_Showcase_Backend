import { z } from "zod";

export const SeriesRegister = z.object({
  series_name: z.string().min(1).max(50),
  series_short_form: z.string().min(1).max(50),
  series_images: z.string().max(255).optional(),
});

export const SeriesUpdate = SeriesRegister.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "Provide at least one field to update" },
);

export const SeriesIdParams = z.object({
  series_id: z.coerce.number().int().positive(),
});

export type SeriesRegisterType = z.infer<typeof SeriesRegister>;
export type SeriesUpdateType = z.infer<typeof SeriesUpdate>;
