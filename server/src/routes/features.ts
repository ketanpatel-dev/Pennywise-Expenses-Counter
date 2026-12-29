import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/db";
import { isRealDate, toMinor, todayStr } from "../lib/money";

export const features = Router();

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const amountSchema = z.union([z.string(), z.number()]).transform((value, ctx) => {
  try {
    const amount = toMinor(value);
    if (amount <= 0) throw new Error();
    return amount;
  } catch {
    ctx.addIssue({ code: "custom", message: "Amount must be greater than 0 (max 2 decimals)" });
    return z.NEVER;
  }
});
const methods = ["Cash", "UPI", "Credit Card", "Debit Card", "Net Banking", "Wallet", "Other"] as const;
const typeSchema = z.enum(["INCOME", "EXPENSE"]);

function monthRange(month: string) {
  const [year, value] = month.split("-").map(Number);
  return { from: `${month}-01`, to: `${year}-${String(value).padStart(2, "0")}-${String(new Date(year, value, 0).getDate()).padStart(2, "0")}` };
}

function advanceDate(date: string, frequency: string) {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day));
  if (frequency === "WEEKLY") next.setUTCDate(next.getUTCDate() + 7);
  if (frequency === "MONTHLY") {
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + 1);
    next.setUTCDate(Math.min(day, new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate()));
  }
  if (frequency === "YEARLY") {
    next.setUTCFullYear(year + 1);
    if (next.getUTCMonth() !== month - 1) next.setUTCDate(0);
  }
  return next.toISOString().slice(0, 10);
}

async function notifyBudgetThresholds(userId: string, month: string, categories: { categoryId: string; name: string; limit: number }[], spent: Map<string, number>) {
  const alerts = categories.flatMap((category) => {
    const percent = Math.round(((spent.get(category.categoryId) ?? 0) / category.limit) * 1000) / 10;
    const threshold = percent >= 100 ? 100 : percent >= 90 ? 90 : percent >= 70 ? 70 : null;
    return threshold ? [{ ...category, percent, threshold }] : [];
  });
  await Promise.all(alerts.map((item) =>
    prisma.notification.upsert({
      where: { userId_dedupeKey: { userId, dedupeKey: `budget:${month}:${item.categoryId}:${item.threshold}` } },
      create: { userId, dedupeKey: `budget:${month}:${item.categoryId}:${item.threshold}`, type: "BUDGET", title: "Budget check-in", message: `${item.name} is at ${item.percent}% of its monthly limit.` },
      update: {},
    }),
  ));
}

