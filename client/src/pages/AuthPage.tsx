import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/Auth";
import { Button, ErrorText, Field, Input } from "../components/ui";
import { Logo } from "../components/Layout";
import { getLastEmail } from "../lib/api";

export default function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { login, register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ name: "", email: getLastEmail(), password: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isReg = mode === "register";

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null); setBusy(true);
    try {
      if (isReg) await register(f.name, f.email, f.password); else await login(f.email, f.password);
      nav("/");
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-[#1b1450] via-[#2a1a78] to-[#0b1026] p-12 text-white lg:flex">
        <Logo />
        <div>
          <p className="text-5xl font-extrabold leading-tight tracking-tight">Know where<br />every rupee went.</p>
          <p className="mt-4 max-w-md text-lg text-white/70">Track income and spending, see your balance and savings rate, and stay on top of your month.</p>
        </div>
        <p className="text-sm text-white/50">BGI CodeCraft 2K26</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4" noValidate>
          <div className="mb-6 lg:hidden"><Logo /></div>
          <h1 className="text-2xl font-extrabold">{isReg ? "Create your account" : "Welcome back"}</h1>
          <ErrorText>{err}</ErrorText>
          {isReg && <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" required /></Field>}
          <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" required /></Field>
          <Field label="Password"><Input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete={isReg ? "new-password" : "current-password"} required /></Field>
          {isReg && <p className="-mt-2 text-xs text-muted">At least 8 characters, with a letter and a number.</p>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Please wait…" : isReg ? "Create account" : "Log in"}</Button>
          <p className="text-center text-sm text-muted">
            {isReg ? "Already have an account?" : "New to PennyWise?"}{" "}
            <Link className="font-semibold text-accent hover:underline" to={isReg ? "/login" : "/register"}>{isReg ? "Log in" : "Create an account"}</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
