import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/db";
import { AuthReq } from "../lib/auth";
import { todayStr } from "../lib/money";

export const dashboard = Router();

dashboard.get("/", async (req, res) => {
  const userId = (req as any).userId;
  const month = z.string().regex(/^\d{4}-\d{2}$/).default(todayStr().slice(0, 7)).parse(req.query.month);
  const [all, monthTx, recent, budget] = await Promise.all([
    prisma.transaction.groupBy({ by: ["type"], where: { userId }, _sum: { amount: true } }),
    prisma.transaction.findMany({ where: { userId, date: { startsWith: month } }, include: { category: true } }),
    prisma.transaction.findMany({ where: { userId }, include: { category: true }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 6 }),
    prisma.budget.findUnique({ where: { userId_month: { userId, month } } }),
  ]);
  const sum = (t: string) => all.find((a) => a.type === t)?._sum.amount ?? 0;
  const totalIncome = sum("INCOME"), totalExpense = sum("EXPENSE");
  const monthIncome = monthTx.filter((t) => t.type === "INCOME").reduce((a, t) => a + t.amount, 0);
  const monthExpense = monthTx.filter((t) => t.type === "EXPENSE").reduce((a, t) => a + t.amount, 0);
  const monthlySavings = monthIncome - monthExpense;
  const savingsRate = monthIncome > 0 ? Math.round((monthlySavings / monthIncome) * 1000) / 10 : null;

  const byCat = new Map<string, { name: string; color: string; amount: number }>();
  for (const t of monthTx.filter((t) => t.type === "EXPENSE")) {
    const c = byCat.get(t.categoryId) ?? { name: t.category.name, color: t.category.color, amount: 0 };
    c.amount += t.amount; byCat.set(t.categoryId, c);
  }
  const top = [...byCat.values()].sort((a, b) => b.amount - a.amount)[0] ?? null;

  res.json({
    month,
    totalBalance: totalIncome - totalExpense, totalIncome, totalExpense,
    monthIncome, monthExpense, monthlySavings, savingsRate,
    topCategory: top,
    budget: budget ? { amount: budget.amount, spent: monthExpense, remaining: budget.amount - monthExpense, percent: Math.round((monthExpense / budget.amount) * 1000) / 10 } : null,
    recent: recent.map((t) => ({ id: t.id, type: t.type, amount: t.amount, description: t.description, date: t.date, paymentMethod: t.paymentMethod, category: { id: t.category.id, name: t.category.name, color: t.category.color } })),
  });
});

const budgetBody = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, "Month must be YYYY-MM"),
  amount: z.coerce.number().positive("Budget must be greater than 0").max(99999999).transform((n) => Math.round(n * 100)),
});
dashboard.put("/budget", async (req, res) => {
  const userId = (req as any).userId; const d = budgetBody.parse(req.body);
  const b = await prisma.budget.upsert({ where: { userId_month: { userId, month: d.month } }, create: { userId, ...d }, update: { amount: d.amount } });
  res.json(b);
});
