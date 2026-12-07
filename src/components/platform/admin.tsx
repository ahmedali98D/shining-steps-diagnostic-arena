"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Lock, LogOut, NotebookPen, School, ShieldCheck, Users } from "lucide-react";
import { Bar, BigButton, Card, C, Chip, Mascot, SectionTitle, Spinner, api } from "./kit";
import { SKILL_META, Skill } from "@/lib/questions/types";

interface AdminClass {
  id: string;
  name: string;
  code: string;
  teacher: string;
  teacherEmail: string;
  students: number;
}

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  xp: number;
  streak: number;
  classes: string[];
}

interface TClassStudent {
  id: string;
  name: string;
  email: string;
  xp: number;
  streak: number;
  lastAttempt: { id: string; mode: string; fluencyPct: number | null; overallLevel: number | null; bandCode: string | null; finishedAt: string | null } | null;
}

interface TClass {
  id: string;
  name: string;
  code: string;
  teacher: string;
  students: TClassStudent[];
}

interface SpeakRow {
  id: string;
  speaking: { level: number; teacher: string } | null;
}

interface LogRow {
  id: string;
  logDate: string;
  content: string;
  createdAt: string;
  className: string;
  classCode: string;
  teacherName: string;
}

interface FbRow {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  studentName: string;
  className: string | null;
  teacherName: string | null;
}

interface AdminStats {
  students: number;
  teachers: number;
  classes: number;
  attemptCount: number;
  fullDiagnosticCount: number;
  avgFluency: number;
  skillAverages: { skill: Skill; avgContinuous: number; count: number }[];
  levelDist: Record<string, number>;
  bandDist: Record<string, number>;
  recent: { id: string; mode: string; fluencyPct: number | null; overallLevel: number | null; bandCode: string | null; finishedAt: string | null }[];
}

const BAND_COLORS: Record<string, string> = {
  EXCELLENT: "#15857A",
  VERY_GOOD: "#2B6CB0",
  GOOD: "#E8A200",
  REVISE: "#FF6A3B",
  REPEAT: "#C2410C",
};

const INP = "w-full rounded-xl border-2 px-3 py-2 text-sm font-bold outline-none";

