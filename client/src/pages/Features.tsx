import { useCallback, useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Bell, CalendarDays, Check, ChevronLeft, ChevronRight, Download, Plus, Target, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAuth } from "../context/Auth";
import { Button, Card, ErrorText, Field, Input, Modal, Select, Spinner } from "../components/ui";
import { api, PAYMENT_METHODS, type Category } from "../lib/api";
import { useDataRefresh } from "../lib/useDataRefresh";
import { fmtDate, money, monthLabel, shiftMonth, todayStr } from "../lib/format";

type Summary = { month: string; monthly: { month: string; income: number; expense: number }[]; categorySpending: { name: string; color: string; amount: number }[]; dailyAverage: number; topCategory: { name: string; amount: number } | null; savingsRate: number | null; insights: string[]; noSpend: { currentStreak: number; longestStreak: number } };
type Goal = { id: string; name: string; targetAmount: number; currentAmount: number; deadline: string | null; completed: boolean };
type Recurring = { id: string; type: "INCOME" | "EXPENSE"; amount: number; description: string; paymentMethod: string; frequency: string; nextDueDate: string; active: boolean; category: Category };
type Notice = { id: string; title: string; message: string; type: string; read: boolean; createdAt: string };
const amountInput = (minor: number) => (minor / 100).toFixed(2);

function PageTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return <div><h1 className="text-2xl font-extrabold">{title}</h1><p className="text-sm text-muted">{subtitle}</p></div>;
}
function MonthPicker({ month, change }: { month: string; change: (month: string) => void }) {
  return <div className="flex items-center gap-1 rounded-lg border border-line bg-surface p-1">
    <button aria-label="Previous month" onClick={() => change(shiftMonth(month, -1))} className="rounded-md p-1.5 hover:bg-raised"><ChevronLeft size={18} /></button>
    <span className="min-w-36 text-center text-sm font-semibold">{monthLabel(month)}</span>
    <button aria-label="Next month" onClick={() => change(shiftMonth(month, 1))} className="rounded-md p-1.5 hover:bg-raised"><ChevronRight size={18} /></button>
  </div>;
}

export function Analytics() {
  const { user } = useAuth();
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api<Summary>("GET", `/analytics?month=${month}`).then(setData).catch((e) => setError(e.message)), [month]);
  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);
  if (error) return <ErrorText>{error}</ErrorText>;
  if (!data) return <Spinner />;
  const chartData = data.monthly.map((item) => ({ ...item, savings: item.income - item.expense, label: monthLabel(item.month).split(" ")[0] }));
  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3"><PageTitle title="Financial analytics" subtitle="Your spending patterns, based on your transactions." /><MonthPicker month={month} change={setMonth} /></div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Metric title="Average daily spend" value={money(data.dailyAverage, user!.currency)} />
      <Metric title="Savings rate" value={data.savingsRate === null ? "—" : `${data.savingsRate}%`} />
      <Metric title="Top category" value={data.topCategory?.name ?? "—"} />
      <Metric title="No-spend streak" value={`${data.noSpend.currentStreak} days`} caption={`Best: ${data.noSpend.longestStreak} days`} />
    </div>
    <div className="grid gap-5 lg:grid-cols-5">
      <Card className="p-5 lg:col-span-3"><h2 className="mb-4 font-bold">Income vs expenses</h2><div className="h-72">
        <ResponsiveContainer width="100%" height="100%"><BarChart data={chartData}><CartesianGrid stroke="var(--line)" strokeDasharray="3 3" /><XAxis dataKey="label" stroke="var(--muted)" /><YAxis stroke="var(--muted)" tickFormatter={(value) => `${Math.round(value / 1000)}k`} /><Tooltip formatter={(value) => money(Number(value), user!.currency)} contentStyle={{ background: "var(--surface)", borderColor: "var(--line)", borderRadius: 12 }} /><Bar dataKey="income" name="Income" fill="#34d399" radius={[4, 4, 0, 0]} /><Bar dataKey="expense" name="Expenses" fill="#8b5cf6" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
      </div></Card>
      <Card className="p-5 lg:col-span-2"><h2 className="mb-4 font-bold">Spending by category</h2>{data.categorySpending.length ? <div className="h-72">
        <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.categorySpending} dataKey="amount" nameKey="name" innerRadius={58} outerRadius={94} paddingAngle={3}>{data.categorySpending.map((item) => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip formatter={(value) => money(Number(value), user!.currency)} contentStyle={{ background: "var(--surface)", borderColor: "var(--line)", borderRadius: 12 }} /></PieChart></ResponsiveContainer>
      </div> : <p className="py-16 text-center text-sm text-muted">No expenses in this month yet.</p>}</Card>
    </div>
    <Card className="p-5"><h2 className="mb-4 font-bold">Spending trend</h2><div className="h-64">
      <ResponsiveContainer width="100%" height="100%"><LineChart data={chartData}><CartesianGrid stroke="var(--line)" strokeDasharray="3 3" /><XAxis dataKey="label" stroke="var(--muted)" /><YAxis stroke="var(--muted)" tickFormatter={(value) => `${Math.round(value / 1000)}k`} /><Tooltip formatter={(value) => money(Number(value), user!.currency)} contentStyle={{ background: "var(--surface)", borderColor: "var(--line)", borderRadius: 12 }} /><Line type="monotone" dataKey="expense" name="Expenses" stroke="#8b5cf6" strokeWidth={3} dot={{ fill: "#8b5cf6" }} /><Line type="monotone" dataKey="savings" name="Savings" stroke="#34d399" strokeWidth={2} dot={{ fill: "#34d399" }} /></LineChart></ResponsiveContainer>
    </div></Card>
    <Card className="p-5"><h2 className="mb-3 font-bold">Smart spending insights</h2><ul className="space-y-2">{data.insights.map((item) => <li key={item} className="flex gap-2 text-sm text-muted"><span className="text-accent">✦</span>{item}</li>)}</ul></Card>
  </div>;
}
function Metric({ title, value, caption }: { title: string; value: string; caption?: string }) {
  return <Card className="p-5"><p className="text-sm text-muted">{title}</p><p className="num mt-2 truncate text-2xl font-extrabold">{value}</p>{caption && <p className="mt-1 text-xs text-muted">{caption}</p>}</Card>;
}

