import { LayoutDashboard, LogOut, Receipt, Settings as Cog, Menu, X, ChartNoAxesCombined, Wallet, Target, Repeat2, CalendarDays, FileText, Bell } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/Auth";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/transactions", label: "Transactions", icon: Receipt },
  { to: "/analytics", label: "Analytics", icon: ChartNoAxesCombined },
  { to: "/budgets", label: "Budget planner", icon: Wallet },
  { to: "/goals", label: "Savings goals", icon: Target },
  { to: "/recurring", label: "Recurring", icon: Repeat2 },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/reports", label: "Reports", icon: FileText },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/settings", label: "Settings", icon: Cog },
];

export const Logo = () => (
  <div className="flex items-center gap-3">
    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 via-accent to-fuchsia-500 text-2xl font-black text-white shadow-lg shadow-accent/30 ring-1 ring-white/20">₹</div>
    <div className="leading-tight">
      <div className="text-xl font-extrabold tracking-tight">PennyWise</div>
      <div className="mt-0.5 text-[11px] font-medium tracking-wide text-muted">Every Rupee Counts</div>
    </div>
  </div>
);

export default function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const links = (
    <nav className="mt-8 flex flex-col gap-1">
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)}
          className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${isActive ? "bg-accent text-white" : "text-muted hover:bg-raised hover:text-ink"}`}>
          <Icon size={18} /> {label}
        </NavLink>
      ))}
    </nav>
  );
  const footer = (
    <div className="mt-auto border-t border-line pt-4">
      <div className="mb-3 px-1"><div className="truncate text-sm font-semibold">{user?.name}</div><div className="truncate text-xs text-muted">{user?.email}</div></div>
      <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-muted hover:bg-raised hover:text-ink"><LogOut size={18} /> Log out</button>
    </div>
  );
  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-surface p-5 lg:flex"><Logo />{links}{footer}</aside>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface px-4 py-3 lg:hidden">
        <Logo />
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-lg p-2 hover:bg-raised"><Menu size={22} /></button>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <aside className="pop flex h-full w-72 flex-col bg-surface p-5">
            <div className="flex items-start justify-between"><Logo /><button onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-lg p-1.5 hover:bg-raised"><X size={20} /></button></div>
            {links}{footer}
          </aside>
        </div>
      )}
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8"><div className="mx-auto max-w-6xl"><Outlet /></div></main>
    </div>
  );
}
