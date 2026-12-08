import type { FastifyReply, FastifyRequest } from "fastify";
import "@fastify/postgres";
import "@fastify/jwt";

// tell TypeScript what's inside the token
declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { user_id: number; role: string, name:string };
    user: { user_id: number; role: string };
  }
}

export async function authenticate(req: FastifyRequest) {
  await req.jwtVerify();
}

export async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  await req.jwtVerify();
  if (req.user.role !== "admin") {
    return reply.code(403).send({ error: "Admin only" });
  }
}
