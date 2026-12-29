// End-to-end API test. Uses a throwaway DB. Run: npm test
import fs from "node:fs";
const TEST_DB = "./test.db";
fs.rmSync(TEST_DB, { force: true });
process.env.DATABASE_URL = `file:${TEST_DB}`;
const { app } = await import("./index");
const { prisma } = await import("./lib/db");
const server = app.listen(0);
const base = `http://localhost:${(server.address() as any).port}/api`;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };
async function call(method: string, path: string, token?: string, body?: any) {
  const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json() as any };
}
const month = new Date().toISOString().slice(0, 7);
const day = (n: number) => `${month}-${String(n).padStart(2, "0")}`;

// ---- auth
let r = await call("POST", "/auth/register", undefined, { name: "Asha", email: "asha@test.com", password: "short" });
ok(r.status === 400, "weak password rejected");
r = await call("POST", "/auth/register", undefined, { name: "Asha", email: "not-an-email", password: "abcd1234" });
ok(r.status === 400, "invalid email rejected");
r = await call("POST", "/auth/register", undefined, { name: "Asha", email: "asha@test.com", password: "abcd1234" });
ok(r.status === 201 && !!r.data.token, "register works");
const A = r.data.token;
r = await call("POST", "/auth/register", undefined, { name: "Asha", email: "ASHA@test.com", password: "abcd1234" });
ok(r.status === 409, "duplicate email rejected (case-insensitive)");
r = await call("POST", "/auth/login", undefined, { email: "asha@test.com", password: "wrongpass1" });
ok(r.status === 401, "wrong password rejected");
r = await call("POST", "/auth/login", undefined, { email: "asha@test.com", password: "abcd1234" });
ok(r.status === 200 && !!r.data.token, "login works");
r = await call("GET", "/transactions");
ok(r.status === 401, "private API blocks anonymous requests");
r = await call("GET", "/transactions", "garbage.token.here");
ok(r.status === 401, "private API blocks bad token");

// ---- categories
r = await call("GET", "/categories", A);
const cats = r.data as any[];
ok(cats.length >= 15, "default categories created");
const food = cats.find((c) => c.name === "Food & Dining" && c.type === "EXPENSE").id;
const rent = cats.find((c) => c.name === "Rent").id;
const salary = cats.find((c) => c.name === "Salary").id;

// ---- transaction validation
const base_ = { type: "EXPENSE", amount: "250.50", categoryId: food, description: "Lunch", date: day(2), paymentMethod: "UPI" };
for (const [label, patch, code] of [
  ["zero amount", { amount: 0 }, 400], ["negative amount", { amount: -5 }, 400], ["3-decimal amount", { amount: "1.234" }, 400],
  ["empty description", { description: "  " }, 400], ["bad date", { date: "2026-02-31" }, 400], ["bad payment method", { paymentMethod: "Bitcoin" }, 400],
  ["unknown category", { categoryId: "nope" }, 400], ["category/type mismatch", { categoryId: salary }, 400],
] as const) {
  r = await call("POST", "/transactions", A, { ...base_, ...patch });
  ok(r.status === code, `rejects ${label}`);
}

// ---- CRUD + money exactness
r = await call("POST", "/transactions", A, base_);
ok(r.status === 201 && r.data.amount === 25050, "create expense stores 250.50 as 25050 paise");
const t1 = r.data.id;
await call("POST", "/transactions", A, { type: "INCOME", amount: "50000", categoryId: salary, description: "Salary", date: day(1), paymentMethod: "Net Banking" });
await call("POST", "/transactions", A, { ...base_, amount: "0.10", description: "Candy", date: day(3) });
await call("POST", "/transactions", A, { ...base_, amount: "0.20", categoryId: rent, description: "Tiny rent", date: day(3) });

r = await call("GET", "/dashboard", A);
const d = r.data;
ok(d.totalIncome === 5000000, "dashboard total income");
ok(d.totalExpense === 25050 + 10 + 20, "dashboard total expense is exact (no float drift)");
ok(d.totalBalance === d.totalIncome - d.totalExpense, "Total Balance = Income - Expenses");
ok(d.monthlySavings === d.monthIncome - d.monthExpense, "Monthly Savings = Income - Expenses");
ok(Math.abs(d.savingsRate - (d.monthlySavings / d.monthIncome) * 100) < 0.06, "Savings Rate formula");
ok(d.topCategory?.name === "Food & Dining", "highest spending category");
ok(d.recent.length === 4, "recent transactions listed");

r = await call("PUT", `/transactions/${t1}`, A, { ...base_, amount: "1000", description: "Dinner party" });
ok(r.status === 200 && r.data.amount === 100000, "edit transaction");
r = await call("GET", "/dashboard", A);
ok(r.data.totalExpense === 100000 + 30, "dashboard updates after edit");

r = await call("PUT", "/dashboard/budget", A, { month, amount: 2000 });
ok(r.status === 200, "set monthly budget");
r = await call("GET", "/dashboard", A);
ok(r.data.budget?.amount === 200000 && r.data.budget.percent === 50, "budget utilisation computed");

// ---- search & filters
r = await call("GET", "/transactions?search=dinner", A);
ok(r.data.total === 1, "search by description");
r = await call("GET", "/transactions?type=INCOME", A);
ok(r.data.total === 1, "filter by type");
r = await call("GET", `/transactions?categoryId=${rent}`, A);
ok(r.data.total === 1, "filter by category");
r = await call("GET", `/transactions?from=${day(3)}&to=${day(3)}`, A);
ok(r.data.total === 2, "filter by date range");
r = await call("GET", "/transactions?pageSize=2&page=2", A);
ok(r.data.items.length === 2 && r.data.total === 4, "pagination");