features.get("/analytics", async (req, res) => {
  const userId = (req as any).userId as string;
  const month = monthSchema.default(todayStr().slice(0, 7)).parse(req.query.month);
  const [year, monthNum] = month.split("-").map(Number);
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(year, monthNum - 6 + index, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  });
  const transactions = await prisma.transaction.findMany({
    where: { userId, date: { gte: `${months[0]}-01`, lte: `${month}-31` } },
    include: { category: true },
    orderBy: { date: "asc" },
  });
  const monthly = months.map((key) => {
    const items = transactions.filter((item) => item.date.startsWith(key));
    return {
      month: key,
      income: items.filter((item) => item.type === "INCOME").reduce((sum, item) => sum + item.amount, 0),
      expense: items.filter((item) => item.type === "EXPENSE").reduce((sum, item) => sum + item.amount, 0),
    };
  });
  const current = transactions.filter((item) => item.date.startsWith(month));
  const categories = new Map<string, { name: string; color: string; amount: number }>();
  for (const item of current.filter((entry) => entry.type === "EXPENSE")) {
    const category = categories.get(item.categoryId) ?? { name: item.category.name, color: item.category.color, amount: 0 };
    category.amount += item.amount;
    categories.set(item.categoryId, category);
  }
  const categorySpending = [...categories.values()].sort((a, b) => b.amount - a.amount);
  const currentExpense = monthly[monthly.length - 1].expense;
  const previousExpense = monthly[monthly.length - 2]?.expense ?? 0;
  const daysInPeriod = month === todayStr().slice(0, 7) ? Number(todayStr().slice(8, 10)) : new Date(year, monthNum, 0).getDate();
  const dailyAverage = Math.round(currentExpense / Math.max(1, daysInPeriod));

  const expenseDates = await prisma.transaction.findMany({
    where: { userId, type: "EXPENSE" },
    select: { date: true },
    orderBy: { date: "desc" },
  });
  const spentDays = new Set(expenseDates.map((item) => item.date));
  const today = new Date(`${todayStr()}T00:00:00Z`);
  let currentStreak = 0;
  if (expenseDates.length) {
    const mostRecentExpense = new Date(`${expenseDates[0].date}T00:00:00Z`);
    for (let cursor = new Date(today); cursor > mostRecentExpense; cursor.setUTCDate(cursor.getUTCDate() - 1)) currentStreak++;
  }
  let longestStreak = 0;
  let run = 0;
  if (expenseDates.length) {
    const firstExpense = new Date(`${expenseDates[expenseDates.length - 1].date}T00:00:00Z`);
    for (let cursor = new Date(firstExpense); cursor <= today; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
      if (spentDays.has(cursor.toISOString().slice(0, 10))) run = 0;
      else { run++; longestStreak = Math.max(longestStreak, run); }
    }
  }
  longestStreak = Math.max(longestStreak, currentStreak);

  const income = current.filter((item) => item.type === "INCOME").reduce((sum, item) => sum + item.amount, 0);
  const savings = income - currentExpense;
  const insights = categorySpending.length
    ? [`${categorySpending[0].name} is your highest spending category this month.`]
    : ["Add expense transactions to unlock category insights."];
  if (previousExpense > 0) {
    const change = Math.round(((currentExpense - previousExpense) / previousExpense) * 100);
    insights.push(change > 0 ? `Spending is up ${change}% compared with last month.` : change < 0 ? `Spending is down ${Math.abs(change)}% compared with last month.` : "Spending is unchanged from last month.");
  }
  if (income > 0) insights.push(savings >= 0 ? `You saved ${Math.round((savings / income) * 100)}% of this month's income.` : "Expenses are higher than income this month.");
  res.json({
    month,
    monthly,
    categorySpending,
    dailyAverage,
    topCategory: categorySpending[0] ?? null,
    savingsRate: income > 0 ? Math.round((savings / income) * 1000) / 10 : null,
    insights,
    noSpend: { currentStreak, longestStreak },
  });
});

