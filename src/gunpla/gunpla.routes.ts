import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { authenticate } from "../shared/auth.js";
import { readMultipart, toStreams } from "../shared/multipart.js";
import { GunplaCreate, GunplaUpdate, GunplaIdParams } from "./gunpla.models.js";
import {
  createGunpla,
  getAllGunpla,
  getGunplaById,
  updateGunpla,
  removeGunplaImage,
  deleteGunpla,
} from "./gunpla.services.js";

const ImageUrlQuery = z.object({ url: z.string().url() });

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
  // POST /gunpla/register   (multipart: gunpla_series_id, gunpla_name, gunpla_grade, file(s)?)
  app.post("/register", { onRequest: [authenticate] }, async (req, reply) => {
    const { fields, files } = await readMultipart(req.parts());

    const parsed = GunplaCreate.safeParse(fields);
    if (!parsed.success) {
      return reply.code(400).send({
        success: false,
        message: "Invalid input",
        issues: parsed.error.issues,
      });
    }

    try {
      const gunpla = await createGunpla(
        app.pg.pool,
        req.user.user_id, // owner comes from the token
        parsed.data,
        toStreams(files),
      );
      return reply.code(201).send({
        success: true,
        message: "Gunpla registered successfully",
        data: gunpla,
      });
    } catch (err) {
      const known = dbError(err);
      if (known)
        return reply
          .code(known.status)
          .send({ success: false, message: known.error });
      throw err;
    }
  });

  // GET /gunpla/all
  app.get("/all", async (req, reply) => {
    const gunplas = await getAllGunpla(app.pg.pool);
    return reply.send({
      success: true,
      message: "Gunpla retrieved successfully",
      data: gunplas,
    });
  });

  // GET /gunpla/:gunpla_id
  app.get(
    "/:gunpla_id",
    { schema: { params: GunplaIdParams } },
    async (req, reply) => {
      const gunpla = await getGunplaById(app.pg.pool, req.params.gunpla_id);
      if (!gunpla)
        return reply
          .code(404)
          .send({ success: false, message: "Gunpla not found" });
      return reply.send({
        success: true,
        message: "Gunpla retrieved successfully",
        data: gunpla,
      });
    },
  );

  // PATCH /gunpla/:gunpla_id   (owner or admin; multipart: any text field, file(s)?)
  // New files are appended to gunpla_images
  app.patch(
    "/:gunpla_id",
    { onRequest: [authenticate], schema: { params: GunplaIdParams } },
    async (req, reply) => {
      const { gunpla_id } = req.params;
      const { user_id: myId, role } = req.user;

      // read the body first so the multipart stream is always consumed
      const { fields, files } = await readMultipart(req.parts());

      const existing = await getGunplaById(app.pg.pool, gunpla_id);
      if (!existing)
        return reply
          .code(404)
          .send({ success: false, message: "Gunpla not found" });

      if (existing.owner_id !== myId && role !== "admin") {
        return reply.code(403).send({
          success: false,
          message: "You can only update your own gunpla",
        });
      }

      const parsed = GunplaUpdate.safeParse(fields);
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
        const gunpla = await updateGunpla(
          app.pg.pool,
          gunpla_id,
          parsed.data,
          toStreams(files),
        );

        return reply.send({
          success: true,
          message: "Gunpla updated successfully",
          data: gunpla,
        });
      } catch (err) {
        const known = dbError(err);
        if (known)
          return reply
            .code(known.status)
            .send({ success: false, message: known.error });
        throw err;
      }
    },
  );

  // DELETE /gunpla/:gunpla_id/images?url=...   (owner or admin; remove one image)
  app.delete(
    "/:gunpla_id/images",
    {
      onRequest: [authenticate],
      schema: { params: GunplaIdParams, querystring: ImageUrlQuery },
    },
    async (req, reply) => {
      const { gunpla_id } = req.params;
      const { user_id: myId, role } = req.user;

      const existing = await getGunplaById(app.pg.pool, gunpla_id);
      if (!existing)
        return reply
          .code(404)
          .send({ success: false, message: "Gunpla not found" });

      if (existing.owner_id !== myId && role !== "admin") {
        return reply.code(403).send({
          success: false,
          message: "You can only edit your own gunpla",
        });
      }

      const gunpla = await removeGunplaImage(
        app.pg.pool,
        gunpla_id,
        req.query.url,
      );
      if (!gunpla) {
        return reply.code(404).send({
          success: false,
          message: "Image not found on this gunpla",
        });
      }
      return reply.send({
        success: true,
        message: "Image removed successfully",
        data: gunpla,
      });
    },
  );

  // DELETE /gunpla/:gunpla_id   (owner or admin)
  app.delete(
    "/:gunpla_id",
    { onRequest: [authenticate], schema: { params: GunplaIdParams } },
    async (req, reply) => {
      const { gunpla_id } = req.params;
      const { user_id: myId, role } = req.user;

      const existing = await getGunplaById(app.pg.pool, gunpla_id);
      if (!existing)
        return reply
          .code(404)
          .send({ success: false, message: "Gunpla not found" });

      if (existing.owner_id !== myId && role !== "admin") {
        return reply.code(403).send({
          success: false,
          message: "You can only delete your own gunpla",
        });
      }

      await deleteGunpla(app.pg.pool, gunpla_id);
      return reply.send({
        success: true,
        message: "Gunpla deleted successfully",
        data: null,
      });
    },
  );
};

export default gunplaRoutes;