import type { FastifyInstance } from "fastify";
import { checkPassword, currentUser, endSession, hashPassword, startSession } from "../auth.js";
import { prisma } from "../db.js";

interface Credentials {
  email?: string;
  name?: string;
  password?: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function accountRoutes(app: FastifyInstance): Promise<void> {
  app.post("/auth/register", async (request, reply) => {
    const { email, name, password } = request.body as Credentials;
    if (!name || name.trim().length < 2) return reply.code(400).send({ error: "Please tell us your name." });
    if (!email || !EMAIL.test(email)) return reply.code(400).send({ error: "Enter a valid email address." });
    if (!password || password.length < 8) {
      return reply.code(400).send({ error: "Use a password of at least 8 characters." });
    }

    const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (existing) return reply.code(409).send({ error: "An account with this email already exists." });

    const user = await prisma.user.create({
      data: { email: email.toLowerCase(), name: name.trim(), passwordHash: await hashPassword(password) },
    });
    await startSession(reply, user.id);
    reply.code(201);
    return { id: user.id, email: user.email, name: user.name, plan: user.plan };
  });

  app.post("/auth/login", async (request, reply) => {
    const { email, password } = request.body as Credentials;
    const user = email ? await prisma.user.findUnique({ where: { email: email.toLowerCase() } }) : null;
    if (!user || !password || !(await checkPassword(user.passwordHash, password))) {
      return reply.code(401).send({ error: "That email or password is not right." });
    }
    await startSession(reply, user.id);
    return { id: user.id, email: user.email, name: user.name, plan: user.plan };
  });

  app.post("/auth/logout", async (request, reply) => {
    await endSession(request, reply);
    return { ok: true };
  });

  app.get("/me", async (request) => {
    const user = await currentUser(request);
    return { user };
  });
}
