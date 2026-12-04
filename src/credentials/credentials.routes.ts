import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { authenticate, requireAdmin } from "../shared/auth.js";
import {
  registerUser,
  loginUser,
  updateUser,
  deleteUser,
} from "./credentials.services.js";
import {
  UserRegister,
  UserLogin,
  UserIdParams,
  UserUpdate,
} from "./credentials.models.js";

function duplicateMessage(err: unknown): string | null {
  const e = err as { code?: string; constraint?: string };
  if (e.code !== "23505") return null;
  if (e.constraint === "users_username_unique") return "Username already taken";
  if (e.constraint === "users_email_unique") return "Email already registered";
  return "Username or email already exists";
}

const credentialsRoutes: FastifyPluginAsyncZod = async (app) => {
  // POST /credentials/register
  app.post(
    "/register",
    { schema: { body: UserRegister } },
    async (req, reply) => {
      try {
        const user = await registerUser(app.pg.pool, req.body);
        return reply.code(201).send(user);
      } catch (err) {
        const message = duplicateMessage(err);
        if (message) {
          return reply.code(409).send({ error: message });
        }
        throw err;
      }
    },
  );

  // POST /credentials/login
  app.post("/login", { schema: { body: UserLogin } }, async (req, reply) => {
    const user = await loginUser(app.pg.pool, req.body);

    if (!user) {
      return reply.code(401).send({ error: "Invalid email or password" });
    }

    const token = app.jwt.sign(
      { user_id: user.user_id, role: user.role },
      { expiresIn: "1h" },
    );
    return reply.send({ user, token });
  });

  // PATCH /credentials/me (update your own account)
  app.patch(
    "/me",
    { onRequest: [authenticate], schema: { body: UserUpdate } },
    async (req, reply) => {
      try {
        const user = await updateUser(app.pg.pool, req.user.user_id, req.body);
        if (!user) return reply.code(404).send({ error: "User not found" });
        return reply.send(user);
      } catch (err) {
        const message = duplicateMessage(err);
        if (message) return reply.code(409).send({ error: message });
        throw err;
      }
    },
  );

  // PATCH /credentials/:user_id (own account, or any account if admin)
  app.patch(
    "/:user_id",
    {
      onRequest: [authenticate],
      schema: { params: UserIdParams, body: UserUpdate },
    },
    async (req, reply) => {
      const { user_id: targetId } = req.params;
      const { user_id: myId, role } = req.user;

      if (targetId !== myId && role !== "admin") {
        return reply
          .code(403)
          .send({ error: "You can only update your own account" });
      }

      try {
        const user = await updateUser(app.pg.pool, targetId, req.body);
        if (!user) return reply.code(404).send({ error: "User not found" });
        return reply.send(user);
      } catch (err) {
        const message = duplicateMessage(err);
        if (message) return reply.code(409).send({ error: message });
        throw err;
      }
    },
  );

  // DELETE /credentials/:user_id
  app.delete(
    "/:user_id",
    { onRequest: [authenticate], schema: { params: UserIdParams } },
    async (req, reply) => {
      const { user_id: targetId } = req.params;
      const { user_id: myId, role } = req.user;

      if (targetId !== myId && role !== "admin") {
        return reply
          .code(403)
          .send({ error: "You can only delete your own account" });
      }

      const deleted = await deleteUser(app.pg.pool, targetId);
      if (!deleted) return reply.code(404).send({ error: "User not found" });

      return reply.code(204).send();
    },
  );

  // DELETE /credentials/me
  app.delete("/me", { onRequest: [authenticate] }, async (req, reply) => {
    const deleted = await deleteUser(app.pg.pool, req.user.user_id);
    if (!deleted) return reply.code(404).send({ error: "User not found" });
    return reply.code(204).send();
  });
};

export default credentialsRoutes;
