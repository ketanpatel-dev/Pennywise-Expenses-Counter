import { Moon, Pencil, Sun, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type Category } from "../lib/api";
import { useAuth } from "../context/Auth";
import { Button, Card, ErrorText, Field, Input, Select } from "../components/ui";

const CURRENCIES = [["INR", "Indian Rupee (₹)"], ["USD", "US Dollar ($)"], ["EUR", "Euro (€)"], ["GBP", "British Pound (£)"]];

export default function Settings() {
  const { user, patchUser } = useAuth();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>, ok: string) => {
    setErr(null); setMsg(null);
    try { await fn(); setMsg(ok); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-extrabold">Settings</h1><p className="text-sm text-muted">Profile, appearance and categories.</p></div>
      <ErrorText>{err}</ErrorText>
      {msg && <div role="status" className="rounded-lg border border-good/40 bg-good/10 px-3 py-2 text-sm text-good">{msg}</div>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="font-bold">Profile</h2>
          <ProfileForm onSave={(name) => run(async () => { await api("PUT", "/settings", { name }); patchUser({ name }); }, "Profile saved.")} />
        </Card>

        <Card className="space-y-4 p-5">
          <h2 className="font-bold">Appearance and currency</h2>
          <div className="grid grid-cols-2 gap-2">
            {(["dark", "light"] as const).map((t) => (
              <button key={t} aria-pressed={user!.theme === t} onClick={() => run(async () => { await api("PUT", "/settings", { theme: t }); patchUser({ theme: t }); }, `${t === "dark" ? "Dark" : "Light"} mode on.`)}
                className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-semibold ${user!.theme === t ? "border-accent bg-accent/15" : "border-line bg-raised text-muted"}`}>
                {t === "dark" ? <Moon size={16} /> : <Sun size={16} />} {t === "dark" ? "Dark" : "Light"}
              </button>
            ))}
          </div>
          <Field label="Currency">
            <Select value={user!.currency} onChange={(e) => run(async () => { await api("PUT", "/settings", { currency: e.target.value }); patchUser({ currency: e.target.value }); }, "Currency updated.")}>
              {CURRENCIES.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
            </Select>
          </Field>
          <p className="text-xs text-muted">Changing currency changes how amounts are shown. Existing amounts are not converted.</p>
        </Card>

        <Card className="p-5"><h2 className="mb-4 font-bold">Change password</h2><PasswordForm onDone={(m) => setMsg(m)} onError={setErr} /></Card>
        <Card className="p-5"><h2 className="mb-4 font-bold">Categories</h2><Categories onError={setErr} /></Card>
      </div>
    </div>
  );
}

function ProfileForm({ onSave }: { onSave: (name: string) => void }) {
  const { user } = useAuth();
  const [name, setName] = useState(user!.name);
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSave(name); }}>
      <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Email"><Input value={user!.email} disabled /></Field>
      <Button type="submit">Save profile</Button>
    </form>
  );
}

function PasswordForm({ onDone, onError }: { onDone: (m: string) => void; onError: (m: string | null) => void }) {
  const [v, setV] = useState({ current: "", next: "" });
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault(); onError(null);
      try { await api("PUT", "/settings/password", v); setV({ current: "", next: "" }); onDone("Password changed."); } catch (x) { onError((x as Error).message); }
    }}>
      <Field label="Current password"><Input type="password" autoComplete="current-password" value={v.current} onChange={(e) => setV({ ...v, current: e.target.value })} /></Field>
      <Field label="New password"><Input type="password" autoComplete="new-password" value={v.next} onChange={(e) => setV({ ...v, next: e.target.value })} /></Field>
      <p className="-mt-2 text-xs text-muted">At least 8 characters, with a letter and a number.</p>
      <Button type="submit">Change password</Button>
    </form>
  );
}

function Categories({ onError }: { onError: (m: string | null) => void }) {
  const [cats, setCats] = useState<Category[]>([]);
  const [n, setN] = useState({ name: "", type: "EXPENSE", color: "#8b5cf6" });
  const [editing, setEditing] = useState<Category | null>(null);
  const load = () => api<Category[]>("GET", "/categories").then(setCats).catch((e) => onError(e.message));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);
  const act = async (fn: () => Promise<unknown>) => { onError(null); try { await fn(); await load(); } catch (e) { onError((e as Error).message); } };

  return (
    <div className="space-y-4">
      <form className="grid grid-cols-[1fr_auto] gap-2" onSubmit={(e) => { e.preventDefault(); act(async () => { if (editing) await api("PUT", `/categories/${editing.id}`, { name: n.name, color: n.color }); else await api("POST", "/categories", n); setN({ ...n, name: "" }); setEditing(null); }); }}>
        <Input aria-label="Category name" placeholder="Category name" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} />
        <input aria-label="Colour" type="color" value={n.color} onChange={(e) => setN({ ...n, color: e.target.value })} className="h-[42px] w-12 cursor-pointer rounded-lg border border-line bg-raised p-1" />
        {!editing && <Select aria-label="Category type" value={n.type} onChange={(e) => setN({ ...n, type: e.target.value })}><option value="EXPENSE">Expense</option><option value="INCOME">Income</option></Select>}
        <div className="flex gap-2">
          <Button type="submit">{editing ? "Save" : "Add"}</Button>
          {editing && <Button type="button" variant="ghost" onClick={() => { setEditing(null); setN({ ...n, name: "" }); }}>Cancel</Button>}
        </div>
      </form>
      <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {cats.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-3 py-2">
            <span className="h-3 w-3 rounded-full" style={{ background: c.color }} />
            <span className="flex-1 text-sm">{c.name}</span>
            <span className="text-xs text-muted">{c.type === "INCOME" ? "Income" : "Expense"}</span>
            <button aria-label={`Edit ${c.name}`} onClick={() => { setEditing(c); setN({ name: c.name, type: c.type, color: c.color }); }} className="rounded p-1.5 text-muted hover:text-ink"><Pencil size={15} /></button>
            <button aria-label={`Delete ${c.name}`} onClick={() => act(() => api("DELETE", `/categories/${c.id}`))} className="rounded p-1.5 text-muted hover:text-bad"><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}
