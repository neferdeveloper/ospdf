import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import Fastify from "fastify";
import { PLANS, TOOLS } from "@pdfly/shared";
import { loadEnv } from "./loadenv.js";

loadEnv();

const { env } = await import("./env.js");
const { fileRoutes } = await import("./files.js");
const { jobRoutes } = await import("./jobs.js");
const { accountRoutes } = await import("./routes/account.js");
const { extraRoutes } = await import("./extra-routes.js");
const { activityRoutes } = await import("./activity.js");
const { removeExpired } = await import("./cleanup.js");

const app = Fastify({ logger: true });

await app.register(cors, { origin: env.origin, credentials: true });
await app.register(cookie, { secret: env.sessionSecret });
await app.register(multipart, { limits: { fileSize: 600 * 1024 * 1024, files: 1 } });

app.removeContentTypeParser("application/json");
app.addContentTypeParser("application/json", { parseAs: "string" }, (_request, body, done) => {
  if (typeof body !== "string" || body.trim() === "") {
    done(null, {});
    return;
  }
  try {
    done(null, JSON.parse(body));
  } catch {
    done(new Error("Invalid JSON"), undefined);
  }
});

app.get("/health", async () => ({ ok: true, service: "pdfly-api" }));

app.get("/meta", async () => ({
  tools: TOOLS.map(({ id, name }) => ({ id, name })),
  plans: Object.values(PLANS).map(({ id, label }) => ({ id, label })),
}));

await app.register(accountRoutes);
await app.register(fileRoutes);
await app.register(jobRoutes);
await app.register(extraRoutes);
await app.register(activityRoutes);

const HOUR = 60 * 60 * 1000;
setInterval(() => void removeExpired().catch((error) => app.log.error(error)), HOUR);
void removeExpired();

app.setErrorHandler((error, _request, reply) => {
  app.log.error(error);
  reply.code(500).send({ error: "Something went wrong. Please try again." });
});

await app.listen({ port: env.port, host: "0.0.0.0" });