type BudgetData = { month: string; total: { amount: number; spent: number } | null; categories: { id: string; categoryId: string; category: Category; limit: number; spent: number; remaining: number; percent: number }[] };
export function Budgets() {
  const { user } = useAuth();
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [data, setData] = useState<BudgetData | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ categoryId: string; amount: string } | null>(null);
  const load = useCallback(() => api<BudgetData>("GET", `/budgets?month=${month}`).then(setData).catch((e) => setError(e.message)), [month]);
  useEffect(() => { load(); api<Category[]>("GET", "/categories").then(setCategories).catch((e) => setError(e.message)); }, [load]);
  useDataRefresh(load);
  if (error) return <ErrorText>{error}</ErrorText>;
  if (!data) return <Spinner />;
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><PageTitle title="Budget planner" subtitle="Set category limits and keep your spending on track." /><MonthPicker month={month} change={setMonth} /></div>
    {data.total && <Card className="p-5"><div className="flex justify-between text-sm"><span className="font-semibold">Overall monthly budget</span><span className="num text-muted">{money(data.total.spent, user!.currency)} / {money(data.total.amount, user!.currency)}</span></div><div className="mt-3 h-2.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(data.total.spent / data.total.amount * 100, 100)}%` }} /></div></Card>}
    <div className="flex items-center justify-between"><h2 className="font-bold">Category budgets</h2><Button onClick={() => setForm({ categoryId: "", amount: "" })}><Plus size={17} /> Set limit</Button></div>
    {data.categories.length ? <div className="grid gap-3 md:grid-cols-2">{data.categories.map((item) => <Card key={item.id} className="p-5">
      <div className="flex justify-between gap-3"><div className="flex items-center gap-2 font-semibold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: item.category.color }} />{item.category.name}</div><span className={`text-xs font-semibold ${item.percent >= 100 ? "text-bad" : item.percent >= 70 ? "text-warn" : "text-good"}`}>{item.percent}%</span></div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-raised"><div className={`h-full rounded-full ${item.percent >= 90 ? "bg-bad" : item.percent >= 70 ? "bg-warn" : "bg-good"}`} style={{ width: `${Math.min(item.percent, 100)}%` }} /></div>
      <p className="num mt-2 text-xs text-muted">{money(item.spent, user!.currency)} spent · {item.remaining >= 0 ? `${money(item.remaining, user!.currency)} remaining` : `${money(-item.remaining, user!.currency)} over limit`}</p>
      <Button variant="ghost" className="mt-3 !px-3 !py-1.5" onClick={() => setForm({ categoryId: item.categoryId, amount: amountInput(item.limit) })}>Edit limit</Button>
    </Card>)}</div> : <Card className="p-8 text-center text-sm text-muted">No category limits for this month. Add one to start tracking.</Card>}
    {form && <Modal title="Category spending limit" onClose={() => setForm(null)}><form className="space-y-4" onSubmit={async (event) => {
      event.preventDefault(); setError(null);
      try { await api("PUT", "/budgets/category", { ...form, month }); setForm(null); } catch (e) { setError((e as Error).message); }
    }}><ErrorText>{error}</ErrorText><Field label="Expense category"><Select required value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}><option value="">Select…</option>{categories.filter((c) => c.type === "EXPENSE").map((c) => <option value={c.id} key={c.id}>{c.name}</option>)}</Select></Field><Field label="Monthly limit"><Input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field><Button className="w-full">Save limit</Button></form></Modal>}
  </div>;
}

