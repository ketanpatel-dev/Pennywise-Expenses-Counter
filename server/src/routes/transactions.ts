import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/db";
import { AuthReq } from "../lib/auth";
import { toMinor, isRealDate } from "../lib/money";

export const transactions = Router();
const METHODS = ["Cash", "UPI", "Credit Card", "Debit Card", "Net Banking", "Wallet", "Other"] as const;

const body = z.object({
  type: z.enum(["INCOME", "EXPENSE"], { message: "Type must be Income or Expense" }),
  amount: z.union([z.string(), z.number()]).transform((v, ctx) => {
    try { const m = toMinor(v); if (m <= 0) throw 0; return m; }
    catch { ctx.addIssue({ code: "custom", message: "Amount must be greater than 0 (max 2 decimals)" }); return z.NEVER; }
  }),
  categoryId: z.string().min(1, "Category is required"),
  description: z.string().trim().min(1, "Description is required").max(200),
  date: z.string().refine(isRealDate, "Enter a valid date (YYYY-MM-DD)"),
  paymentMethod: z.enum(METHODS, { message: "Choose a payment method" }),
});

async function checkCategory(userId: string, categoryId: string, type: string) {
  const c = await prisma.category.findFirst({ where: { id: categoryId, userId } });
  if (!c) return "That category doesn't exist.";
  if (c.type !== type) return `That category is for ${c.type.toLowerCase()} transactions.`;
  return null;
}
const out = (t: any) => ({ ...t, category: t.category ? { id: t.category.id, name: t.category.name, color: t.category.color } : undefined, createdAt: undefined, updatedAt: undefined });

transactions.get("/", async (req, res) => {
  const userId = (req as any).userId;
  const q = z.object({
    search: z.string().optional(), type: z.enum(["INCOME", "EXPENSE"]).optional(), categoryId: z.string().optional(),
    paymentMethod: z.string().optional(), from: z.string().optional(), to: z.string().optional(),
    page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20),
  }).parse(req.query);
  const where: any = { userId };
  if (q.type) where.type = q.type;
  if (q.categoryId) where.categoryId = q.categoryId;
  if (q.paymentMethod) where.paymentMethod = q.paymentMethod;
  if (q.from || q.to) where.date = { ...(q.from && { gte: q.from }), ...(q.to && { lte: q.to }) };
  if (q.search) where.description = { contains: q.search };
  const [total, items] = await Promise.all([
    prisma.transaction.count({ where }),
    prisma.transaction.findMany({ where, include: { category: true }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
  ]);
  res.json({ items: items.map(out), total, page: q.page, pageSize: q.pageSize });
});

transactions.post("/", async (req, res) => {
  const userId = (req as any).userId;
  const d = body.parse(req.body);
  const err = await checkCategory(userId, d.categoryId, d.type);
  if (err) return res.status(400).json({ error: err });
  const t = await prisma.transaction.create({ data: { ...d, userId }, include: { category: true } });
  res.status(201).json(out(t));
});

transactions.put("/:id", async (req, res) => {
  const userId = (req as any).userId;
  const existing = await prisma.transaction.findFirst({ where: { id: req.params.id, userId } });
  if (!existing) return res.status(404).json({ error: "Transaction not found." });
  const d = body.parse(req.body);
  const err = await checkCategory(userId, d.categoryId, d.type);
  if (err) return res.status(400).json({ error: err });
  const t = await prisma.transaction.update({ where: { id: existing.id }, data: d, include: { category: true } });
  res.json(out(t));
});

transactions.delete("/:id", async (req, res) => {
  const userId = (req as any).userId;
  const r = await prisma.transaction.deleteMany({ where: { id: req.params.id, userId } });
  if (!r.count) return res.status(404).json({ error: "Transaction not found." });
  res.json({ ok: true });
});
