"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  Download,
  Lock,
  LogOut,
  Mail,
  NotebookPen,
  RotateCcw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { BigButton, Bar, Card, C, Chip, Mascot, SectionTitle, Spinner, api } from "./kit";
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
  certPassed: boolean;
  certAttempts: number;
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

interface CommData {
  feedback: {
    id: string;
    studentName: string;
    status: string;
    createdAt: string;
    response: { teacherScore: number; curriculumScore: number; atmosphereScore: number; comment: string; createdAt: string } | null;
  }[];
  sessions: {
    id: string;
    studentName: string;
    teacherName: string;
    status: string;
    preferredAt: string | null;
    note: string;
    createdAt: string;
  }[];
  changes: {
    id: string;
    studentName: string;
    currentTeacherName: string;
    reason: string;
    status: string;
    createdAt: string;
  }[];
  bookings: {
    id: string;
    studentName: string;
    teacherName: string;
    preferredAt: string;
    source: string;
    createdAt: string;
  }[];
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

type SectionKey = "accounts" | "micro" | "comm" | "logs" | "voice" | "charts";

export default function AdminHome({ name, onSignOut }: { name: string; onSignOut: () => void }) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [classList, setClassList] = useState<AdminClass[] | null>(null);
  const [tClasses, setTClasses] = useState<TClass[] | null>(null);
  const [speakingMap, setSpeakingMap] = useState<Record<string, { level: number; teacher: string } | null>>({});
  const [logs, setLogs] = useState<LogRow[] | null>(null);
  const [feedbacks, setFeedbacks] = useState<FbRow[] | null>(null);
  const [comm, setComm] = useState<CommData | null>(null);

