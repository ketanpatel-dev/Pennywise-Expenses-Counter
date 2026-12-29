import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/db";
import { AuthReq } from "../lib/auth";

export const categories = Router();
const body = z.object({
  name: z.string().trim().min(1, "Category name is required").max(40),
  type: z.enum(["INCOME", "EXPENSE"]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a valid colour").default("#8b5cf6"),
});
categories.get("/", async (req, res) => {
  res.json(await prisma.category.findMany({ where: { userId: (req as any).userId }, orderBy: [{ type: "asc" }, { name: "asc" }] }));
});
categories.post("/", async (req, res) => {
  const userId = (req as any).userId; const d = body.parse(req.body);
  if (await prisma.category.findFirst({ where: { userId, name: d.name, type: d.type } })) return res.status(409).json({ error: "You already have that category." });
  res.status(201).json(await prisma.category.create({ data: { ...d, userId } }));
});
categories.put("/:id", async (req, res) => {
  const userId = (req as any).userId; const d = body.pick({ name: true, color: true }).parse(req.body);
  const c = await prisma.category.findFirst({ where: { id: req.params.id, userId } });
  if (!c) return res.status(404).json({ error: "Category not found." });
  if (await prisma.category.findFirst({ where: { userId, name: d.name, type: c.type, NOT: { id: c.id } } })) return res.status(409).json({ error: "You already have that category." });
  res.json(await prisma.category.update({ where: { id: c.id }, data: d }));
});
categories.delete("/:id", async (req, res) => {
  const userId = (req as any).userId;
  const c = await prisma.category.findFirst({ where: { id: req.params.id, userId } });
  if (!c) return res.status(404).json({ error: "Category not found." });
  const used = await prisma.transaction.count({ where: { categoryId: c.id } });
  if (used) return res.status(409).json({ error: `This category is used by ${used} transaction(s). Re-categorise them first.` });
  await prisma.category.delete({ where: { id: c.id } });
  res.json({ ok: true });
});