export function SavingsGoals() {
  const { user } = useAuth();
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ id?: string; name: string; targetAmount: string; deadline: string } | null>(null);
  const [contribute, setContribute] = useState<{ id: string; action: "ADD" | "WITHDRAW"; amount: string } | null>(null);
  const load = useCallback(() => api<Goal[]>("GET", "/goals").then(setGoals).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);
  if (error && !goals) return <ErrorText>{error}</ErrorText>;
  if (!goals) return <Spinner />;
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); if (!form) return;
    try { await api(form.id ? "PUT" : "POST", form.id ? `/goals/${form.id}` : "/goals", form); setForm(null); setError(null); } catch (e) { setError((e as Error).message); }
  };
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><PageTitle title="Savings goals" subtitle="Give your savings a destination." /><Button onClick={() => setForm({ name: "", targetAmount: "", deadline: "" })}><Plus size={17} /> Create goal</Button></div>
    <ErrorText>{error}</ErrorText>
    {goals.length ? <div className="grid gap-4 md:grid-cols-2">{goals.map((goal) => {
      const percent = Math.min(100, Math.round(goal.currentAmount / goal.targetAmount * 100));
      return <Card key={goal.id} className="p-5"><div className="flex items-start gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-accent/15 text-accent"><Target size={20} /></div><div className="min-w-0 flex-1"><div className="flex justify-between gap-2"><h2 className="truncate font-bold">{goal.name}</h2><button aria-label={`Delete ${goal.name}`} onClick={async () => { try { await api("DELETE", `/goals/${goal.id}`); } catch (e) { setError((e as Error).message); } }} className="text-muted hover:text-bad"><Trash2 size={17} /></button></div><p className="text-xs text-muted">{goal.deadline ? `Target date ${fmtDate(goal.deadline)}` : "No target date"}</p></div></div>
        <div className="mt-5 flex items-baseline justify-between"><strong className="num text-xl">{money(goal.currentAmount, user!.currency)}</strong><span className="num text-sm text-muted">of {money(goal.targetAmount, user!.currency)}</span></div><div className="mt-2 h-2.5 overflow-hidden rounded-full bg-raised"><div className={`h-full rounded-full ${goal.completed ? "bg-good" : "bg-accent"}`} style={{ width: `${percent}%` }} /></div><p className="mt-1 text-xs text-muted">{goal.completed ? "Goal completed" : `${money(Math.max(0, goal.targetAmount - goal.currentAmount), user!.currency)} to go · ${percent}%`}</p>
        <div className="mt-4 flex gap-2"><Button disabled={goal.completed} onClick={() => setContribute({ id: goal.id, action: "ADD", amount: "" })}><ArrowUpRight size={16} /> Add savings</Button><Button variant="ghost" disabled={goal.currentAmount === 0} onClick={() => setContribute({ id: goal.id, action: "WITHDRAW", amount: "" })}><ArrowDownRight size={16} /> Withdraw</Button></div>
      </Card>;
    })}</div> : <Card className="p-8 text-center text-sm text-muted">Create your first savings goal to start tracking progress.</Card>}
    {form && <Modal title={form.id ? "Edit savings goal" : "Create savings goal"} onClose={() => setForm(null)}><form className="space-y-4" onSubmit={save}><ErrorText>{error}</ErrorText><Field label="Goal name"><Input required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field><Field label="Target amount"><Input required type="number" min="0.01" step="0.01" value={form.targetAmount} onChange={(e) => setForm({ ...form, targetAmount: e.target.value })} /></Field><Field label="Target date (optional)"><Input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></Field><Button className="w-full">Save goal</Button></form></Modal>}
    {contribute && <Modal title={contribute.action === "ADD" ? "Add savings" : "Withdraw savings"} onClose={() => setContribute(null)}><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); try { await api("POST", `/goals/${contribute.id}/contribution`, contribute); setContribute(null); setError(null); } catch (x) { setError((x as Error).message); } }}><ErrorText>{error}</ErrorText><Field label="Amount"><Input required type="number" min="0.01" step="0.01" value={contribute.amount} onChange={(e) => setContribute({ ...contribute, amount: e.target.value })} /></Field><Button className="w-full">Confirm</Button></form></Modal>}
  </div>;
}

