import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/db";
import { signToken, requireAuth, AuthReq } from "../lib/auth";
import { seedUserDefaults } from "../lib/defaults";

export const auth = Router();
const password = z.string().min(8, "Password must be at least 8 characters").regex(/[A-Za-z]/, "Password needs a letter").regex(/\d/, "Password needs a number");
const reg = z.object({ name: z.string().trim().min(1, "Name is required").max(60), email: z.string().trim().toLowerCase().email("Enter a valid email"), password });
const login = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email"), password: z.string().min(1, "Password is required") });

const publicUser = (u: { id: string; name: string; email: string }, s?: { currency: string; theme: string } | null) =>
  ({ id: u.id, name: u.name, email: u.email, currency: s?.currency ?? "INR", theme: s?.theme ?? "dark" });

auth.post("/register", async (req, res) => {
  const d = reg.parse(req.body);
  if (await prisma.user.findUnique({ where: { email: d.email } })) return res.status(409).json({ error: "An account with this email already exists." });
  const user = await prisma.user.create({ data: { name: d.name, email: d.email, passwordHash: await bcrypt.hash(d.password, 12) } });
  await seedUserDefaults(user.id);
  const s = await prisma.userSettings.findUnique({ where: { userId: user.id } });
  res.status(201).json({ token: signToken(user.id), user: publicUser(user, s) });
});

auth.post("/login", async (req, res) => {
  const d = login.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email: d.email } });
  if (!user || !(await bcrypt.compare(d.password, user.passwordHash))) return res.status(401).json({ error: "Incorrect email or password." });
  const s = await prisma.userSettings.findUnique({ where: { userId: user.id } });
  res.json({ token: signToken(user.id), user: publicUser(user, s) });
});

auth.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: (req as any).userId } });
  if (!user) return res.status(401).json({ error: "Account not found." });
  const s = await prisma.userSettings.findUnique({ where: { userId: user.id } });
  res.json({ user: publicUser(user, s) });
});
