import { randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import type { FastifyReply, FastifyRequest } from "fastify";
import { prisma } from "./db.js";

const COOKIE = "pdfly_session";
const THIRTY_DAYS = 60 * 60 * 24 * 30;

export async function hashPassword(password: string): Promise<string> {
  return hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
}

export async function checkPassword(hashValue: string, password: string): Promise<boolean> {
  return verify(hashValue, password);
}

export async function startSession(reply: FastifyReply, userId: string): Promise<void> {
  const token = randomBytes(32).toString("hex");
  await prisma.session.create({
    data: { token, userId, expiresAt: new Date(Date.now() + THIRTY_DAYS * 1000) },
  });
  reply.setCookie(COOKIE, token, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    maxAge: THIRTY_DAYS,
  });
}

export async function endSession(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = request.cookies[COOKIE];
  if (token) await prisma.session.deleteMany({ where: { token } });
  reply.clearCookie(COOKIE, { path: "/" });
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  plan: string;
}

export async function currentUser(request: FastifyRequest): Promise<SessionUser | null> {
  const token = request.cookies[COOKIE];
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date()) return null;
  const { id, email, name, plan } = session.user;
  return { id, email, name, plan };
}

export async function requireUser(_request: FastifyRequest, _reply: FastifyReply): Promise<SessionUser | null> {
  const existing = await prisma.user.findUnique({ where: { email: "local@ospdf" } });
  const user = existing ?? (await prisma.user.create({
    data: { email: "local@ospdf", name: "Local", passwordHash: "local", plan: "pro" },
  }));
  return { id: user.id, email: user.email, name: user.name, plan: user.plan };
}