export function RecurringExpenses() {
  const { user } = useAuth();
  const [items, setItems] = useState<Recurring[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<(Partial<Recurring> & { amountText?: string; categoryId?: string }) | null>(null);
  const load = useCallback(() => api<Recurring[]>("GET", "/recurring").then(setItems).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); api<Category[]>("GET", "/categories").then(setCategories).catch((e) => setError(e.message)); }, [load]);
  useDataRefresh(load);
  if (!items) return error ? <ErrorText>{error}</ErrorText> : <Spinner />;
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><PageTitle title="Recurring payments" subtitle="Keep track of subscriptions and scheduled income." /><Button onClick={() => setForm({ type: "EXPENSE", amountText: "", description: "", paymentMethod: "UPI", frequency: "MONTHLY", nextDueDate: todayStr(), active: true })}><Plus size={17} /> Add recurring</Button></div>
    <ErrorText>{error}</ErrorText>
    {items.length ? <Card className="divide-y divide-line">{items.map((item) => <div key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-4">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/15 text-accent"><CalendarDays size={19} /></span><div className="min-w-0 flex-1"><p className="font-semibold">{item.description}</p><p className="text-xs text-muted">{item.category.name} · {item.frequency.toLowerCase()} · Due {fmtDate(item.nextDueDate)}</p></div>
      <p className={`num font-bold ${item.type === "INCOME" ? "text-good" : ""}`}>{item.type === "INCOME" ? "+" : "−"}{money(item.amount, user!.currency)}</p>
      <Button disabled={!item.active} onClick={async () => { try { await api("POST", `/recurring/${item.id}/complete`, {}); setError(null); } catch (e) { setError((e as Error).message); } }}><Check size={16} /> Mark paid</Button>
      <button aria-label={`Delete ${item.description}`} onClick={async () => { try { await api("DELETE", `/recurring/${item.id}`); } catch (e) { setError((e as Error).message); } }} className="rounded-lg p-2 text-muted hover:text-bad"><Trash2 size={17} /></button>
    </div>)}</Card> : <Card className="p-8 text-center text-sm text-muted">No recurring payments yet. Add one to receive reminders.</Card>}
    {form && <Modal title="New recurring payment" onClose={() => setForm(null)}><form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      const body = { ...form, amount: form.amountText, categoryId: form.category?.id ?? form.categoryId };
      try { await api("POST", "/recurring", body); setForm(null); setError(null); } catch (x) { setError((x as Error).message); }
    }}><ErrorText>{error}</ErrorText><div className="grid grid-cols-2 gap-2">{(["EXPENSE", "INCOME"] as const).map((type) => <button type="button" key={type} onClick={() => setForm({ ...form, type, categoryId: "" })} className={`rounded-lg py-2 text-sm font-semibold ${form.type === type ? "bg-accent text-white" : "bg-raised text-muted"}`}>{type === "INCOME" ? "Income" : "Expense"}</button>)}</div><Field label="Description"><Input required value={form.description ?? ""} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field><div className="grid grid-cols-2 gap-3"><Field label="Amount"><Input required type="number" min="0.01" step="0.01" value={form.amountText ?? ""} onChange={(e) => setForm({ ...form, amountText: e.target.value })} /></Field><Field label="Next due"><Input required type="date" value={form.nextDueDate ?? ""} onChange={(e) => setForm({ ...form, nextDueDate: e.target.value })} /></Field></div><Field label="Category"><Select required value={form.categoryId ?? ""} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}><option value="">Select…</option>{categories.filter((c) => c.type === form.type).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field><div className="grid grid-cols-2 gap-3"><Field label="Frequency"><Select value={form.frequency ?? "MONTHLY"} onChange={(e) => setForm({ ...form, frequency: e.target.value })}><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option><option value="YEARLY">Yearly</option></Select></Field><Field label="Payment method"><Select value={form.paymentMethod ?? "UPI"} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>{PAYMENT_METHODS.map((method) => <option key={method}>{method}</option>)}</Select></Field></div><Button className="w-full">Create recurring</Button></form></Modal>}
  </div>;
}