export default function AdminHome({ name, onSignOut }: { name: string; onSignOut: () => void }) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [classList, setClassList] = useState<AdminClass[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgOk, setMsgOk] = useState(false);
  const [suName, setSuName] = useState("");
  const [suEmail, setSuEmail] = useState("");
  const [suPass, setSuPass] = useState("");
  const [suClass, setSuClass] = useState("");
  const [tName, setTName] = useState("");
  const [tEmail, setTEmail] = useState("");
  const [tPass, setTPass] = useState("");
  const [cName, setCName] = useState("");
  const [cCode, setCCode] = useState("");
  const [cTeacher, setCTeacher] = useState("");
  const [tClasses, setTClasses] = useState<TClass[] | null>(null);
  const [speakingMap, setSpeakingMap] = useState<Record<string, { level: number; teacher: string } | null>>({});
  const [logs, setLogs] = useState<LogRow[] | null>(null);
  const [feedbacks, setFeedbacks] = useState<FbRow[] | null>(null);

  const load = useCallback(() => {
    api<AdminStats>("/api/admin/stats", undefined, "GET").then((r) => setStats(r.ok && r.data ? r.data : null));
  }, []);

  const loadMgmt = useCallback(() => {
    api<AdminUser[]>("/api/admin/users", undefined, "GET").then((r) => setUsers(r.ok && r.data ? r.data : null));
    api<AdminClass[]>("/api/admin/classes", undefined, "GET").then((r) => setClassList(r.ok && r.data ? r.data : null));
    api<TClass[]>("/api/teacher/classes", undefined, "GET").then((r) => setTClasses(r.ok && r.data ? r.data : null));
    api<SpeakRow[]>("/api/teacher/speaking", undefined, "GET").then((r) => {
      const m: Record<string, { level: number; teacher: string } | null> = {};
      if (r.ok && r.data) for (const s of r.data) m[s.id] = s.speaking ? { level: s.speaking.level, teacher: s.speaking.teacher } : null;
      setSpeakingMap(m);
    });
    api<LogRow[]>("/api/admin/logs", undefined, "GET").then((r) => setLogs(r.ok && r.data ? r.data : null));
    api<FbRow[]>("/api/admin/feedback", undefined, "GET").then((r) => setFeedbacks(r.ok && r.data ? r.data : null));
  }, []);

  useEffect(load, [load]);
  useEffect(loadMgmt, [loadMgmt]);

  const makeUser = async (role: "STUDENT" | "TEACHER") => {
    setBusy(true);
    setMsg("");
    const res = await api<{ name: string }>(
      "/api/admin/users",
      role === "STUDENT"
        ? { name: suName, email: suEmail, password: suPass, role, classCode: suClass }
        : { name: tName, email: tEmail, password: tPass, role }
    );
    setBusy(false);
    if (res.ok && res.data) {
      setMsg(`${res.data.name} created as ${role.toLowerCase()}. Credentials are ready to share.`);
      setMsgOk(true);
      setSuName(""); setSuEmail(""); setSuPass(""); setSuClass("");
      setTName(""); setTEmail(""); setTPass("");
      loadMgmt();
      load();
    } else {
      setMsg(res.error || "Could not create the account");
      setMsgOk(false);
    }
  };

  const makeClass = async () => {
    setBusy(true);
    setMsg("");
    const res = await api<{ code: string }>("/api/admin/classes", { name: cName, code: cCode, teacherId: cTeacher });
    setBusy(false);
    if (res.ok && res.data) {
      setMsg(`Class created with join code ${res.data.code}.`);
      setMsgOk(true);
      setCName(""); setCCode(""); setCTeacher("");
      loadMgmt();
      load();
    } else {
      setMsg(res.error || "Could not create the class");
      setMsgOk(false);
    }
  };

  const exportCsv = () => {
    if (!stats) return;
    const rows = [["mode", "overallLevel", "fluencyPct", "band", "finishedAt"]];
    for (const a of stats.recent) rows.push([a.mode, String(a.overallLevel ?? ""), String(a.fluencyPct ?? ""), a.bandCode || "", a.finishedAt || ""]);
    const csv = rows.map((r) => r.join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "shining-steps-recent-attempts.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const maxLevel = Math.max(1, ...Object.values(stats?.levelDist || { 0: 1 }));

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Mascot size={50} color={C.teal} />
          <div>
            <div className="text-lg font-black" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color: C.ink }}>Center View</div>
            <div className="text-xs font-extrabold" style={{ color: C.soft }}>Shining Steps academic system - {name}</div>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={exportCsv} className="rounded-xl px-3 py-2 text-sm font-extrabold" style={{ background: "#E4F2EE", color: C.teal }}>
            <Download size={15} className="mr-1 inline" /> Export CSV
          </button>
          <button onClick={onSignOut} className="rounded-xl px-3 py-2 text-sm font-extrabold" style={{ background: "#FFEAE2", color: C.coral }}>
            <LogOut size={15} className="mr-1 inline" /> Sign out
          </button>
        </div>
      </div>

      {/* Sole Admin: full control of accounts, classes and join codes */}
      <Card className="p-6">
        <div className="flex items-center gap-2">
          <ShieldCheck color={C.coral} />
          <SectionTitle kicker="Sole Admin control" title="Accounts and classes" />
        </div>
        <p className="mb-4 text-sm font-bold" style={{ color: C.soft }}>
          You create every account, class and join code yourself. Public self-registration is disabled platform-wide.
        </p>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl p-4" style={{ background: "#FDF6EA", border: `1px solid ${C.line}` }}>
            <div className="mb-2 text-sm font-extrabold" style={{ color: C.ink }}>New student account</div>
            <div className="grid gap-2">
              <input value={suName} onChange={(e) => setSuName(e.target.value)} placeholder="Full name" className={INP} style={{ borderColor: C.line, color: C.ink }} />
              <input value={suEmail} onChange={(e) => setSuEmail(e.target.value)} placeholder="Email" className={INP} style={{ borderColor: C.line, color: C.ink }} />
              <input value={suPass} onChange={(e) => setSuPass(e.target.value)} placeholder="Password (6+ characters)" className={INP} style={{ borderColor: C.line, color: C.ink }} />
              <select value={suClass} onChange={(e) => setSuClass(e.target.value)} className={INP} style={{ borderColor: C.line, color: C.ink }}>
                <option value="">No class yet</option>
                {(classList ?? []).map((cl) => (
                  <option key={cl.code} value={cl.code}>{cl.name} ({cl.code})</option>
                ))}
              </select>
              <BigButton onClick={() => makeUser("STUDENT")} disabled={busy} color={C.teal}>Create student</BigButton>
            </div>
          </div>

          <div className="rounded-2xl p-4" style={{ background: "#F6F2FA", border: `1px solid ${C.line}` }}>
            <div className="mb-2 text-sm font-extrabold" style={{ color: C.ink }}>New teacher account</div>
            <div className="grid gap-2">
              <input value={tName} onChange={(e) => setTName(e.target.value)} placeholder="Full name" className={INP} style={{ borderColor: C.line, color: C.ink }} />
              <input value={tEmail} onChange={(e) => setTEmail(e.target.value)} placeholder="Email" className={INP} style={{ borderColor: C.line, color: C.ink }} />
              <input value={tPass} onChange={(e) => setTPass(e.target.value)} placeholder="Password (6+ characters)" className={INP} style={{ borderColor: C.line, color: C.ink }} />
              <BigButton onClick={() => makeUser("TEACHER")} disabled={busy} color={C.violet}>Create teacher</BigButton>
            </div>
          </div>

          <div className="rounded-2xl p-4" style={{ background: "#FDF6EA", border: `1px solid ${C.line}` }}>
            <div className="mb-2 text-sm font-extrabold" style={{ color: C.ink }}>New class</div>
            <div className="grid gap-2">
              <input value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Class name" className={INP} style={{ borderColor: C.line, color: C.ink }} />
              <input value={cCode} onChange={(e) => setCCode(e.target.value.toUpperCase())} placeholder="Join code, e.g. ELLAH1" className={INP} style={{ borderColor: C.line, color: C.ink }} />
              <select value={cTeacher} onChange={(e) => setCTeacher(e.target.value)} className={INP} style={{ borderColor: C.line, color: C.ink }}>
                <option value="">Choose the teacher</option>
                {(users ?? []).filter((u) => u.role === "TEACHER").map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
              <BigButton onClick={makeClass} disabled={busy} color={C.amber}>Create class</BigButton>
            </div>
          </div>
        </div>

        {msg && (
          <p className="mt-4 rounded-xl px-3 py-2 text-sm font-bold" style={{ background: msgOk ? "#E4F2EE" : "#FFEAE2", color: msgOk ? C.teal : C.coral }}>
            {msg}
          </p>
        )}

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-extrabold uppercase tracking-widest" style={{ color: C.soft }}>All accounts ({(users ?? []).length})</div>
            <div className="grid gap-2">
              {(users ?? []).map((u) => (
                <div key={u.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                  <span className="text-sm font-extrabold" style={{ color: C.ink }}>{u.name}</span>
                  <span className="text-xs font-bold" style={{ color: C.soft }}>{u.email}</span>
                  <Chip color={u.role === "ADMIN" ? C.coral : u.role === "TEACHER" ? C.violet : C.teal}>{u.role.toLowerCase()}</Chip>
                  {u.classes.map((code) => <Chip key={code} color={C.amber}>{code}</Chip>)}
                </div>
              ))}
              {users && users.length === 0 && <p className="font-bold" style={{ color: C.soft }}>No accounts yet.</p>}
            </div>
          </div>
          <div>
            <div className="mb-2 text-xs font-extrabold uppercase tracking-widest" style={{ color: C.soft }}>All classes ({(classList ?? []).length})</div>
            <div className="grid gap-2">
              {(classList ?? []).map((cl) => (
                <div key={cl.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                  <span className="text-sm font-extrabold" style={{ color: C.ink }}>{cl.name}</span>
                  <Chip color={C.violet}>Code: {cl.code}</Chip>
                  <span className="text-xs font-bold" style={{ color: C.soft }}>{cl.teacher} - {cl.students} student{cl.students === 1 ? "" : "s"}</span>
                </div>
              ))}
              {classList && classList.length === 0 && <p className="font-bold" style={{ color: C.soft }}>No classes yet.</p>}
            </div>
          </div>
        </div>
      </Card>

      {/* Micromanagement: teachers -> classes -> every student */}
      <Card className="mt-5 p-6">
        <div className="flex items-center gap-2">
          <Users color={C.teal} />
          <SectionTitle kicker="Center microscope" title="Teachers, classes and every student" />
        </div>
        {!tClasses ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : (
          <div className="grid gap-4">
            {(users ?? []).filter((u) => u.role === "TEACHER").map((t) => {
              const mine = tClasses.filter((c) => c.teacher === t.name);
              return (
                <div key={t.id} className="rounded-2xl p-4" style={{ background: "#F6F2FA", border: `1px solid ${C.line}` }}>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black" style={{ color: C.ink }}>{t.name}</span>
                    <Chip color={C.violet}>{mine.length} class{mine.length === 1 ? "" : "es"}</Chip>
                  </div>
                  {mine.length === 0 && <div className="mt-2 text-xs font-bold" style={{ color: C.soft }}>No classes assigned yet.</div>}
                  {mine.map((c) => (
                    <div key={c.id} className="mt-3 rounded-xl bg-white p-3" style={{ border: `1px solid ${C.line}` }}>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-extrabold" style={{ color: C.ink }}>{c.name}</span>
                        <Chip color={C.violet}>Code: {c.code}</Chip>
                      </div>
                      <div className="mt-2 grid gap-2">
                        {c.students.length === 0 && <div className="text-xs font-bold" style={{ color: C.soft }}>No students yet.</div>}
                        {c.students.map((st) => {
                          const sp = speakingMap[st.id];
                          return (
                            <div key={st.id} className="flex flex-wrap items-center gap-2 rounded-lg px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                              <span className="text-sm font-extrabold" style={{ color: C.ink }}>{st.name}</span>
                              {st.lastAttempt ? (
                                <>
                                  <Chip color={C.teal}>L{st.lastAttempt.overallLevel ?? "-"} - {st.lastAttempt.fluencyPct ?? 0}% fluency</Chip>
                                  <Chip color={st.lastAttempt.bandCode === "EXCELLENT" ? C.teal : st.lastAttempt.bandCode === "REPEAT" ? C.coral : "#E8A200"}>{st.lastAttempt.bandCode?.replace("_", " ").toLowerCase()}</Chip>
                                  <span className="text-xs font-bold" style={{ color: C.soft }}>{st.lastAttempt.finishedAt ? new Date(st.lastAttempt.finishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : ""}</span>
                                  <a href={`/api/admin/report/${st.id}`} className="rounded-lg px-3 py-1.5 text-xs font-extrabold text-white" style={{ background: C.coral }}>Parent PDF</a>
                                </>
                              ) : (
                                <Chip color="#B9A98F">No diagnostic yet</Chip>
                              )}
                              <Chip color={sp ? "#6B4FA0" : "#B9A98F"}>{sp ? `Speaking L${sp.level} by ${sp.teacher}` : "Speaking pending"}</Chip>
                              <span className="text-xs font-bold" style={{ color: C.soft }}>{st.xp} XP - {st.streak}d streak</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
            {(() => {
              const inClass = new Set((tClasses ?? []).flatMap((c) => c.students.map((s) => s.id)));
              const loose = (users ?? []).filter((u) => u.role === "STUDENT" && !inClass.has(u.id));
              if (loose.length === 0) return null;
              return (
                <div className="rounded-2xl p-4" style={{ background: "#FDF6EA", border: `1px solid ${C.line}` }}>
                  <div className="text-sm font-black" style={{ color: C.ink }}>Students without a class</div>
                  <div className="mt-2 grid gap-2">
                    {loose.map((s) => (
                      <div key={s.id} className="flex items-center gap-2 rounded-lg px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                        <span className="text-sm font-extrabold" style={{ color: C.ink }}>{s.name}</span>
                        <span className="text-xs font-bold" style={{ color: C.soft }}>{s.email}</span>
                        <Chip color={C.coral}>unassigned</Chip>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </Card>

      {/* class logs */}
      <Card className="mt-5 p-6">
        <div className="flex items-center gap-2">
          <NotebookPen color={C.teal} />
          <SectionTitle kicker="What was taught" title="Class logs (all teachers)" />
        </div>
        {!logs ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : logs.length === 0 ? (
          <p className="font-bold" style={{ color: C.soft }}>No class logs yet.</p>
        ) : (
          <div className="grid gap-2">
            {logs.map((l) => (
              <div key={l.id} className="rounded-xl bg-white px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                <div className="text-xs font-extrabold" style={{ color: C.violet }}>{l.logDate} - {l.className} ({l.classCode}) - by {l.teacherName}</div>
                <div className="text-sm font-bold" style={{ color: C.ink }}>{l.content}</div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* confidential feedback */}
      <Card className="mt-5 p-6">
        <div className="flex items-center gap-2">
          <Lock color={C.violet} />
          <SectionTitle kicker="Eyes only: yours" title="Confidential student feedback" />
        </div>
        <div className="mb-3 rounded-xl px-3 py-2 text-xs font-extrabold" style={{ background: "#F6F2FA", color: "#6B4FA0" }}>
          Only you can read these. Teachers have no way to see this data.
        </div>
        {!feedbacks ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : feedbacks.length === 0 ? (
          <p className="font-bold" style={{ color: C.soft }}>No feedback submitted yet.</p>
        ) : (
          <div className="grid gap-2">
            {feedbacks.map((f) => (
              <div key={f.id} className="rounded-xl bg-white px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold" style={{ color: C.ink }}>{f.studentName}</span>
                  <Chip color="#E8A200">{f.rating}/5 stars</Chip>
                  <span className="text-xs font-bold" style={{ color: C.soft }}>{f.className || "no class"}{f.teacherName ? ` - about ${f.teacherName}` : ""}</span>
                  <span className="ml-auto text-xs font-bold" style={{ color: C.soft }}>{new Date(f.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                </div>
                <div className="text-sm font-bold" style={{ color: C.ink }}>{f.comment}</div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {!stats ? (
        <div className="flex min-h-[40vh] items-center justify-center"><Spinner /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <StatCard label="Students" value={stats.students} color={C.teal} />
            <StatCard label="Teachers" value={stats.teachers} color={C.violet} />
            <StatCard label="Classes" value={stats.classes} color={C.amber} />
            <StatCard label="Completed runs" value={stats.attemptCount} color={C.coral} />
            <StatCard label="Avg fluency" value={`${stats.avgFluency}%`} color={C.teal} />
          </div>

          <Card className="mt-5 p-6">
            <SectionTitle kicker="Center averages" title="Skill pillars across the center" />
            <div className="grid gap-3 sm:grid-cols-2">
              {stats.skillAverages.map((s) => (
                <div key={s.skill} className="rounded-2xl p-4" style={{ background: SKILL_META[s.skill].soft }}>
                  <div className="flex items-center justify-between">
                    <Chip color={SKILL_META[s.skill].color}>{SKILL_META[s.skill].label}</Chip>
                    <span className="font-black" style={{ color: SKILL_META[s.skill].color }}>avg L{s.avgContinuous}</span>
                  </div>
                  <div className="mt-2"><Bar pct={(s.avgContinuous / 8) * 100} color={SKILL_META[s.skill].color} /></div>
                  <div className="mt-1 text-xs font-bold" style={{ color: C.soft }}>from {s.count} full diagnostics</div>
                </div>
              ))}
              {stats.skillAverages.length === 0 && <p className="font-bold" style={{ color: C.soft }}>No full diagnostics yet.</p>}
            </div>
          </Card>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <Card className="p-6">
              <SectionTitle kicker="Placement map" title="Students by level" />
              <div className="flex items-end gap-2 pt-2">
                {Object.entries(stats.levelDist)
                  .sort((a, b) => Number(a[0]) - Number(b[0]))
                  .map(([lv, n]) => (
                    <div key={lv} className="flex-1 text-center">
                      <div className="rounded-t-lg" style={{ height: 8 + (n / maxLevel) * 90, background: C.teal, opacity: 0.9 }} />
                      <div className="text-[11px] font-extrabold" style={{ color: C.soft }}>L{lv}</div>
                      <div className="text-[10px] font-bold" style={{ color: C.soft }}>{n}</div>
                    </div>
                  ))}
              </div>
            </Card>
            <Card className="p-6">
              <SectionTitle kicker="Verdicts" title="Advice bands given" />
              <div className="grid gap-2 pt-2">
                {Object.entries(stats.bandDist).map(([band, n]) => (
                  <div key={band} className="flex items-center justify-between rounded-xl px-3 py-2" style={{ background: `${BAND_COLORS[band] || C.teal}14` }}>
                    <span className="text-sm font-extrabold" style={{ color: BAND_COLORS[band] || C.teal }}>{band.replace("_", " ")}</span>
                    <span className="font-black" style={{ color: C.ink }}>{n}</span>
                  </div>
                ))}
                {Object.keys(stats.bandDist).length === 0 && <p className="font-bold" style={{ color: C.soft }}>No data yet.</p>}
              </div>
            </Card>
          </div>

          <Card className="mt-5 p-6">
            <div className="flex items-center gap-2">
              <School size={20} color={C.teal} />
              <SectionTitle kicker="Live feed" title="Recent attempts" />
            </div>
            <div className="grid gap-2">
              {stats.recent.map((a) => (
                <div key={a.id} className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl bg-white px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                  <Chip color={a.mode === "FULL" ? C.teal : C.violet}>{a.mode === "FULL" ? "Full" : a.mode}</Chip>
                  <span className="text-sm font-extrabold" style={{ color: C.ink }}>Level {a.overallLevel ?? "-"} - {a.fluencyPct ?? 0}% fluency</span>
                  {a.bandCode && <Chip color={BAND_COLORS[a.bandCode] || C.teal}>{a.bandCode.replace("_", " ").toLowerCase()}</Chip>}
                  <span className="ml-auto text-xs font-bold" style={{ color: C.soft }}>
                    {a.finishedAt ? new Date(a.finishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : ""}
                  </span>
                </div>
              ))}
              {stats.recent.length === 0 && <p className="font-bold" style={{ color: C.soft }}>No attempts yet.</p>}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number | string; color: string }) {
  return (
    <div className="rounded-2xl p-4 text-center" style={{ background: `${color}12`, border: `1px solid ${C.line}` }}>
      <div className="text-2xl font-black" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color }}>{value}</div>
      <div className="text-xs font-extrabold" style={{ color: C.soft }}>{label}</div>
    </div>
  );
}
