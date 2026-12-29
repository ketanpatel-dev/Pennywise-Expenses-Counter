import { ArrowDownRight, ArrowUpRight, Bell, CalendarDays, ChevronLeft, ChevronRight, CircleDollarSign, Search, Settings2, Wallet } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, type Tx } from "../lib/api";
import { useDataRefresh } from "../lib/useDataRefresh";
import { useAuth } from "../context/Auth";
import { fmtDate, money, monthLabel, shiftMonth, todayStr } from "../lib/format";
import { Button, Card, ErrorText, Field, Input, Modal, Spinner } from "../components/ui";

interface Dash {
  month: string; totalBalance: number; totalIncome: number; totalExpense: number;
  monthIncome: number; monthExpense: number; monthlySavings: number; savingsRate: number | null;
  topCategory: { name: string; color: string; amount: number } | null;
  budget: { amount: number; spent: number; remaining: number; percent: number } | null;
  recent: Tx[];
}
interface Analytics {
  monthly: { month: string; income: number; expense: number }[];
  categorySpending: { name: string; color: string; amount: number }[];
}
interface CalendarData {
  days: Record<string, { income: number; expense: number; count: number }>;
}
interface DashboardData { dashboard: Dash; analytics: Analytics; calendar: CalendarData }

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const currency = user!.currency;
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [search, setSearch] = useState("");
  const [data, setData] = useState<DashboardData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editBudget, setEditBudget] = useState(false);
  const [selectedDate, setSelectedDate] = useState(todayStr());

  const load = useCallback(async () => {
    setErr(null);
    try {
      const [dashboard, analytics, calendar] = await Promise.all([
        api<Dash>("GET", `/dashboard?month=${month}`),
        api<Analytics>("GET", `/analytics?month=${month}`),
        api<CalendarData>("GET", `/calendar?month=${month}`),
      ]);
      setData({ dashboard, analytics, calendar });
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [month]);
  useEffect(() => { load(); }, [load]);
  useDataRefresh(load);

  if (err) return <ErrorText>{err}</ErrorText>;
  if (!data) return <Spinner />;
  const d = data.dashboard;
  const isEmpty = d.recent.length === 0;
  const day = selectedDate.startsWith(month) ? selectedDate : `${month}-01`;
  const selectedDay = data.calendar.days[day];
  const categoryTotal = data.analytics.categorySpending.reduce((sum, item) => sum + item.amount, 0);
  const categoryRows = data.analytics.categorySpending.slice(0, 5).map((item) => ({
    ...item, percent: categoryTotal ? (item.amount / categoryTotal) * 100 : 0,
  }));
  const chartRows = data.analytics.monthly.map((item) => ({
    ...item,
    label: monthLabel(item.month).split(" ")[0].slice(0, 3),
    savings: item.income - item.expense,
  }));
  const [year, monthNumber] = month.split("-").map(Number);
  const monthDays = new Date(year, monthNumber, 0).getDate();
  const firstDay = new Date(year, monthNumber - 1, 1).getDay();
  const calendarCells = [
    ...Array.from({ length: firstDay }, (_, index) => ({ key: `blank-${index}`, date: "", summary: undefined })),
    ...Array.from({ length: monthDays }, (_, index) => {
      const date = `${month}-${String(index + 1).padStart(2, "0")}`;
      return { key: date, date, summary: data.calendar.days[date] };
    }),
  ];
  const compact = (value: number) => new Intl.NumberFormat("en-IN", {
    style: "currency", currency, notation: "compact", maximumFractionDigits: 1,
  }).format(value / 100);
  const hasSampleData = d.recent.some((transaction) => transaction.description.startsWith("[Sample] "));

  return (
    <div className="space-y-5 lg:space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-accent/15 text-accent"><Wallet size={21} /></div>
          <div><h1 className="text-2xl font-extrabold tracking-tight">Dashboard</h1><p className="text-sm text-muted">Good to see you, {user!.name.split(" ")[0]}.</p></div>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <form className="relative min-w-0 flex-1 sm:w-64 sm:flex-none" onSubmit={(event) => {
            event.preventDefault();
            if (search.trim()) navigate(`/transactions?search=${encodeURIComponent(search.trim())}`);
          }}>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input aria-label="Search transactions" placeholder="Search transactions…" value={search} onChange={(event) => setSearch(event.target.value)} className="!py-2 !pl-9" />
          </form>
          <Link to="/notifications" aria-label="Notifications" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-surface text-muted transition hover:border-accent hover:text-ink"><Bell size={18} /></Link>
          <Link to="/settings" aria-label="Profile settings" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-sm font-bold text-white shadow-md shadow-accent/20">{user!.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</Link>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Your personal finance overview.</p>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2"><span className="text-xs text-muted">Monthly savings</span><strong className={`num text-sm ${d.monthlySavings < 0 ? "text-bad" : "text-good"}`}>{money(d.monthlySavings, currency)}</strong>{d.savingsRate !== null && <span className="text-[10px] text-muted">{d.savingsRate}%</span>}</div>
          <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
            <button aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))} className="rounded-lg p-1.5 text-muted transition hover:bg-raised hover:text-ink"><ChevronLeft size={18} /></button>
            <span className="min-w-36 text-center text-sm font-semibold">{monthLabel(month)}</span>
            <button aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))} className="rounded-lg p-1.5 text-muted transition hover:bg-raised hover:text-ink"><ChevronRight size={18} /></button>
          </div>
        </div>
      </div>

      {isEmpty ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-accent/40 bg-gradient-to-r from-accent/10 to-transparent p-5">
          <div><p className="font-semibold">Start with a clear picture of your money.</p><p className="mt-1 text-sm text-muted">Add your first transaction or load labeled sample activity to explore PennyWise.</p>{notice && <p role="status" className="mt-2 text-xs text-good">{notice} Sample entries are labeled for easy identification.</p>}</div>
          <div className="flex flex-wrap gap-2"><Button variant="ghost" onClick={async () => { setErr(null); setNotice(null); try { const result = await api<{ transactions: number }>("POST", "/demo-data"); setNotice(`${result.transactions} sample transactions added.`); } catch (e) { setErr((e as Error).message); } }}>Load sample data</Button><Link to="/transactions?add=1"><Button>Add a transaction</Button></Link></div>
        </Card>
      ) : hasSampleData ? (
        <Card className="rounded-2xl border-accent/30 bg-accent/5 px-4 py-3 text-sm text-muted">Sample activity is clearly labeled. <Link to="/transactions" className="font-semibold text-accent hover:underline">Review or remove it in Transactions</Link>.</Card>
      ) : null}
      <ErrorText>{err}</ErrorText>

      <section aria-label="Financial summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard title="Total balance" value={money(d.totalBalance, currency)} icon={<CircleDollarSign size={19} />} accent>
          <div className={`mt-3 flex items-center gap-1.5 text-xs ${d.totalBalance < 0 ? "text-bad" : "text-good"}`}><ArrowUpRight size={14} /> Income less expenses</div>
        </SummaryCard>
        <SummaryCard title="Income" value={money(d.monthIncome, currency)} icon={<ArrowDownRight size={19} />} caption="This month" tone="text-good" />
        <SummaryCard title="Expenses" value={money(d.monthExpense, currency)} icon={<ArrowUpRight size={19} />} caption="This month" tone="text-bad" />
        <Card className="rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2"><div className="flex items-center gap-2 text-sm text-muted"><Settings2 size={17} />Monthly limit</div><button onClick={() => setEditBudget(true)} className="text-xs font-semibold text-accent hover:underline">{d.budget ? "Edit" : "Set limit"}</button></div>
          {d.budget ? <><div className="num mt-3"><strong className="block text-lg font-extrabold">{money(d.budget.spent, currency)}</strong><span className="mt-0.5 block text-xs text-muted">of {money(d.budget.amount, currency)}</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-raised"><div className={`h-full rounded-full ${d.budget.percent >= 90 ? "bg-bad" : d.budget.percent >= 70 ? "bg-warn" : "bg-accent"}`} style={{ width: `${Math.min(d.budget.percent, 100)}%` }} /></div><p className="mt-2 text-xs text-muted">{d.budget.remaining >= 0 ? `${money(d.budget.remaining, currency)} remaining` : `${money(-d.budget.remaining, currency)} over limit`}</p></> : <p className="mt-3 text-sm text-muted">Set a monthly budget to track progress.</p>}
        </Card>
      </section>

      <section aria-label="Spending and activity" className="grid gap-4 xl:grid-cols-12">
        <Card className="rounded-2xl p-4 sm:p-5 xl:col-span-3">
          <div className="flex items-start justify-between"><div><h2 className="font-bold">Expense breakdown</h2><p className="mt-1 text-xs text-muted">Where your money went</p></div><Link to="/analytics" aria-label="View analytics" className="text-xs font-semibold text-accent hover:underline">Details</Link></div>
          {categoryRows.length ? <>
            <div className="relative mx-auto mt-2 h-48 max-w-56">
              <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categoryRows} dataKey="amount" nameKey="name" innerRadius={58} outerRadius={82} paddingAngle={4} stroke="none">{categoryRows.map((item) => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip formatter={(value) => money(Number(value), currency)} contentStyle={{ background: "var(--surface)", borderColor: "var(--line)", borderRadius: 12 }} /></PieChart></ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><strong className="num text-lg">{money(categoryTotal, currency)}</strong><span className="text-xs text-muted">spent</span></div>
            </div>
            <div className="mt-2 space-y-2">{categoryRows.slice(0, 4).map((item) => <div key={item.name} className="flex items-center gap-2 text-xs"><span className="h-2 w-2 rounded-full" style={{ background: item.color }} /><span className="min-w-0 flex-1 truncate text-muted">{item.name}</span><span className="num font-semibold">{Math.round(item.percent)}%</span></div>)}</div>
          </> : <div className="grid h-56 place-items-center text-center text-sm text-muted">No expenses in this month yet.</div>}
        </Card>

        <Card className="rounded-2xl p-4 sm:p-5 xl:col-span-6">
          <div className="flex items-start justify-between gap-3"><div><h2 className="font-bold">Cash flow</h2><p className="mt-1 text-xs text-muted">Income and spending over six months</p></div><Link to="/analytics" className="text-xs font-semibold text-accent hover:underline">Analytics</Link></div>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%"><LineChart data={chartRows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}><CartesianGrid stroke="var(--line)" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 10 }} tickFormatter={compact} /><Tooltip formatter={(value) => money(Number(value), currency)} contentStyle={{ background: "var(--surface)", borderColor: "var(--line)", borderRadius: 12 }} /><Line type="monotone" dataKey="expense" name="Expenses" stroke="#c04be2" strokeWidth={2.5} dot={{ r: 3, fill: "#c04be2" }} activeDot={{ r: 5 }} /><Line type="monotone" dataKey="income" name="Income" stroke="#8b5cf6" strokeWidth={2.5} dot={{ r: 3, fill: "#8b5cf6" }} activeDot={{ r: 5 }} /></LineChart></ResponsiveContainer>
          </div>
          <div className="mt-1 flex justify-center gap-5 text-xs text-muted"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#c04be2]" /> Expenses</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-accent" /> Income</span></div>
        </Card>

        <div className="space-y-4 xl:col-span-3">
          <Card className="rounded-2xl p-4">
            <div className="flex items-center justify-between"><div className="flex items-center gap-2"><CalendarDays size={17} className="text-accent" /><h2 className="font-bold">Calendar</h2></div><Link to="/calendar" className="text-xs font-semibold text-accent hover:underline">View month</Link></div>
            <div className="mt-3 grid grid-cols-7 gap-y-1 text-center text-[10px] font-semibold text-muted">{["S", "M", "T", "W", "T", "F", "S"].map((label, index) => <span key={`${label}-${index}`} className="py-1">{label}</span>)}
              {calendarCells.map((cell) => cell.date ? <button key={cell.key} aria-label={`${cell.date}${cell.summary ? `, ${cell.summary.count} transactions` : ""}`} aria-pressed={day === cell.date} onClick={() => setSelectedDate(cell.date)} className={`relative mx-auto grid h-7 w-7 place-items-center rounded-full text-xs ${day === cell.date ? "bg-accent font-bold text-white" : "text-ink hover:bg-raised"}`}>{Number(cell.date.slice(-2))}{cell.summary && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-fuchsia-400" />}</button> : <span key={cell.key} />)}
            </div>
            <p className="mt-2 border-t border-line pt-2 text-xs text-muted">{fmtDate(day)} · {selectedDay ? `${selectedDay.count} transactions` : "No transactions"}</p>
          </Card>
          <Card className="rounded-2xl p-4">
            <div className="mb-2 flex items-center justify-between"><h2 className="font-bold">Recent activity</h2><Link to="/transactions" className="text-xs font-semibold text-accent hover:underline">See all</Link></div>
            {d.recent.length ? <ul className="divide-y divide-line">{d.recent.slice(0, 5).map((transaction) => <li key={transaction.id} className="flex items-center gap-2.5 py-2.5 first:pt-1">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><Wallet size={15} /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{transaction.description}</p><p className="truncate text-[10px] text-muted">{transaction.category.name} · {fmtDate(transaction.date)}</p></div><span className={`num shrink-0 text-xs font-bold ${transaction.type === "INCOME" ? "text-good" : ""}`}>{transaction.type === "INCOME" ? "+" : "−"}{money(transaction.amount, currency)}</span>
            </li>)}</ul> : <p className="py-6 text-center text-sm text-muted">No transactions yet.</p>}
          </Card>
        </div>
      </section>

      <section aria-label="Category and savings statistics" className="grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl p-4 sm:p-5">
          <div className="flex items-start justify-between"><div><h2 className="font-bold">Top categories</h2><p className="mt-1 text-xs text-muted">Your biggest expense areas this month</p></div><Link to="/budgets" className="text-xs font-semibold text-accent hover:underline">Manage limits</Link></div>
          {categoryRows.length ? <div className="mt-5 space-y-4">{categoryRows.map((item) => <div key={item.name}><div className="mb-1.5 flex items-center justify-between gap-3 text-xs"><span className="flex min-w-0 items-center gap-2 font-semibold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: item.color }} />{item.name}</span><span className="num text-muted">{money(item.amount, currency)}</span></div><div className="h-2 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full" style={{ width: `${item.percent}%`, background: item.color }} /></div></div>)}</div> : <p className="py-12 text-center text-sm text-muted">Category insights will appear when you add expenses.</p>}
        </Card>
        <Card className="rounded-2xl p-4 sm:p-5">
          <div className="flex items-start justify-between"><div><h2 className="font-bold">Monthly savings</h2><p className="mt-1 text-xs text-muted">Income minus expenses</p></div><span className="rounded-lg bg-good/10 px-2.5 py-1 text-xs font-semibold text-good">{d.savingsRate === null ? "—" : `${d.savingsRate}% rate`}</span></div>
          <div className="mt-4 h-52"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartRows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}><CartesianGrid stroke="var(--line)" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} /><YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--muted)", fontSize: 10 }} tickFormatter={compact} /><Tooltip formatter={(value) => money(Number(value), currency)} contentStyle={{ background: "var(--surface)", borderColor: "var(--line)", borderRadius: 12 }} /><Bar dataKey="savings" name="Savings" fill="#8b5cf6" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </Card>
      </section>

      {editBudget && <BudgetModal month={d.month} current={d.budget?.amount} onClose={() => setEditBudget(false)} onSaved={() => setEditBudget(false)} />}
    </div>
  );
}

function SummaryCard({ title, value, icon, caption, tone = "text-ink", accent = false, children }: { title: string; value: string; icon: React.ReactNode; caption?: string; tone?: string; accent?: boolean; children?: React.ReactNode }) {
  return <Card className={`rounded-2xl p-4 sm:p-5 ${accent ? "border-accent/40 bg-gradient-to-br from-accent/15 via-surface to-surface" : ""}`}>
    <div className="flex items-center justify-between"><span className="text-sm text-muted">{title}</span><span className={`grid h-9 w-9 place-items-center rounded-xl ${accent ? "bg-accent/20 text-accent" : "bg-raised text-muted"}`}>{icon}</span></div>
    <p className={`num mt-3 truncate text-2xl font-extrabold tracking-tight ${tone}`}>{value}</p>
    {caption && <p className="mt-1 text-xs text-muted">{caption}</p>}
    {children}
  </Card>;
}

function BudgetModal({ month, current, onClose, onSaved }: { month: string; current?: number; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const [value, setValue] = useState(current ? String(current / 100) : "");
  const [error, setError] = useState<string | null>(null);
  return <Modal title={`Monthly limit · ${monthLabel(month)}`} onClose={onClose}>
    <form className="space-y-4" onSubmit={async (event) => {
      event.preventDefault(); setError(null);
      try { await api("PUT", "/dashboard/budget", { month, amount: value }); await onSaved(); }
      catch (e) { setError((e as Error).message); }
    }}>
      <ErrorText>{error}</ErrorText>
      <Field label="Monthly budget"><Input type="number" step="0.01" min="0.01" value={value} onChange={(event) => setValue(event.target.value)} autoFocus required /></Field>
      <Button type="submit" className="w-full">Save budget</Button>
    </form>
  </Modal>;
}
