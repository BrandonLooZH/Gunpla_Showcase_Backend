import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { authenticate } from "../shared/auth.js";
import {
  GunplaCreate,
  GunplaUpdate,
  GunplaIdParams,
} from "./gunpla.models.js";
import {
  createGunpla,
  getAllGunpla,
  getGunplaById,
  updateGunpla,
  deleteGunpla,
} from "./gunpla.services.js";

// turns known database errors into a { status, error } reply
function dbError(err: unknown): { status: number; error: string } | null {
  const e = err as { code?: string; constraint?: string };

  if (e.code === "23505") {
    return { status: 409, error: "Gunpla name already taken" };
  }
  if (e.code === "23503") {
    if (e.constraint === "gunpla_grade_id_fkey")
      return { status: 400, error: "Grade does not exist" };
    if (e.constraint === "gunpla_series_id_fkey")
      return { status: 400, error: "Series does not exist" };
    return { status: 400, error: "Referenced record does not exist" };
  }
  return null;
}

const gunplaRoutes: FastifyPluginAsyncZod = async (app) => {
  // POST /gunpla/register
  app.post(
    "/register",
    { onRequest: [authenticate], schema: { body: GunplaCreate } },
    async (req, reply) => {
      try {
        const gunpla = await createGunpla(
          app.pg.pool,
          req.user.user_id, // owner comes from the token
          req.body,
        );
        return reply.code(201).send(gunpla);
      } catch (err) {
        const known = dbError(err);
        if (known) return reply.code(known.status).send({ error: known.error });
        throw err;
      }
    },
  );

  // GET /gunpla/all
  app.get("/all", async (req, reply) => {
    return reply.send(await getAllGunpla(app.pg.pool));
  });

  // GET /gunpla/:gunpla_id
  app.get(
    "/:gunpla_id",
    { schema: { params: GunplaIdParams } },
    async (req, reply) => {
      const gunpla = await getGunplaById(app.pg.pool, req.params.gunpla_id);
      if (!gunpla) return reply.code(404).send({ error: "Gunpla not found" });
      return reply.send(gunpla);
    },
  );

  // PATCH /gunpla/:gunpla_id (owner or admin)
  app.patch(
    "/:gunpla_id",
    {
      onRequest: [authenticate],
      schema: { params: GunplaIdParams, body: GunplaUpdate },
    },
    async (req, reply) => {
      const { gunpla_id } = req.params;
      const { user_id: myId, role } = req.user;

      const existing = await getGunplaById(app.pg.pool, gunpla_id);
      if (!existing) return reply.code(404).send({ error: "Gunpla not found" });

      if (existing.owner_id !== myId && role !== "admin") {
        return reply
          .code(403)
          .send({ error: "You can only update your own gunpla" });
      }

      try {
        const gunpla = await updateGunpla(app.pg.pool, gunpla_id, req.body);
        return reply.send(gunpla);
      } catch (err) {
        const known = dbError(err);
        if (known) return reply.code(known.status).send({ error: known.error });
        throw err;
      }
    },
  );

  // DELETE /gunpla/:gunpla_id (owner or admin)
  app.delete(
    "/:gunpla_id",
    { onRequest: [authenticate], schema: { params: GunplaIdParams } },
    async (req, reply) => {
      const { gunpla_id } = req.params;
      const { user_id: myId, role } = req.user;

      const existing = await getGunplaById(app.pg.pool, gunpla_id);
      if (!existing) return reply.code(404).send({ error: "Gunpla not found" });

      if (existing.owner_id !== myId && role !== "admin") {
        return reply
          .code(403)
          .send({ error: "You can only delete your own gunpla" });
      }

      await deleteGunpla(app.pg.pool, gunpla_id);
      return reply.code(204).send();
    },
  );
};

export default gunplaRoutes;