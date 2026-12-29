import { prisma } from "./db";
const EXPENSE = [["Food & Dining","#f97316"],["Transport","#3b82f6"],["Shopping","#ec4899"],["Bills & Utilities","#eab308"],["Rent","#8b5cf6"],["Health","#10b981"],["Entertainment","#a855f7"],["Education","#06b6d4"],["Travel","#14b8a6"],["Other","#64748b"]];
const INCOME = [["Salary","#22c55e"],["Freelance","#06b6d4"],["Investments","#6366f1"],["Gift","#f43f5e"],["Other","#64748b"]];
export async function seedUserDefaults(userId: string) {
  await prisma.userSettings.create({ data: { userId } });
  await prisma.category.createMany({
    data: [...EXPENSE.map(([name, color]) => ({ userId, name, color, type: "EXPENSE" })),
           ...INCOME.map(([name, color]) => ({ userId, name, color, type: "INCOME" }))],
  });
}
