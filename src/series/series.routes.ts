import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { requireAdmin } from "../shared/auth.js";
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
  deleteSeries,
} from "./series.services.js";

function duplicateMessage(err: unknown): string | null {
  const e = err as { code?: string; constraint?: string };
  if (e.code !== "23505") return null;
  if (e.constraint === "series_name_unique") return "Series name already taken";
  return "Series name already exists";
}

const seriesRoutes: FastifyPluginAsyncZod = async (app) => {
  // POST /series/register
  app.post(
    "/register",
    { onRequest: [requireAdmin], schema: { body: SeriesRegister } },
    async (req, reply) => {
      try {
        const series = await registerSeries(app.pg.pool, req.body);
        return reply.code(201).send(series);
      } catch (err) {
        const message = duplicateMessage(err);
        if (message) {
          return reply.code(409).send({ error: message });
        }
        throw err;
      }
    },
  );

  // GET /series/all
  app.get("/all", async (req, reply) => {
    const series = await getAllSeries(app.pg.pool);
    return reply.send(series);
  });

  // GET /series/:series_id
  app.get(
    "/:series_id",
    { schema: { params: SeriesIdParams } },
    async (req, reply) => {
      const series = await getSeriesById(app.pg.pool, req.params.series_id);
      if (!series) return reply.code(404).send({ error: "Series not found" });
      return reply.send(series);
    },
  );

  // PATCH /series/:series_id
  app.patch(
    "/:series_id",
    {
      onRequest: [requireAdmin],
      schema: { params: SeriesIdParams, body: SeriesUpdate },
    },
    async (req, reply) => {
      try {
        const series = await updateSeriesById(
          app.pg.pool,
          req.params.series_id,
          req.body,
        );
        if (!series) return reply.code(404).send({ error: "Series not found" });
        return reply.send(series);
      } catch (err) {
        const message = duplicateMessage(err);
        if (message) return reply.code(409).send({ error: message });
        throw err;
      }
    },
  );

  // DELETE /series/
  app.delete(
    "/:series_id",
    { onRequest: [requireAdmin], schema: { params: SeriesIdParams } },
    async (req, reply) => {
      try {
        const deleted = await deleteSeries(app.pg.pool, req.params.series_id);
        if (!deleted)
          return reply.code(404).send({ error: "Series not found" });
        return reply.code(204).send();
      } catch (err) {
        if ((err as { code?: string }).code === "23503") {
          return reply
            .code(409)
            .send({
              error: "Series is still used by gunpla, so it can't be deleted",
            });
        }
        throw err;
      }
    },
  );
};
export default seriesRoutes;
