"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { BigButton, Card, C, Mascot, api } from "./kit";

// Login-only screen. Self-registration is permanently disabled:
// the Sole Admin creates every account from the Center View panel.
export default function AuthView({ onAuthed, goHome }: { onAuthed: () => void; goHome: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setBusy(true);
    setError("");
    const res = await api<{ role: string }>("/api/auth/login", { email, password });
    setBusy(false);
    if (res.ok && res.data) {
      const r = res.data.role;
      onAuthed();
      window.location.hash = r === "TEACHER" ? "#/teacher" : r === "ADMIN" ? "#/center" : "#/student";
    } else setError(res.error || "Something went wrong");
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <div className="mb-6 text-center">
        <Mascot size={92} mood="cheer" />
        <h1 className="mt-2 text-3xl font-black" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color: C.ink }}>
          Welcome back, climber!
        </h1>
        <p className="mt-1 font-bold" style={{ color: C.soft }}>
          Sign in and keep climbing.
        </p>
      </div>

      <Card className="p-6">
        <div className="grid gap-3">
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" type="email" className="rounded-2xl border-2 px-4 py-3 font-bold outline-none" style={{ borderColor: C.line, color: C.ink }} />
          <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" type="password" className="rounded-2xl border-2 px-4 py-3 font-bold outline-none" style={{ borderColor: C.line, color: C.ink }} onKeyDown={(e) => e.key === "Enter" && submit()} />

          {error && <p className="rounded-xl px-3 py-2 text-sm font-bold" style={{ background: "#FFEAE2", color: C.coral }}>{error}</p>}

          <BigButton onClick={submit} disabled={busy} color={C.teal}>
            <KeyRound size={20} /> {busy ? "One moment..." : "Sign in"}
          </BigButton>
        </div>
      </Card>

      <p className="mt-3 text-center text-xs font-bold" style={{ color: C.soft }}>
        Accounts are created by the center admin. If you need one, contact the Admin (Mr. Ahmed Ali).
      </p>

      <div className="mt-4 text-center">
        <button onClick={goHome} className="text-sm font-extrabold underline" style={{ color: C.soft }}>Back to home</button>
      </div>
    </div>
  );
}