features.post("/demo-data", async (req, res) => {
  const userId = (req as any).userId as string;
  const existing = await prisma.transaction.count({ where: { userId } });
  if (existing) return res.status(409).json({ error: "Sample data can only be loaded into an account with no transactions." });
  const categories = await prisma.category.findMany({ where: { userId } });
  const categoryIds = new Map(categories.map((category) => [`${category.type}:${category.name}`, category.id]));
  const samples = [
    { daysAgo: 2, type: "EXPENSE", category: "Food & Dining", amount: 125000, description: "Lunch with the team", paymentMethod: "UPI" },
    { daysAgo: 4, type: "EXPENSE", category: "Transport", amount: 48000, description: "Metro and cab rides", paymentMethod: "UPI" },
    { daysAgo: 6, type: "EXPENSE", category: "Bills & Utilities", amount: 245000, description: "Electricity and internet", paymentMethod: "Net Banking" },
    { daysAgo: 7, type: "INCOME", category: "Salary", amount: 8200000, description: "Monthly salary", paymentMethod: "Net Banking" },
    { daysAgo: 9, type: "EXPENSE", category: "Shopping", amount: 210000, description: "Home essentials", paymentMethod: "Credit Card" },
    { daysAgo: 11, type: "EXPENSE", category: "Food & Dining", amount: 76000, description: "Coffee and snacks", paymentMethod: "UPI" },
    { daysAgo: 13, type: "EXPENSE", category: "Entertainment", amount: 65000, description: "Movie night", paymentMethod: "Credit Card" },
    { daysAgo: 15, type: "INCOME", category: "Freelance", amount: 850000, description: "Design project", paymentMethod: "Net Banking" },
    { daysAgo: 16, type: "EXPENSE", category: "Rent", amount: 1800000, description: "Monthly rent", paymentMethod: "Net Banking" },
    { daysAgo: 21, type: "EXPENSE", category: "Food & Dining", amount: 110000, description: "Weekly groceries", paymentMethod: "Debit Card" },
    { daysAgo: 35, type: "INCOME", category: "Salary", amount: 8000000, description: "Monthly salary", paymentMethod: "Net Banking" },
    { daysAgo: 38, type: "EXPENSE", category: "Bills & Utilities", amount: 220000, description: "Electricity and internet", paymentMethod: "Net Banking" },
    { daysAgo: 43, type: "EXPENSE", category: "Rent", amount: 1800000, description: "Monthly rent", paymentMethod: "Net Banking" },
    { daysAgo: 47, type: "EXPENSE", category: "Food & Dining", amount: 320000, description: "Groceries and dining", paymentMethod: "Debit Card" },
    { daysAgo: 62, type: "INCOME", category: "Salary", amount: 7800000, description: "Monthly salary", paymentMethod: "Net Banking" },
    { daysAgo: 65, type: "EXPENSE", category: "Rent", amount: 1800000, description: "Monthly rent", paymentMethod: "Net Banking" },
    { daysAgo: 68, type: "EXPENSE", category: "Transport", amount: 52000, description: "Commute", paymentMethod: "UPI" },
  ] as const;
  const missingCategory = samples.find((sample) => !categoryIds.has(`${sample.type}:${sample.category}`));
  if (missingCategory) return res.status(400).json({ error: `Restore the default ${missingCategory.category} category before loading sample data.` });
  const transactionData = samples.map((sample) => {
    const categoryId = categoryIds.get(`${sample.type}:${sample.category}`)!;
    const date = new Date();
    date.setDate(date.getDate() - sample.daysAgo);
    const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return {
      userId, categoryId, type: sample.type, amount: sample.amount,
      description: `[Sample] ${sample.description}`, date: dateString, paymentMethod: sample.paymentMethod,
    };
  });
  const month = todayStr().slice(0, 7);
  const completed = await prisma.$transaction(async (tx) => {
    if (await tx.transaction.count({ where: { userId } })) return false;
    await tx.transaction.createMany({ data: transactionData });
    await tx.budget.upsert({
      where: { userId_month: { userId, month } },
      create: { userId, month, amount: 6000000 },
      update: {},
    });
    const foodCategoryId = categoryIds.get("EXPENSE:Food & Dining")!;
    const billsCategoryId = categoryIds.get("EXPENSE:Bills & Utilities")!;
    await Promise.all([
      tx.categoryBudget.upsert({
        where: { userId_categoryId_month: { userId, categoryId: foodCategoryId, month } },
        create: { userId, categoryId: foodCategoryId, month, limit: 350000 },
        update: {},
      }),
      tx.categoryBudget.upsert({
        where: { userId_categoryId_month: { userId, categoryId: billsCategoryId, month } },
        create: { userId, categoryId: billsCategoryId, month, limit: 300000 },
        update: {},
      }),
    ]);
    return true;
  });
  if (!completed) return res.status(409).json({ error: "Sample data can only be loaded into an account with no transactions." });
  res.status(201).json({ transactions: transactionData.length, label: "[Sample]" });
});

