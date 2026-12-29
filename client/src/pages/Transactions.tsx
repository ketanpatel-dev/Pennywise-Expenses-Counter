import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, PAYMENT_METHODS, type Category, type Tx } from "../lib/api";
import { useDataRefresh } from "../lib/useDataRefresh";
import { useAuth } from "../context/Auth";
import { fmtDate, minorToInput, money, todayStr } from "../lib/format";
import { Button, Card, ErrorText, Field, Input, Modal, Select, Spinner } from "../components/ui";

interface Page { items: Tx[]; total: number; page: number; pageSize: number }
const PAGE_SIZE = 10;

export default function Transactions() {
  const { user } = useAuth();
  const cur = user!.currency;
  const [params, setParams] = useSearchParams();
  const [cats, setCats] = useState<Category[]>([]);
  const [data, setData] = useState<Page | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ search: params.get("search") ?? "", type: "", categoryId: "", paymentMethod: "", from: "", to: "" });
  const [q, setQ] = useState(f.search); // debounced search text
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<Tx | "new" | null>(params.get("add") ? "new" : null);
  const [del, setDel] = useState<Tx | null>(null);

  useEffect(() => { api<Category[]>("GET", "/categories").then(setCats).catch((e) => setErr(e.message)); }, []);
  useEffect(() => { const t = setTimeout(() => { setQ(f.search); setPage(1); }, 300); return () => clearTimeout(t); }, [f.search]);

  const load = useCallback(() => {
    const p = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    const { search: _s, ...rest } = f; void _s;
    if (q) p.set("search", q);
    Object.entries(rest).forEach(([k, v]) => v && p.set(k, v));
    api<Page>("GET", `/transactions?${p}`).then((r) => { setData(r); setErr(null); }).catch((e) => setErr(e.message));
  }, [f, q, page]);
  useEffect(load, [load]);
  useDataRefresh(load);

  const setFilter = (k: keyof typeof f, v: string) => { setF((o) => ({ ...o, [k]: v })); if (k !== "search") setPage(1); };
  const closeForm = () => { setForm(null); if (params.get("add")) setParams({}); };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const filtered = Object.values(f).some(Boolean);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold">Transactions</h1><p className="text-sm text-muted">{data ? `${data.total} ${data.total === 1 ? "transaction" : "transactions"}` : "Loading…"}</p></div>
        <Button onClick={() => setForm("new")}><Plus size={18} /> Add transaction</Button>
      </div>

      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative sm:col-span-2">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <Input aria-label="Search" placeholder="Search descriptions" className="!pl-9" value={f.search} onChange={(e) => setFilter("search", e.target.value)} />
        </div>
        <Select aria-label="Type" value={f.type} onChange={(e) => setFilter("type", e.target.value)}><option value="">All types</option><option value="INCOME">Income</option><option value="EXPENSE">Expense</option></Select>
        <Select aria-label="Category" value={f.categoryId} onChange={(e) => setFilter("categoryId", e.target.value)}><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.type.toLowerCase()})</option>)}</Select>
        <Select aria-label="Payment method" value={f.paymentMethod} onChange={(e) => setFilter("paymentMethod", e.target.value)}><option value="">All methods</option>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</Select>
        <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-3">
          <Input aria-label="From date" type="date" value={f.from} onChange={(e) => setFilter("from", e.target.value)} />
          <Input aria-label="To date" type="date" value={f.to} onChange={(e) => setFilter("to", e.target.value)} />
        </div>
        {filtered && <Button variant="ghost" onClick={() => { setF({ search: "", type: "", categoryId: "", paymentMethod: "", from: "", to: "" }); setPage(1); }}>Clear filters</Button>}
      </Card>

      <ErrorText>{err}</ErrorText>
      {!data ? <Spinner /> : data.items.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="font-semibold">{filtered ? "No transactions match these filters." : "No transactions yet."}</p>
          <p className="mt-1 text-sm text-muted">{filtered ? "Try widening the date range or clearing a filter." : "Add your first income or expense to get started."}</p>
        </Card>
      ) : (
        <Card className="divide-y divide-line">
          {data.items.map((t) => (
            <div key={t.id} className="flex items-center gap-3 px-4 py-3.5">
              <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: t.category.color }} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{t.description}</p>
                <p className="truncate text-xs text-muted">{t.category.name} · {t.paymentMethod} · {fmtDate(t.date)}</p>
              </div>
              <p className={`num text-sm font-bold ${t.type === "INCOME" ? "text-good" : ""}`}>{t.type === "INCOME" ? "+" : "−"}{money(t.amount, cur)}</p>
              <div className="flex gap-1">
                <button aria-label={`Edit ${t.description}`} onClick={() => setForm(t)} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink"><Pencil size={16} /></button>
                <button aria-label={`Delete ${t.description}`} onClick={() => setDel(t)} className="rounded-lg p-2 text-muted hover:bg-bad/15 hover:text-bad"><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
        </Card>
      )}
      {data && pages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-sm text-muted">Page {page} of {pages}</span>
          <Button variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}

      {form && <TxForm cats={cats} tx={form === "new" ? null : form} onClose={closeForm} onSaved={closeForm} />}
      {del && (
        <Modal title="Delete transaction?" onClose={() => setDel(null)}>
          <p className="text-sm text-muted">"{del.description}" for {money(del.amount, cur)} will be removed and your totals will update.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDel(null)}>Keep it</Button>
            <Button variant="danger" onClick={async () => { try { await api("DELETE", `/transactions/${del.id}`); setDel(null); } catch (e) { setErr((e as Error).message); setDel(null); } }}>Delete transaction</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function TxForm({ cats, tx, onClose, onSaved }: { cats: Category[]; tx: Tx | null; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({
    type: tx?.type ?? "EXPENSE", amount: tx ? minorToInput(tx.amount) : "", categoryId: tx?.category.id ?? "",
    description: tx?.description ?? "", date: tx?.date ?? todayStr(), paymentMethod: tx?.paymentMethod ?? "UPI",
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const options = cats.filter((c) => c.type === v.type);
  const setType = (type: "INCOME" | "EXPENSE") => setV({ ...v, type, categoryId: "" });

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    if (!v.categoryId) return setErr("Choose a category.");
    setBusy(true);
    try { await api(tx ? "PUT" : "POST", tx ? `/transactions/${tx.id}` : "/transactions", v); onSaved(); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }
  return (
    <Modal title={tx ? "Edit transaction" : "Add transaction"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <ErrorText>{err}</ErrorText>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-raised p-1" role="group" aria-label="Type">
          {(["EXPENSE", "INCOME"] as const).map((t) => (
            <button type="button" key={t} aria-pressed={v.type === t} onClick={() => setType(t)}
              className={`rounded-md py-2 text-sm font-semibold transition ${v.type === t ? (t === "INCOME" ? "bg-good text-white" : "bg-accent text-white") : "text-muted"}`}>{t === "INCOME" ? "Income" : "Expense"}</button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount"><Input type="number" inputMode="decimal" step="0.01" min="0.01" placeholder="0.00" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} autoFocus /></Field>
          <Field label="Date"><Input type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></Field>
        </div>
        <Field label="Description"><Input maxLength={200} placeholder="e.g. Lunch with team" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category"><Select value={v.categoryId} onChange={(e) => setV({ ...v, categoryId: e.target.value })}><option value="">Select…</option>{options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Payment method"><Select value={v.paymentMethod} onChange={(e) => setV({ ...v, paymentMethod: e.target.value })}>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</Select></Field>
        </div>
        <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : tx ? "Save changes" : "Add transaction"}</Button>
      </form>
    </Modal>
  );
}
