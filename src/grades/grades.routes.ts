import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { requireAdmin } from "../shared/auth.js";
import { readMultipart, toStreams } from "../shared/multipart.js";
import { GradeIdParams, GradeRegister, GradeUpdate } from "./grades.models.js";
import {
  registerGrade,
  getAllGrades,
  getGradeById,
  updateGradeById,
  deleteGrade,
  removeGradeImage
} from "./grades.services.js";

function duplicateMessage(err: unknown): string | null {
  const e = err as { code?: string; constraint?: string };
  if (e.code !== "23505") return null;
  if (e.constraint === "grade_name_unique") return "Grade name already taken";
  return "Grade name already exists";
}

const gradesRoutes: FastifyPluginAsyncZod = async (app) => {
  // POST /grades/register   (multipart: grade_name, file?)
  app.post("/register", { onRequest: [requireAdmin] }, async (req, reply) => {
    const { fields, files } = await readMultipart(req.parts());

    if (files.length > 1) {
      return reply
        .code(400)
        .send({ success: false, message: "Only one image is allowed" });
    }
    const parsed = GradeRegister.safeParse(fields);
    if (!parsed.success) {
      return reply.code(400).send({
        success: false,
        message: "Invalid input",
        issues: parsed.error.issues,
      });
    }

    try {
      const [file] = toStreams(files);
      const grade = await registerGrade(app.pg.pool, parsed.data, file);
      return reply.code(201).send({
        success: true,
        message: "Grade registered successfully",
        data: grade,
      });
    } catch (err) {
      const message = duplicateMessage(err);
      if (message) return reply.code(409).send({ success: false, message });
      throw err;
    }
  });

  // GET /grades/all
  app.get("/all", async (req, reply) => {
    const grades = await getAllGrades(app.pg.pool);
    return reply.send({
      success: true,
      message: "Grades retrieved successfully",
      data: grades,
    });
  });

  // GET /grades/:grade_id
  app.get(
    "/:grade_id",
    { schema: { params: GradeIdParams } },
    async (req, reply) => {
      const grade = await getGradeById(app.pg.pool, req.params.grade_id);
      if (!grade)
        return reply
          .code(404)
          .send({ success: false, message: "Grade not found" });
      return reply.send({
        success: true,
        message: "Grade retrieved successfully",
        data: grade,
      });
    },
  );

  // PATCH /grades/:grade_id   (multipart: grade_name?, file?)
  // A new file replaces the current image
  app.patch(
    "/:grade_id",
    { onRequest: [requireAdmin], schema: { params: GradeIdParams } },
    async (req, reply) => {
      const { fields, files } = await readMultipart(req.parts());

      if (files.length > 1) {
        return reply
          .code(400)
          .send({ success: false, message: "Only one image is allowed" });
      }
      const parsed = GradeUpdate.safeParse(fields);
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
        const [file] = toStreams(files);
        const grade = await updateGradeById(
          app.pg.pool,
          req.params.grade_id,
          parsed.data,
          file,
        );
        if (!grade)
          return reply
            .code(404)
            .send({ success: false, message: "Grade not found" });
        return reply.send({
          success: true,
          message: "Grade updated successfully",
          data: grade,
        });
      } catch (err) {
        const message = duplicateMessage(err);
        if (message) return reply.code(409).send({ success: false, message });
        throw err;
      }
    },
  );

  // DELETE /grades/:grade_id
  app.delete(
    "/:grade_id",
    { onRequest: [requireAdmin], schema: { params: GradeIdParams } },
    async (req, reply) => {
      try {
        const deleted = await deleteGrade(app.pg.pool, req.params.grade_id);
        if (!deleted)
          return reply
            .code(404)
            .send({ success: false, message: "Grade not found" });
        return reply.send({
          success: true,
          message: "Grade deleted successfully",
          data: null,
        });
      } catch (err) {
        if ((err as { code?: string }).code === "23503") {
          return reply.code(409).send({
            success: false,
            message: "Grade is still used by gunpla, so it can't be deleted",
          });
        }
        throw err;
      }
    },
  );

  // DELETE /grades/:grade_id/image   (admin only; clears the grade's image)
  app.delete(
    "/:grade_id/image",
    {
      onRequest: [requireAdmin],
      schema: { params: GradeIdParams }, // use whatever your other grade routes use
    },
    async (req, reply) => {
      // use the same admin guard as your other admin-only grade routes
      if (req.user.role !== "admin") {
        return reply.code(403).send({ success: false, message: "Admin only" });
      }

      const existing = await getGradeById(app.pg.pool, req.params.grade_id);
      if (!existing)
        return reply
          .code(404)
          .send({ success: false, message: "Grade not found" });

      const grade = await removeGradeImage(app.pg.pool, req.params.grade_id);
      if (!grade) {
        return reply
          .code(404)
          .send({ success: false, message: "Grade has no image" });
      }

      return reply.send({
        success: true,
        message: "Image removed successfully",
        data: grade,
      });
    },
  );
};
export default gradesRoutes;