features.get("/budgets", async (req, res) => {
  const userId = (req as any).userId as string;
  const month = monthSchema.default(todayStr().slice(0, 7)).parse(req.query.month);
  const range = monthRange(month);
  const [budget, categoryBudgets, spent] = await Promise.all([
    prisma.budget.findUnique({ where: { userId_month: { userId, month } } }),
    prisma.categoryBudget.findMany({ where: { userId, month }, include: { category: true } }),
    prisma.transaction.groupBy({ by: ["categoryId"], where: { userId, type: "EXPENSE", date: { gte: range.from, lte: range.to } }, _sum: { amount: true } }),
  ]);
  const spentByCategory = new Map(spent.map((item) => [item.categoryId, item._sum.amount ?? 0]));
  await notifyBudgetThresholds(userId, month, categoryBudgets.map((item) => ({ categoryId: item.categoryId, name: item.category.name, limit: item.limit })), spentByCategory);
  const items = categoryBudgets.map((item) => {
    const amount = spentByCategory.get(item.categoryId) ?? 0;
    const percent = Math.round((amount / item.limit) * 1000) / 10;
    const threshold = percent >= 100 ? 100 : percent >= 90 ? 90 : percent >= 70 ? 70 : null;
    if (threshold) {
      return { id: item.id, categoryId: item.categoryId, category: item.category, limit: item.limit, spent: amount, remaining: item.limit - amount, percent, threshold };
    }
    return { id: item.id, categoryId: item.categoryId, category: item.category, limit: item.limit, spent: amount, remaining: item.limit - amount, percent, threshold: null };
  });
  res.json({ month, total: budget ? { amount: budget.amount, spent: spent.reduce((sum, item) => sum + (item._sum.amount ?? 0), 0) } : null, categories: items });
});

features.put("/budgets/category", async (req, res) => {
  const userId = (req as any).userId as string;
  const data = z.object({ categoryId: z.string().min(1), month: monthSchema, amount: amountSchema }).parse(req.body);
  const category = await prisma.category.findFirst({ where: { id: data.categoryId, userId, type: "EXPENSE" } });
  if (!category) return res.status(400).json({ error: "Choose one of your expense categories." });
  const result = await prisma.categoryBudget.upsert({
    where: { userId_categoryId_month: { userId, categoryId: data.categoryId, month: data.month } },
    create: { userId, categoryId: data.categoryId, month: data.month, limit: data.amount },
    update: { limit: data.amount },
  });
  res.json(result);
});

const goalBody = z.object({
  name: z.string().trim().min(1, "Goal name is required").max(80),
  targetAmount: amountSchema,
  deadline: z.string().refine((value) => !value || isRealDate(value), "Enter a valid deadline").optional().nullable().transform((value) => value || null),
});
features.get("/goals", async (req, res) => {
  res.json(await prisma.savingsGoal.findMany({ where: { userId: (req as any).userId }, orderBy: { createdAt: "desc" } }));
});
features.post("/goals", async (req, res) => {
  const userId = (req as any).userId as string;
  res.status(201).json(await prisma.savingsGoal.create({ data: { ...goalBody.parse(req.body), userId } }));
});
features.put("/goals/:id", async (req, res) => {
  const userId = (req as any).userId as string;
  const goal = await prisma.savingsGoal.findFirst({ where: { id: req.params.id, userId } });
  if (!goal) return res.status(404).json({ error: "Savings goal not found." });
  res.json(await prisma.savingsGoal.update({ where: { id: goal.id }, data: goalBody.parse(req.body) }));
});
features.delete("/goals/:id", async (req, res) => {
  const result = await prisma.savingsGoal.deleteMany({ where: { id: req.params.id, userId: (req as any).userId } });
  if (!result.count) return res.status(404).json({ error: "Savings goal not found." });
  res.json({ ok: true });
});
features.post("/goals/:id/contribution", async (req, res) => {
  const userId = (req as any).userId as string;
  const { amount, action } = z.object({ amount: amountSchema, action: z.enum(["ADD", "WITHDRAW"]) }).parse(req.body);
  const goal = await prisma.savingsGoal.findFirst({ where: { id: req.params.id, userId } });
  if (!goal) return res.status(404).json({ error: "Savings goal not found." });
  const currentAmount = goal.currentAmount + (action === "ADD" ? amount : -amount);
  if (currentAmount < 0) return res.status(400).json({ error: "You cannot withdraw more than the amount saved." });
  const completed = currentAmount >= goal.targetAmount;
  const updated = await prisma.savingsGoal.update({ where: { id: goal.id }, data: { currentAmount, completed } });
  if (completed && !goal.completed) {
    await prisma.notification.create({ data: { userId, type: "GOAL", title: "Goal reached!", message: `You reached your ${goal.name} savings goal.` } });
  }
  res.json(updated);
});