  const [open, setOpen] = useState<Record<SectionKey, boolean>>({
    accounts: false,
    micro: false,
    comm: false,
    logs: false,
    voice: false,
    charts: false,
  });
  const loadedRef = useRef<Record<SectionKey, boolean>>({ accounts: false, micro: false, comm: false, logs: false, voice: false, charts: false });

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgOk, setMsgOk] = useState(false);
  const [commStudent, setCommStudent] = useState("");
  const [suName, setSuName] = useState("");
  const [suEmail, setSuEmail] = useState("");
  const [suPass, setSuPass] = useState("");
  const [suClass, setSuClass] = useState("");
  const [assignSel, setAssignSel] = useState<Record<string, string>>({});
  const [tName, setTName] = useState("");
  const [tEmail, setTEmail] = useState("");
  const [tPass, setTPass] = useState("");
  const [cName, setCName] = useState("");
  const [cCode, setCCode] = useState("");
  const [cTeacher, setCTeacher] = useState("");

  const load = useCallback(() => {
    api<AdminStats>("/api/admin/stats", undefined, "GET").then((r) => setStats(r.ok && r.data ? r.data : null));
  }, []);

  const loadMgmt = useCallback(() => {
    api<AdminUser[]>("/api/admin/users", undefined, "GET").then((r) => setUsers(r.ok && r.data ? r.data : null));
    api<AdminClass[]>("/api/admin/classes", undefined, "GET").then((r) => setClassList(r.ok && r.data ? r.data : null));
  }, []);

  const loadMicro = useCallback(() => {
    api<TClass[]>("/api/teacher/classes", undefined, "GET").then((r) => setTClasses(r.ok && r.data ? r.data : null));
    api<SpeakRow[]>("/api/teacher/speaking", undefined, "GET").then((r) => {
      const m: Record<string, { level: number; teacher: string } | null> = {};
      if (r.ok && r.data) for (const s of r.data) m[s.id] = s.speaking ? { level: s.speaking.level, teacher: s.speaking.teacher } : null;
      setSpeakingMap(m);
    });
  }, []);

  const loadComm = useCallback(() => {
    api<CommData>("/api/admin/requests", undefined, "GET").then((r) => setComm(r.ok && r.data ? r.data : null));
  }, []);

  useEffect(load, [load]);

  // Every container fetches its own data the first time it is opened, so the
  // page stays fast: one call on mount, the rest on demand.
  const toggle = (key: SectionKey, extra?: () => void) => {
    setOpen((o) => ({ ...o, [key]: !o[key] }));
    if (!loadedRef.current[key]) {
      loadedRef.current[key] = true;
      if (key === "accounts") loadMgmt();
      if (key === "micro") loadMicro();
      if (key === "comm") {
        loadComm();
        if (!users) loadMgmt();
      }
      if (key === "logs") api<LogRow[]>("/api/admin/logs", undefined, "GET").then((r) => setLogs(r.ok && r.data ? r.data : null));
      if (key === "voice") api<FbRow[]>("/api/admin/feedback", undefined, "GET").then((r) => setFeedbacks(r.ok && r.data ? r.data : null));
    }
    if (extra) extra();
  };

  const flash = (text: string, ok: boolean) => {
    setMsg(text);
    setMsgOk(ok);
  };

  const assignStudent = async (studentId: string) => {
    const classCode = assignSel[studentId];
    if (!classCode) return;
    setBusy(true);
    const res = await api<{ placed: boolean; student: string; class: string }>(
      "/api/admin/classes",
      { classCode, studentId },
      "PATCH"
    );
    setBusy(false);
    if (res.ok && res.data) {
      flash(`${res.data.student} placed in ${res.data.class}. Their teacher's calendar opens for them now.`, true);
      api<AdminUser[]>("/api/admin/users", undefined, "GET").then((r) => setUsers(r.ok && r.data ? r.data : null));
      api<TClass[]>("/api/teacher/classes", undefined, "GET").then((r) => setTClasses(r.ok && r.data ? r.data : null));
    } else {
      flash(res.error || "Could not place the student", false);
    }
  };

  const makeUser = async (role: "STUDENT" | "TEACHER") => {
    setBusy(true);
    const res = await api<{ name: string }>(
      "/api/admin/users",
      role === "STUDENT"
        ? { name: suName, email: suEmail, password: suPass, role, classCode: suClass }
        : { name: tName, email: tEmail, password: tPass, role }
    );
    setBusy(false);
    if (res.ok && res.data) {
      flash(`${res.data.name} created as ${role.toLowerCase()}. Credentials are ready to share.`, true);
      setSuName(""); setSuEmail(""); setSuPass(""); setSuClass("");
      setTName(""); setTEmail(""); setTPass("");
      loadMgmt();
      load();
    } else flash(res.error || "Could not create the account", false);
  };

  const makeClass = async () => {
    setBusy(true);
    const res = await api<{ code: string }>("/api/admin/classes", { name: cName, code: cCode, teacherId: cTeacher });
    setBusy(false);
    if (res.ok && res.data) {
      flash(`Class created with join code ${res.data.code}.`, true);
      setCName(""); setCCode(""); setCTeacher("");
      loadMgmt();
      load();
    } else flash(res.error || "Could not create the class", false);
  };

  const resetCert = async (userId: string, userName: string) => {
    const res = await api<{ name: string }>("/api/admin/cert/reset", { userId });
    if (res.ok) flash(`Certification reset for ${userName}. They can retake the quiz.`, true);
    else flash(res.error || "Could not reset the certification", false);
    loadMgmt();
  };

  const sendReq = async (type: "FEEDBACK" | "SESSION") => {
    if (!commStudent) return flash("Choose the student first", false);
    const res = await api<{ kind: string }>("/api/admin/requests", { type, studentId: commStudent });
    if (res.ok) {
      flash(
        type === "FEEDBACK"
          ? "Sent. The feedback popup will appear on the student's account."
          : "Sent. The booking popup will appear on the student's account.",
        true
      );
    } else flash(res.error || "Could not send the request", false);
    loadComm();
  };

  const resolveChange = async (id: string) => {
    const res = await api<{ resolved: boolean }>("/api/admin/requests", { id }, "PATCH");
    if (res.ok) flash("Marked as resolved.", true);
    else flash(res.error || "Could not resolve", false);
    loadComm();
  };

  const cancelBooking = async (id: string) => {
    const res = await api<{ cancelled: boolean }>("/api/admin/requests", { bookingId: id }, "PATCH");
    if (res.ok) flash("That booked class is cancelled.", true);
    else flash(res.error || "Could not cancel the booking", false);
    loadComm();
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
  const teachers = (users ?? []).filter((u) => u.role === "TEACHER");
  const students = (users ?? []).filter((u) => u.role === "STUDENT");
  const pendingComm = (comm?.feedback.filter((f) => f.status === "PENDING").length ?? 0) + (comm?.sessions.filter((s) => s.status === "PENDING").length ?? 0) + (comm?.bookings.length ?? 0);
  const openChanges = comm?.changes.filter((c) => c.status === "OPEN").length ?? 0;

  // 12-hour clock, always in center time (Asia/Manila = GMT+8, no DST),
  // e.g. "Mon, Dec 29, 2025, 7:00 PM"
  const fmtSlot = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString("en-US", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Manila" }) : "";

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

      {/* at a glance: compact strip, always visible */}
      {!stats ? (
        <div className="flex min-h-[12vh] items-center justify-center"><Spinner /></div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <StatCard label="Students" value={stats.students} color={C.teal} />
          <StatCard label="Teachers" value={stats.teachers} color={C.violet} />
          <StatCard label="Classes" value={stats.classes} color={C.amber} />
          <StatCard label="Completed runs" value={stats.attemptCount} color={C.coral} />
          <StatCard label="Avg fluency" value={`${stats.avgFluency}%`} color={C.teal} />
        </div>
      )}

      {msg && (
        <p className="mt-4 rounded-xl px-4 py-2.5 text-sm font-bold" style={{ background: msgOk ? "#E4F2EE" : "#FFEAE2", color: msgOk ? C.teal : C.coral }}>
          {msg}
        </p>
      )}

      {/* ---------------- 1. accounts and classes ---------------- */}
      <Section
        icon={<ShieldCheck size={20} color={C.coral} />}
        kicker="Sole Admin control"
        title="Accounts and classes"
        badge={`${users?.length ?? "?"} accounts - ${classList?.length ?? "?"} classes`}
        open={open.accounts}
        onToggle={() => toggle("accounts")}
      >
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
                {teachers.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
              <BigButton onClick={makeClass} disabled={busy} color={C.amber}>Create class</BigButton>
            </div>
          </div>
        </div>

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
                  {u.role === "TEACHER" && (
                    <>
                      {u.certPassed ? (
                        <Chip color={C.teal}>certified</Chip>
                      ) : u.certAttempts >= 2 ? (
                        <Chip color={C.coral}>quiz locked</Chip>
                      ) : (
                        <Chip color="#B25E02">quiz: {2 - u.certAttempts} attempt{2 - u.certAttempts === 1 ? "" : "s"} left</Chip>
                      )}
                      <button
                        onClick={() => resetCert(u.id, u.name)}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-extrabold"
                        style={{ background: "#F6F2FA", color: C.violet }}
                        title="Give this teacher two fresh attempts"
                      >
                        <RotateCcw size={12} /> Reset quiz
                      </button>
                    </>
                  )}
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
      </Section>

      {/* ---------------- 2. the microscope ---------------- */}
      <Section
        icon={<Users size={20} color={C.teal} />}
        kicker="Center microscope"
        title="Teachers, classes and every student"
        badge={`${teachers.length || stats?.teachers || 0} teachers - ${students.length || stats?.students || 0} students`}
        open={open.micro}
        onToggle={() => toggle("micro")}
      >
        {!tClasses ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : (
          <div className="grid gap-3">
            {teachers.map((t) => {
              const mine = tClasses.filter((c) => c.teacher === t.name);
              return <TeacherBranch key={t.id} teacher={t} mine={mine} speakingMap={speakingMap} />;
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
                      <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                        <span className="text-sm font-extrabold" style={{ color: C.ink }}>{s.name}</span>
                        <span className="text-xs font-bold" style={{ color: C.soft }}>{s.email}</span>
                        <Chip color={C.coral}>unassigned</Chip>
                        <select
                          value={assignSel[s.id] || ""}
                          onChange={(e) => setAssignSel({ ...assignSel, [s.id]: e.target.value })}
                          className="rounded-lg border-2 px-2 py-1 text-xs font-extrabold outline-none"
                          style={{ borderColor: C.line, color: C.ink }}
                        >
                          <option value="">pick a class</option>
                          {(classList ?? []).map((c) => (
                            <option key={c.code} value={c.code}>{c.code} - {c.name}</option>
                          ))}
                        </select>
                        <button
                          onClick={() => assignStudent(s.id)}
                          disabled={!assignSel[s.id] || busy}
                          className="rounded-lg px-3 py-1 text-xs font-extrabold text-white disabled:opacity-50"
                          style={{ background: C.teal }}
                        >
                          Place in class
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </Section>

      {/* ---------------- 3. communication hub ---------------- */}
      <Section
        icon={<Mail size={20} color={C.violet} />}
        kicker="From the center to every desk"
        title="Communication hub"
        badge={pendingComm + openChanges > 0 ? `${pendingComm + openChanges} waiting` : "all clear"}
        open={open.comm}
        onToggle={() => toggle("comm")}
      >
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl p-4" style={{ background: "#F6F2FA" }}>
          <span className="text-sm font-extrabold" style={{ color: C.ink }}>Send a popup to a student:</span>
          <select value={commStudent} onChange={(e) => setCommStudent(e.target.value)} className="min-w-[220px] rounded-xl border-2 px-3 py-2 text-sm font-bold outline-none" style={{ borderColor: C.line, color: C.ink }}>
            <option value="">Choose the student</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>{s.name}{s.classes.length ? ` (${s.classes.join(", ")})` : ""}</option>
            ))}
          </select>
          <button onClick={() => sendReq("FEEDBACK")} disabled={busy} className="rounded-xl px-4 py-2 text-sm font-extrabold text-white" style={{ background: C.violet }}>
            Ask for feedback
          </button>
          <button onClick={() => sendReq("SESSION")} disabled={busy} className="inline-flex items-center gap-1 rounded-xl px-4 py-2 text-sm font-extrabold text-white" style={{ background: C.teal }}>
            <CalendarDays size={15} /> Invite to book classes
          </button>
          <span className="text-xs font-bold" style={{ color: C.soft }}>
            The popup appears on the student's account within seconds. They can book as many classes and hours as they need, and their booked classes appear below.
          </span>
        </div>

        {!comm ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : (
          <div className="grid gap-5">
            {/* booked classes: the real bookings, from the popup or their own panel */}
            <div>
              <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest" style={{ color: C.soft }}>
                <CalendarDays size={13} /> Booked classes ({comm.bookings.length})
              </div>
              <div className="grid gap-2">
                {comm.bookings.map((b) => (
                  <div key={b.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                    <span className="text-sm font-extrabold" style={{ color: C.ink }}>{b.studentName}</span>
                    <Chip color={C.teal}>with {b.teacherName}</Chip>
                    <Chip color={C.amber}>{fmtSlot(b.preferredAt)}</Chip>
                    <Chip color={b.source === "INVITE" ? C.violet : C.teal}>{b.source === "INVITE" ? "from your invitation" : "booked on their own"}</Chip>
                    <button onClick={() => cancelBooking(b.id)} className="ml-auto rounded-lg px-2.5 py-1 text-xs font-extrabold" style={{ background: "#FFEAE2", color: C.coral }}>
                      Cancel
                    </button>
                  </div>
                ))}
                {comm.bookings.length === 0 && <p className="font-bold" style={{ color: C.soft }}>No booked classes yet. Send an invitation, and the student can book as many classes as they need.</p>}
              </div>
            </div>

            {/* booking invitations */}
            <div>
              <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest" style={{ color: C.soft }}>
                <CalendarDays size={13} /> Booking invitations ({comm.sessions.length})
              </div>
              <div className="grid gap-2">
                {comm.sessions.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                    <span className="text-sm font-extrabold" style={{ color: C.ink }}>{s.studentName}</span>
                    <Chip color={C.teal}>with {s.teacherName}</Chip>
                    {s.status === "DONE" ? (
                      <Chip color={C.amber}>answered: {s.preferredAt ? fmtSlot(s.preferredAt) : ""}</Chip>
                    ) : (
                      <Chip color="#B25E02">waiting for the student to book their classes</Chip>
                    )}
                    {s.note && <span className="text-xs font-bold" style={{ color: C.soft }}>Note: {s.note}</span>}
                  </div>
                ))}
                {comm.sessions.length === 0 && <p className="font-bold" style={{ color: C.soft }}>No invitations yet.</p>}
              </div>
            </div>

            {/* requested feedback answers - eyes only */}
            <div>
              <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest" style={{ color: C.soft }}>
                <Lock size={13} /> Requested feedback, eyes only ({comm.feedback.filter((f) => f.response).length})
              </div>
              <div className="grid gap-2">
                {comm.feedback.map((f) => (
                  <div key={f.id} className="rounded-xl bg-white px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold" style={{ color: C.ink }}>{f.studentName}</span>
                      {f.response ? (
                        <>
                          <Chip color={C.violet}>teacher {f.response.teacherScore}/5</Chip>
                          <Chip color={C.teal}>curriculum {f.response.curriculumScore}/5</Chip>
                          <Chip color={C.amber}>atmosphere {f.response.atmosphereScore}/5</Chip>
                          <span className="ml-auto text-xs font-bold" style={{ color: C.soft }}>{new Date(f.response.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Manila" })}</span>
                        </>
                      ) : (
                        <Chip color="#B25E02">popup sent, answer pending</Chip>
                      )}
                    </div>
                    {f.response?.comment && <div className="mt-1 text-sm font-bold" style={{ color: C.ink }}>{f.response.comment}</div>}
                  </div>
                ))}
                {comm.feedback.length === 0 && <p className="font-bold" style={{ color: C.soft }}>No feedback requests yet.</p>}
              </div>
            </div>

            {/* teacher change requests */}
            <div>
              <div className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest" style={{ color: C.soft }}>
                <Users size={13} /> Teacher change requests ({comm.changes.length})
              </div>
              <div className="rounded-xl px-3 py-2 text-xs font-extrabold" style={{ background: "#FDF6EA", color: "#B25E02" }}>
                Confidential reasons. Only you can read these; teachers never see them.
              </div>
              <div className="mt-2 grid gap-2">
                {comm.changes.map((c) => (
                  <div key={c.id} className="rounded-xl bg-white px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold" style={{ color: C.ink }}>{c.studentName}</span>
                      <Chip color={C.coral}>leaving {c.currentTeacherName}</Chip>
                      <Chip color={c.status === "OPEN" ? "#B25E02" : C.teal}>{c.status.toLowerCase()}</Chip>
                      <span className="ml-auto text-xs font-bold" style={{ color: C.soft }}>{new Date(c.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Manila" })}</span>
                      {c.status === "OPEN" && (
                        <button onClick={() => resolveChange(c.id)} className="rounded-lg px-2.5 py-1 text-xs font-extrabold" style={{ background: "#E4F2EE", color: C.teal }}>
                          Mark resolved
                        </button>
                      )}
                    </div>
                    <div className="mt-1 text-sm font-bold" style={{ color: C.ink }}>{c.reason}</div>
                  </div>
                ))}
                {comm.changes.length === 0 && <p className="font-bold" style={{ color: C.soft }}>No teacher change requests.</p>}
              </div>
            </div>
          </div>
        )}
      </Section>

      {/* ---------------- 4. class logs ---------------- */}
      <Section
        icon={<NotebookPen size={20} color={C.teal} />}
        kicker="What was taught"
        title="Class logs (all teachers)"
        badge={`${logs?.length ?? "?"} entries`}
        open={open.logs}
        onToggle={() => toggle("logs")}
      >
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
      </Section>

      {/* ---------------- 5. confidential feedback ---------------- */}
      <Section
        icon={<Lock size={20} color={C.violet} />}
        kicker="Eyes only: yours"
        title="Confidential student feedback"
        badge={`${feedbacks?.length ?? "?"} notes`}
        open={open.voice}
        onToggle={() => toggle("voice")}
      >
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
                  <span className="ml-auto text-xs font-bold" style={{ color: C.soft }}>{new Date(f.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Manila" })}</span>
                </div>
                <div className="text-sm font-bold" style={{ color: C.ink }}>{f.comment}</div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* ---------------- 6. center analytics ---------------- */}
      {stats && (
        <Section
          icon={<BarChart3 size={20} color={C.amber} />}
          kicker="Center averages and the live feed"
          title="Center analytics"
          badge={`${stats.fullDiagnosticCount} full diagnostics`}
          open={open.charts}
          onToggle={() => toggle("charts")}
        >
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

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl p-4" style={{ border: `1px solid ${C.line}` }}>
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
            </div>
            <div className="rounded-2xl p-4" style={{ border: `1px solid ${C.line}` }}>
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
            </div>
          </div>

          <div className="mt-5">
            <SectionTitle kicker="Live feed" title="Recent attempts" />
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
          </div>
        </Section>
      )}
    </div>
  );
}

// ---------------- collapsible container ----------------
function Section({
  icon,
  kicker,
  title,
  badge,
  open,
  onToggle,
  children,
}: {
  icon: React.ReactNode;
  kicker: string;
  title: string;
  badge: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <Card className="mt-4 overflow-hidden">
      <button onClick={onToggle} className="flex w-full items-center gap-3 px-6 py-4 text-left transition-colors hover:bg-black/[0.02]">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{ background: "#FDF6EA" }}>
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-extrabold uppercase tracking-widest" style={{ color: C.coral }}>{kicker}</span>
          <span className="block text-lg font-black leading-tight" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color: C.ink }}>{title}</span>
        </span>
        <Chip color={C.soft}>{badge}</Chip>
        <ChevronDown size={20} color={C.soft} className="shrink-0 transition-transform duration-200" style={{ transform: open ? "rotate(180deg)" : "none" }} />
      </button>
      {open && <div className="border-t px-6 pb-6 pt-4" style={{ borderColor: C.line }}>{children}</div>}
    </Card>
  );
}

// ---------------- microscope: teacher -> class -> student ----------------
function TeacherBranch({
  teacher,
  mine,
  speakingMap,
}: {
  teacher: AdminUser;
  mine: TClass[];
  speakingMap: Record<string, { level: number; teacher: string } | null>;
}) {
  const [open, setOpen] = useState(false);
  const studentCount = mine.reduce((s, c) => s + c.students.length, 0);
  return (
    <div className="rounded-2xl border-2" style={{ borderColor: open ? C.teal : C.line, background: open ? "#F6FBF9" : "#F6F2FA" }}>
      <button onClick={() => setOpen(!open)} className="flex w-full flex-wrap items-center gap-2 px-4 py-3 text-left">
        <ChevronDown size={16} color={C.soft} className="shrink-0 transition-transform" style={{ transform: open ? "rotate(180deg)" : "none" }} />
        <span className="text-sm font-black" style={{ color: C.ink }}>{teacher.name}</span>
        <Chip color={C.violet}>{mine.length} class{mine.length === 1 ? "" : "es"}</Chip>
        <Chip color={C.teal}>{studentCount} student{studentCount === 1 ? "" : "s"}</Chip>
        <Chip color={teacher.certPassed ? C.teal : teacher.certAttempts >= 2 ? C.coral : "#B25E02"}>
          {teacher.certPassed ? "certified" : teacher.certAttempts >= 2 ? "quiz locked" : "quiz pending"}
        </Chip>
        <span className="ml-auto text-xs font-bold" style={{ color: C.soft }}>{open ? "close" : "open"}</span>
      </button>
      {open && (
        <div className="px-4 pb-4">
          {mine.length === 0 && <div className="text-xs font-bold" style={{ color: C.soft }}>No classes assigned yet.</div>}
          {mine.map((c) => (
            <ClassBranch key={c.id} cls={c} speakingMap={speakingMap} />
          ))}
        </div>
      )}
    </div>
  );
}

function ClassBranch({ cls, speakingMap }: { cls: TClass; speakingMap: Record<string, { level: number; teacher: string } | null> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3 rounded-xl border" style={{ borderColor: C.line, background: "#fff" }}>
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left">
        <ChevronDown size={14} color={C.soft} className="shrink-0 transition-transform" style={{ transform: open ? "rotate(180deg)" : "none" }} />
        <span className="text-sm font-extrabold" style={{ color: C.ink }}>{cls.name}</span>
        <Chip color={C.violet}>Code: {cls.code}</Chip>
        <span className="ml-auto text-xs font-bold" style={{ color: C.soft }}>{cls.students.length} student{cls.students.length === 1 ? "" : "s"}</span>
      </button>
      {open && (
        <div className="px-3 pb-3">
          <div className="grid gap-2">
            {cls.students.length === 0 && <div className="text-xs font-bold" style={{ color: C.soft }}>No students yet.</div>}
            {cls.students.map((st) => {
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
