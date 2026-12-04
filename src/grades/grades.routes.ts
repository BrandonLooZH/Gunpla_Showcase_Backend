import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { requireAdmin } from "../shared/auth.js";
import { GradeIdParams, GradeRegister, GradeUpdate } from "./grades.models.js";
import {
  registerGrade,
  getAllGrades,
  getGradeById,
  updateGradeById,
  deleteGrade,
} from "./grades.services.js";

function duplicateMessage(err: unknown): string | null {
  const e = err as { code?: string; constraint?: string };
  if (e.code !== "23505") return null;
  if (e.constraint === "grade_name_unique") return "Grade name already taken";
  return "Grade name already exists";
}

const gradesRoutes: FastifyPluginAsyncZod = async (app) => {
  // POST /grades/register
  app.post(
    "/register",
    { onRequest: [requireAdmin], schema: { body: GradeRegister } },
    async (req, reply) => {
      try {
        const grade = await registerGrade(app.pg.pool, req.body);
        return reply.code(201).send(grade);
      } catch (err) {
        const message = duplicateMessage(err);
        if (message) {
          return reply.code(409).send({ error: message });
        }
        throw err;
      }
    },
  );

  // GET /grades/all
  app.get("/all", async (req, reply) => {
    const grades = await getAllGrades(app.pg.pool);
    return reply.send(grades);
  });

  // GET /grades/:grade_id
  app.get(
    "/:grade_id",
    { schema: { params: GradeIdParams } },
    async (req, reply) => {
      const grade = await getGradeById(app.pg.pool, req.params.grade_id);
      if (!grade) return reply.code(404).send({ error: "Grade not found" });
      return reply.send(grade);
    },
  );

  // PATCH /grades/:grade_id
  app.patch(
    "/:grade_id",
    {
      onRequest: [requireAdmin],
      schema: { params: GradeIdParams, body: GradeUpdate },
    },
    async (req, reply) => {
      try {
        const grade = await updateGradeById(
          app.pg.pool,
          req.params.grade_id,
          req.body,
        );
        if (!grade) return reply.code(404).send({ error: "Grade not found" });
        return reply.send(grade);
      } catch (err) {
        const message = duplicateMessage(err);
        if (message) return reply.code(409).send({ error: message });
        throw err;
      }
    },
  );

  // DELETE /grades/
  app.delete(
    "/:grade_id",
    { onRequest: [requireAdmin], schema: { params: GradeIdParams } },
    async (req, reply) => {
      try {
        const deleted = await deleteGrade(app.pg.pool, req.params.grade_id);
        if (!deleted) return reply.code(404).send({ error: "Grade not found" });
        return reply.code(204).send();
      } catch (err) {
        if ((err as { code?: string }).code === "23503") {
          return reply
            .code(409)
            .send({
              error: "Grade is still used by gunpla, so it can't be deleted",
            });
        }
        throw err;
      }
    },
  );
};
export default gradesRoutes;