const recurringBody = z.object({
  type: typeSchema,
  amount: amountSchema,
  categoryId: z.string().min(1),
  description: z.string().trim().min(1).max(200),
  paymentMethod: z.enum(methods),
  frequency: z.enum(["WEEKLY", "MONTHLY", "YEARLY"]),
  nextDueDate: z.string().refine(isRealDate, "Enter a valid next due date"),
});
features.get("/recurring", async (req, res) => {
  res.json(await prisma.recurringTransaction.findMany({ where: { userId: (req as any).userId }, include: { category: true }, orderBy: { nextDueDate: "asc" } }));
});
features.post("/recurring", async (req, res) => {
  const userId = (req as any).userId as string;
  const data = recurringBody.parse(req.body);
  const category = await prisma.category.findFirst({ where: { id: data.categoryId, userId, type: data.type } });
  if (!category) return res.status(400).json({ error: "Choose a category matching the transaction type." });
  res.status(201).json(await prisma.recurringTransaction.create({ data: { ...data, userId }, include: { category: true } }));
});
features.put("/recurring/:id", async (req, res) => {
  const userId = (req as any).userId as string;
  const existing = await prisma.recurringTransaction.findFirst({ where: { id: req.params.id, userId } });
  if (!existing) return res.status(404).json({ error: "Recurring payment not found." });
  const data = recurringBody.parse(req.body);
  const category = await prisma.category.findFirst({ where: { id: data.categoryId, userId, type: data.type } });
  if (!category) return res.status(400).json({ error: "Choose a category matching the transaction type." });
  res.json(await prisma.recurringTransaction.update({ where: { id: existing.id }, data, include: { category: true } }));
});
features.delete("/recurring/:id", async (req, res) => {
  const result = await prisma.recurringTransaction.deleteMany({ where: { id: req.params.id, userId: (req as any).userId } });
  if (!result.count) return res.status(404).json({ error: "Recurring payment not found." });
  res.json({ ok: true });
});
features.post("/recurring/:id/complete", async (req, res) => {
  const userId = (req as any).userId as string;
  const recurring = await prisma.recurringTransaction.findFirst({ where: { id: req.params.id, userId, active: true }, include: { category: true } });
  if (!recurring) return res.status(404).json({ error: "Active recurring payment not found." });
  const result = await prisma.$transaction(async (tx) => {
    const transaction = await tx.transaction.create({
      data: { userId, categoryId: recurring.categoryId, type: recurring.type, amount: recurring.amount, description: recurring.description, date: recurring.nextDueDate, paymentMethod: recurring.paymentMethod, recurringId: recurring.id, recurringDue: recurring.nextDueDate },
    });
    const updated = await tx.recurringTransaction.update({ where: { id: recurring.id }, data: { nextDueDate: advanceDate(recurring.nextDueDate, recurring.frequency) }, include: { category: true } });
    return { transaction, recurring: updated };
  });
  res.status(201).json(result);
});

features.get("/calendar", async (req, res) => {
  const userId = (req as any).userId as string;
  const month = monthSchema.default(todayStr().slice(0, 7)).parse(req.query.month);
  const range = monthRange(month);
  const items = await prisma.transaction.findMany({ where: { userId, date: { gte: range.from, lte: range.to } }, include: { category: true }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] });
  const days = new Map<string, { income: number; expense: number; count: number }>();
  for (const item of items) {
    const day = days.get(item.date) ?? { income: 0, expense: 0, count: 0 };
    day[item.type === "INCOME" ? "income" : "expense"] += item.amount;
    day.count++;
    days.set(item.date, day);
  }
  res.json({ month, days: Object.fromEntries(days), transactions: items.map((item) => ({ id: item.id, date: item.date, type: item.type, amount: item.amount, description: item.description, category: { name: item.category.name, color: item.category.color } })) });
});

