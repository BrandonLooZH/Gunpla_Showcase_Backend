import Fastify from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
  hasZodFastifySchemaValidationErrors,
} from "fastify-type-provider-zod";
import credentialsRoutes from "./credentials/credentials.routes.js";
import gradesRoutes from "./grades/grades.routes.js";
import seriesRoutes from "./series/series.routes.js";
import gunplaRoutes from "./gunpla/gunpla.routes.js";

import postgres from "@fastify/postgres";
import fastifyJwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import cors from "@fastify/cors";

const app = Fastify({ logger: true }).withTypeProvider<ZodTypeProvider>();

await app.register(postgres, {
  connectionString: process.env.DATABASE_URL,
});
await app.register(fastifyJwt, { secret: process.env.JWT_SECRET! });
await app.register(multipart, {
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
});

await app.register(cors, {
  origin: "http://localhost:4200",
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
});

// these must come BEFORE app.register(...)
app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);

app.setErrorHandler((err, req, reply) => {
  if (hasZodFastifySchemaValidationErrors(err)) {
    return reply.code(400).send({
      error: "Validation failed",
      issues: err.validation.map((v) => ({
        field: v.instancePath.replace("/", ""),
        message: v.message,
      })),
    });
  }
  throw err; // anything else uses Fastify's default handling
});

app.get("/health", async () => {
  const { rows } = await app.pg.query("SELECT 1 AS ok");
  return { status: "ok", db: rows[0].ok === 1 };
});

await app.register(credentialsRoutes, { prefix: "/credentials" });
await app.register(gradesRoutes, { prefix: "/grades" });
await app.register(seriesRoutes, { prefix: "/series" });
await app.register(gunplaRoutes, { prefix: "/gunpla" });
try {
  await app.listen({ port: Number(process.env.PORT) || 3000, host: "0.0.0.0" });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