type CalendarData = { month: string; days: Record<string, { income: number; expense: number; count: number }>; transactions: { id: string; date: string; type: string; amount: number; description: string; category: { name: string; color: string } }[] };
export function Calendar() {
  const { user } = useAuth();
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [selected, setSelected] = useState(todayStr());
  const [data, setData] = useState<CalendarData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api<CalendarData>("GET", `/calendar?month=${month}`).then((result) => { setData(result); setSelected((current) => result.days[current] ? current : `${month}-01`); }).catch((e) => setError(e.message)), [month]);
  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);
  if (error) return <ErrorText>{error}</ErrorText>;
  if (!data) return <Spinner />;
  const [year, value] = month.split("-").map(Number);
  const offset = new Date(year, value - 1, 1).getDay();
  const length = new Date(year, value, 0).getDate();
  const selectedTransactions = data.transactions.filter((item) => item.date === selected);
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><PageTitle title="Expense calendar" subtitle="A day-by-day view of your money." /><MonthPicker month={month} change={setMonth} /></div>
    <Card className="p-4 sm:p-5"><div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <div className="py-2" key={day}>{day}</div>)}
      {Array.from({ length: offset }, (_, i) => <div key={`empty-${i}`} />)}
      {Array.from({ length }, (_, i) => { const date = `${month}-${String(i + 1).padStart(2, "0")}`; const day = data.days[date]; return <button key={date} onClick={() => setSelected(date)} className={`min-h-16 rounded-lg p-1 text-left transition sm:min-h-20 ${selected === date ? "bg-accent/20 ring-1 ring-accent" : "hover:bg-raised"}`}><span className="text-sm font-semibold">{i + 1}</span>{day && <span className="mt-1 block truncate text-[10px] text-bad sm:text-xs">{money(day.expense, user!.currency)}</span>}{day?.income ? <span className="block truncate text-[10px] text-good sm:text-xs">+{money(day.income, user!.currency)}</span> : null}</button>; })}
    </div></Card>
    <Card><div className="border-b border-line p-4"><h2 className="font-bold">{fmtDate(selected)}</h2><p className="text-xs text-muted">{selectedTransactions.length} transactions</p></div>
      {selectedTransactions.length ? <ul className="divide-y divide-line">{selectedTransactions.map((item) => <li key={item.id} className="flex items-center gap-3 px-4 py-3"><span className="h-8 w-1 rounded-full" style={{ background: item.category.color }} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.description}</p><p className="text-xs text-muted">{item.category.name}</p></div><span className={`num text-sm font-bold ${item.type === "INCOME" ? "text-good" : ""}`}>{item.type === "INCOME" ? "+" : "−"}{money(item.amount, user!.currency)}</span></li>)}</ul> : <p className="p-5 text-sm text-muted">No transactions on this day.</p>}
    </Card>
  </div>;
}