features.get("/reports", async (req, res) => {
  const userId = (req as any).userId as string;
  const period = z.string().regex(/^\d{4}(?:-(0[1-9]|1[0-2]))?$/).default(todayStr().slice(0, 7)).parse(req.query.period);
  const where = period.length === 4 ? { gte: `${period}-01`, lte: `${period}-12-31` } : { gte: `${period}-01`, lte: `${period}-31` };
  const items = await prisma.transaction.findMany({ where: { userId, date: where }, include: { category: true }, orderBy: { date: "desc" } });
  const groups = new Map<string, { category: string; type: string; total: number; count: number }>();
  for (const item of items) {
    const key = `${item.type}:${item.categoryId}`;
    const group = groups.get(key) ?? { category: item.category.name, type: item.type, total: 0, count: 0 };
    group.total += item.amount;
    group.count++;
    groups.set(key, group);
  }
  res.json({
    period,
    income: items.filter((item) => item.type === "INCOME").reduce((sum, item) => sum + item.amount, 0),
    expense: items.filter((item) => item.type === "EXPENSE").reduce((sum, item) => sum + item.amount, 0),
    categories: [...groups.values()].sort((a, b) => b.total - a.total),
    transactions: items.map((item) => ({ date: item.date, type: item.type, amount: item.amount, description: item.description, category: item.category.name, paymentMethod: item.paymentMethod })),
  });
});

features.get("/reports/export", async (req, res) => {
  const userId = (req as any).userId as string;
  const period = z.string().regex(/^\d{4}(?:-(0[1-9]|1[0-2]))?$/).default(todayStr().slice(0, 7)).parse(req.query.period);
  const date = period.length === 4 ? { gte: `${period}-01`, lte: `${period}-12-31` } : { gte: `${period}-01`, lte: `${period}-31` };
  const items = await prisma.transaction.findMany({ where: { userId, date }, include: { category: true }, orderBy: { date: "desc" } });
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const csv = ["Date,Type,Category,Description,Payment method,Amount", ...items.map((item) =>
    [item.date, item.type, item.category.name, item.description, item.paymentMethod, (item.amount / 100).toFixed(2)].map(escape).join(","),
  )].join("\r\n");
  res.type("text/csv").attachment(`pennywise-${period}.csv`).send(csv);
});

features.get("/notifications", async (req, res) => {
  const userId = (req as any).userId as string;
  const month = todayStr().slice(0, 7);
  const range = monthRange(month);
  const [categoryBudgets, spent] = await Promise.all([
    prisma.categoryBudget.findMany({ where: { userId, month }, include: { category: true } }),
    prisma.transaction.groupBy({ by: ["categoryId"], where: { userId, type: "EXPENSE", date: { gte: range.from, lte: range.to } }, _sum: { amount: true } }),
  ]);
  await notifyBudgetThresholds(userId, month, categoryBudgets.map((item) => ({ categoryId: item.categoryId, name: item.category.name, limit: item.limit })), new Map(spent.map((item) => [item.categoryId, item._sum.amount ?? 0])));
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  const due = await prisma.recurringTransaction.findMany({
    where: { userId, active: true, nextDueDate: { lte: nextWeek.toISOString().slice(0, 10) } },
  });
  await Promise.all(due.map((item) =>
    prisma.notification.upsert({
      where: { userId_dedupeKey: { userId, dedupeKey: `recurring:${item.id}:${item.nextDueDate}` } },
      create: { userId, dedupeKey: `recurring:${item.id}:${item.nextDueDate}`, type: "RECURRING", title: "Upcoming payment", message: `${item.description} is due on ${item.nextDueDate}.` },
      update: {},
    }),
  ));
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.notification.count({ where: { userId, read: false } }),
  ]);
  res.json({ items, unread });
});
features.patch("/notifications/read", async (req, res) => {
  const userId = (req as any).userId as string;
  const data = z.object({ id: z.string().optional(), all: z.boolean().optional() }).refine((value) => value.id || value.all, "Choose a notification or mark all as read").parse(req.body);
  const result = await prisma.notification.updateMany({ where: { userId, ...(data.id ? { id: data.id } : { read: false }) }, data: { read: true } });
  res.json({ updated: result.count });
});
