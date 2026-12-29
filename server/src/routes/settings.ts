import { Router } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/db";
import { AuthReq } from "../lib/auth";

export const settings = Router();
settings.put("/", async (req, res) => {
  const userId = (req as any).userId;
  const d = z.object({
    currency: z.enum(["INR", "USD", "EUR", "GBP"]).optional(), theme: z.enum(["dark", "light"]).optional(),
    name: z.string().trim().min(1, "Name is required").max(60).optional(),
  }).parse(req.body);
  const { name, ...rest } = d;
  if (name) await prisma.user.update({ where: { id: userId }, data: { name } });
  const s = await prisma.userSettings.update({ where: { userId }, data: rest });
  res.json(s);
});
settings.put("/password", async (req, res) => {
  const userId = (req as any).userId;
  const d = z.object({ current: z.string().min(1, "Enter your current password"), next: z.string().min(8, "New password must be at least 8 characters").regex(/[A-Za-z]/, "Needs a letter").regex(/\d/, "Needs a number") }).parse(req.body);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await bcrypt.compare(d.current, u.passwordHash))) return res.status(400).json({ error: "Current password is incorrect." });
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(d.next, 12) } });
  res.json({ ok: true });
});