// ---- user isolation
r = await call("POST", "/auth/register", undefined, { name: "Ravi", email: "ravi@test.com", password: "abcd1234" });
const B = r.data.token;
r = await call("GET", "/transactions", B);
ok(r.data.total === 0, "user B sees none of user A's transactions");
r = await call("PUT", `/transactions/${t1}`, B, base_);
ok(r.status === 404, "user B cannot edit user A's transaction");
r = await call("DELETE", `/transactions/${t1}`, B);
ok(r.status === 404, "user B cannot delete user A's transaction");
r = await call("POST", "/transactions", B, { ...base_, categoryId: food });
ok(r.status === 400, "user B cannot use user A's category");
r = await call("GET", "/dashboard", B);
ok(r.data.totalBalance === 0, "user B dashboard is empty");
r = await call("GET", `/analytics?month=${month}`, B);
ok(r.status === 200 && r.data.noSpend.currentStreak === 0, "analytics handles users with no expense history");
r = await call("GET", "/goals", B);
ok(r.status === 200 && r.data.length === 0, "user B cannot see user A's savings goals");
r = await call("POST", "/demo-data", B, {});
ok(r.status === 201 && r.data.transactions === 17, "load labeled sample activity into an empty account");
r = await call("GET", "/dashboard", B);
ok(r.status === 200 && r.data.totalIncome > 0 && r.data.recent.every((item: any) => item.description.startsWith("[Sample] ")), "dashboard uses persisted sample transactions");
r = await call("POST", "/demo-data", B, {});
ok(r.status === 409, "prevent loading sample data twice");

// ---- categories & settings
r = await call("DELETE", `/categories/${food}`, A);
ok(r.status === 409, "cannot delete a category that is in use");
r = await call("POST", "/categories", A, { name: "Pets", type: "EXPENSE", color: "#112233" });
ok(r.status === 201, "create category");
r = await call("PUT", "/settings", A, { currency: "USD", theme: "light" });
ok(r.status === 200 && r.data.currency === "USD", "update currency/theme");
r = await call("PUT", "/settings", A, { currency: "JPY" });
ok(r.status === 400, "rejects unsupported currency");
r = await call("PUT", "/settings/password", A, { current: "abcd1234", next: "newpass99" });
ok(r.status === 200, "change password");
r = await call("POST", "/auth/login", undefined, { email: "asha@test.com", password: "newpass99" });
ok(r.status === 200, "login with new password");

// ---- analytics, category budgets, goals, recurring and reporting
r = await call("GET", `/analytics?month=${month}`, A);
ok(r.status === 200 && r.data.monthly.at(-1)?.month === month, "analytics includes the selected month");
ok(r.data.categorySpending.some((c: any) => c.name === "Food & Dining"), "analytics groups spending by category");

r = await call("PUT", "/budgets/category", A, { categoryId: food, month, amount: "100" });
ok(r.status === 200 && r.data.limit === 10000, "set category budget in minor units");
r = await call("GET", `/budgets?month=${month}`, A);
ok(r.data.categories[0]?.percent >= 100, "category budget computes over-limit utilization");

r = await call("POST", "/goals", A, { name: "Emergency fund", targetAmount: "1000", deadline: "" });
ok(r.status === 201 && r.data.currentAmount === 0, "create savings goal");
const goal = r.data.id;
r = await call("POST", `/goals/${goal}/contribution`, A, { action: "ADD", amount: "500" });
ok(r.status === 200 && r.data.currentAmount === 50000, "add savings contribution");
r = await call("POST", `/goals/${goal}/contribution`, A, { action: "WITHDRAW", amount: "600" });
ok(r.status === 400, "prevent withdrawing more than saved");
r = await call("POST", `/goals/${goal}/contribution`, A, { action: "ADD", amount: "500" });
ok(r.status === 200 && r.data.completed, "complete savings goal at its target");

r = await call("POST", "/recurring", A, {
  type: "EXPENSE", amount: "250", categoryId: food, description: "Internet bill",
  paymentMethod: "UPI", frequency: "MONTHLY", nextDueDate: `${month}-02`,
});
ok(r.status === 201, "create recurring payment");
const recurring = r.data.id;
r = await call("POST", `/recurring/${recurring}/complete`, A, {});
const nextDate = new Date(`${month}-02T00:00:00Z`);
nextDate.setUTCMonth(nextDate.getUTCMonth() + 1);
ok(r.status === 201 && r.data.transaction.recurringDue === `${month}-02` && r.data.recurring.nextDueDate === `${nextDate.toISOString().slice(0, 7)}-02`, "complete recurring payment once and advance due date");

r = await call("GET", `/calendar?month=${month}`, A);
ok(r.status === 200 && r.data.days[`${month}-02`]?.count > 0, "calendar groups transactions by day");
r = await call("GET", `/reports?period=${month}`, A);
ok(r.status === 200 && r.data.transactions.length > 0, "report returns period transaction details");
const csvResponse = await fetch(`${base}/reports/export?period=${month}`, { headers: { Authorization: `Bearer ${A}` } });
const csv = await csvResponse.text();
ok(csvResponse.status === 200 && csv.includes("Date,Type,Category"), "export report as CSV");
r = await call("GET", "/notifications", A);
ok(r.status === 200 && r.data.items.some((n: any) => n.type === "BUDGET"), "create budget threshold notification");

// ---- delete
r = await call("DELETE", `/transactions/${t1}`, A);
ok(r.status === 200, "delete transaction");
r = await call("GET", "/dashboard", A);
ok(r.data.totalExpense === 25030, "dashboard includes the settled recurring transaction after delete");

console.log(`\n${pass} passed, ${fail} failed`);
await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
await prisma.$disconnect();
fs.rmSync(TEST_DB, { force: true });
process.exit(fail ? 1 : 0);
