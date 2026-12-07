import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { requireAdmin } from "../shared/auth.js";
import { readMultipart, toStreams } from "../shared/multipart.js";
import {
  SeriesIdParams,
  SeriesRegister,
  SeriesUpdate,
} from "./series.models.js";
import {
  registerSeries,
  getAllSeries,
  getSeriesById,
  updateSeriesById,
  removeSeriesImage,
  deleteSeries,
} from "./series.services.js";

const ImageUrlQuery = z.object({ url: z.string().url() });

function duplicateMessage(err: unknown): string | null {
  const e = err as { code?: string; constraint?: string };
  if (e.code !== "23505") return null;
  if (e.constraint === "series_name_unique") return "Series name already taken";
  return "Series name already exists";
}

const seriesRoutes: FastifyPluginAsyncZod = async (app) => {
  // POST /series/register   (multipart: series_name, series_short_form, file?)
  app.post("/register", { onRequest: [requireAdmin] }, async (req, reply) => {
    const { fields, files } = await readMultipart(req.parts());

    const parsed = SeriesRegister.safeParse(fields);
    if (!parsed.success) {
      return reply.code(400).send({
        success: false,
        message: "Invalid input",
        issues: parsed.error.issues,
      });
    }

    try {
      const series = await registerSeries(
        app.pg.pool,
        parsed.data,
        toStreams(files),
      );
      return reply.code(201).send({
        success: true,
        message: "Series registered successfully",
        data: series,
      });
    } catch (err) {
      const message = duplicateMessage(err);
      if (message) return reply.code(409).send({ success: false, message });
      throw err;
    }
  });

  // GET /series/all
  app.get("/all", async (req, reply) => {
    const series = await getAllSeries(app.pg.pool);
    return reply.send({
      success: true,
      message: "Series retrieved successfully",
      data: series,
    });
  });

  // GET /series/:series_id
  app.get(
    "/:series_id",
    { schema: { params: SeriesIdParams } },
    async (req, reply) => {
      const series = await getSeriesById(app.pg.pool, req.params.series_id);
      if (!series)
        return reply
          .code(404)
          .send({ success: false, message: "Series not found" });
      return reply.send({
        success: true,
        message: "Series retrieved successfully",
        data: series,
      });
    },
  );

  // PATCH /series/:series_id   (multipart: any of the text fields, file?)
  // New files are appended to series_images
  app.patch(
    "/:series_id",
    { onRequest: [requireAdmin], schema: { params: SeriesIdParams } },
    async (req, reply) => {
      const { fields, files } = await readMultipart(req.parts());

      const parsed = SeriesUpdate.safeParse(fields);
      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Invalid input",
          issues: parsed.error.issues,
        });
      }
      if (Object.keys(parsed.data).length === 0 && files.length === 0) {
        return reply
          .code(400)
          .send({ success: false, message: "Nothing to update" });
      }

      try {
        const series = await updateSeriesById(
          app.pg.pool,
          req.params.series_id,
          parsed.data,
          toStreams(files),
        );
        if (!series)
          return reply
            .code(404)
            .send({ success: false, message: "Series not found" });
        return reply.send({
          success: true,
          message: "Series updated successfully",
          data: series,
        });
      } catch (err) {
        const message = duplicateMessage(err);
        if (message) return reply.code(409).send({ success: false, message });
        throw err;
      }
    },
  );

  // DELETE /series/:series_id/images?url=...   (remove one image)
  app.delete(
    "/:series_id/images",
    {
      onRequest: [requireAdmin],
      schema: { params: SeriesIdParams, querystring: ImageUrlQuery },
    },
    async (req, reply) => {
      const series = await removeSeriesImage(
        app.pg.pool,
        req.params.series_id,
        req.query.url,
      );
      if (!series) {
        return reply.code(404).send({
          success: false,
          message: "Image not found on this series",
        });
      }
      return reply.send({
        success: true,
        message: "Image removed successfully",
        data: series,
      });
    },
  );

  // DELETE /series/:series_id
  app.delete(
    "/:series_id",
    { onRequest: [requireAdmin], schema: { params: SeriesIdParams } },
    async (req, reply) => {
      try {
        const deleted = await deleteSeries(app.pg.pool, req.params.series_id);
        if (!deleted)
          return reply
            .code(404)
            .send({ success: false, message: "Series not found" });
        return reply.send({
          success: true,
          message: "Series deleted successfully",
          data: null,
        });
      } catch (err) {
        if ((err as { code?: string }).code === "23503") {
          return reply.code(409).send({
            success: false,
            message: "Series is still used by gunpla, so it can't be deleted",
          });
        }
        throw err;
      }
    },
  );
};
export default seriesRoutes;