type ReportData = { period: string; income: number; expense: number; categories: { category: string; type: string; total: number; count: number }[]; transactions: { date: string; type: string; amount: number; description: string; category: string; paymentMethod: string }[] };
export function Reports() {
  const { user } = useAuth();
  const [period, setPeriod] = useState(todayStr().slice(0, 7));
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api<ReportData>("GET", `/reports?period=${period}`).then(setData).catch((e) => setError(e.message)), [period]);
  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);
  const exportCsv = async () => {
    try {
      const response = await fetch(`/api/reports/export?period=${period}`, { headers: { Authorization: `Bearer ${localStorage.getItem("pennywise_token") ?? ""}` } });
      if (!response.ok) throw new Error("Could not export this report.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a"); link.href = url; link.download = `pennywise-${period}.csv`; link.click(); URL.revokeObjectURL(url);
    } catch (e) { setError((e as Error).message); }
  };
  if (error && !data) return <ErrorText>{error}</ErrorText>;
  if (!data) return <Spinner />;
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><PageTitle title="Reports" subtitle="Export a clear summary of your finances." /><Button onClick={exportCsv}><Download size={17} /> Export CSV</Button></div>
    <div className="flex flex-wrap items-end gap-3"><Field label="Reporting period"><Input type="month" value={period.length === 4 ? `${period}-01`.slice(0, 7) : period} onChange={(e) => setPeriod(e.target.value)} /></Field><Button variant="ghost" onClick={() => setPeriod(String(new Date().getFullYear()))}>This year</Button></div>
    <ErrorText>{error}</ErrorText>
    <div className="grid gap-4 sm:grid-cols-3"><Metric title="Income" value={money(data.income, user!.currency)} /><Metric title="Expenses" value={money(data.expense, user!.currency)} /><Metric title="Net savings" value={money(data.income - data.expense, user!.currency)} /></div>
    <Card><div className="border-b border-line p-4"><h2 className="font-bold">Category summary</h2></div>{data.categories.length ? <div className="divide-y divide-line">{data.categories.map((item) => <div key={`${item.type}-${item.category}`} className="flex items-center gap-3 px-4 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${item.type === "INCOME" ? "bg-good/15 text-good" : "bg-accent/15 text-accent"}`}>{item.type}</span><span className="flex-1 text-sm font-semibold">{item.category}</span><span className="text-xs text-muted">{item.count} entries</span><span className="num text-sm font-bold">{money(item.total, user!.currency)}</span></div>)}</div> : <p className="p-5 text-sm text-muted">No activity for this period.</p>}</Card>
    <Card><div className="border-b border-line p-4"><h2 className="font-bold">Transactions</h2></div>{data.transactions.slice(0, 20).map((item, index) => <div key={`${item.date}-${index}`} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0"><span className="min-w-20 text-xs text-muted">{fmtDate(item.date)}</span><span className="min-w-0 flex-1 truncate text-sm">{item.description} · {item.category}</span><span className={`num text-sm font-semibold ${item.type === "INCOME" ? "text-good" : ""}`}>{item.type === "INCOME" ? "+" : "−"}{money(item.amount, user!.currency)}</span></div>)}{data.transactions.length > 20 && <p className="p-3 text-center text-xs text-muted">CSV export includes all {data.transactions.length} transactions.</p>}</Card>
  </div>;
}

export function Notifications() {
  const [items, setItems] = useState<Notice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api<{ items: Notice[]; unread: number }>("GET", "/notifications").then((result) => setItems(result.items)).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);
  if (!items) return error ? <ErrorText>{error}</ErrorText> : <Spinner />;
  return <div className="space-y-5"><div className="flex items-end justify-between gap-3"><PageTitle title="Notifications" subtitle="Budget alerts and savings milestones." /><Button variant="ghost" disabled={!items.some((item) => !item.read)} onClick={async () => { try { await api("PATCH", "/notifications/read", { all: true }); await load(); } catch (e) { setError((e as Error).message); } }}>Mark all read</Button></div><ErrorText>{error}</ErrorText>
    {items.length ? <Card className="divide-y divide-line">{items.map((item) => <div key={item.id} className={`flex items-start gap-3 p-4 ${item.read ? "opacity-70" : ""}`}><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><Bell size={17} /></span><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><h2 className="text-sm font-bold">{item.title}</h2>{!item.read && <span className="h-2 w-2 rounded-full bg-accent" />}</div><p className="mt-1 text-sm text-muted">{item.message}</p><p className="mt-1 text-xs text-muted">{new Date(item.createdAt).toLocaleString()}</p></div>{!item.read && <button aria-label={`Mark ${item.title} as read`} onClick={async () => { try { await api("PATCH", "/notifications/read", { id: item.id }); await load(); } catch (e) { setError((e as Error).message); } }} className="text-xs font-semibold text-accent">Mark read</button>}</div>)}</Card> : <Card className="p-8 text-center text-sm text-muted">You're all caught up. Budget alerts will appear here as you approach your limits.</Card>}
  </div>;
}
