"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CheckCheck, ClipboardList, LogOut, Mic, NotebookPen, RefreshCcw, ShieldCheck, Users } from "lucide-react";
import { BigButton, Bar, Card, C, Chip, Mascot, SectionTitle, SkillChip, Spinner, api } from "./kit";
import { SKILL_META, Skill } from "@/lib/questions/types";
import { CRITERIA, CRITERIA_ANCHORS, cefrOfLevel, kitFor } from "@/lib/interviewKits";

interface ClassData {
  id: string;
  name: string;
  code: string;
  teacher: string;
  students: {
    id: string;
    name: string;
    email: string;
    xp: number;
    streak: number;
    lastAttempt: { id: string; mode: string; fluencyPct: number | null; overallLevel: number | null; bandCode: string | null; finishedAt: string | null } | null;
  }[];
}

interface PendingReview {
  id: string;
  attemptId: string;
  studentName: string;
  level: number;
  openText: string | null;
  createdAt: string;
}

interface SpeakingStudent {
  id: string;
  name: string;
  email: string;
  lastOverallLevel: number | null;
  speaking: {
    level: number;
    kitLevel: number;
    criteria: Record<string, number>;
    notes: string;
    teacher: string;
    createdAt: string;
  } | null;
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

interface BookingRow {
  id: string;
  preferredAt: string;
  source: string;
  createdAt: string;
  studentName: string;
}

interface CertStatus {
  needed: boolean;
  passed: boolean;
  attempts: number;
  remaining: number;
  locked: boolean;
  questions: { id: number; question: string; options: string[] }[];
}

interface CertResult {
  passed: boolean;
  score: number | null;
  total?: number;
  attempts: number;
  remaining: number;
  locked: boolean;
  corrections?: { id: number; correct: boolean; why: string }[];
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// 12-hour clock, the way people actually say it: "7 AM", "7:30 PM", "12 PM"
const shortLabel = (m: number) => {
  const h24 = Math.floor(m / 60);
  const mm = m % 60;
  const ampm = h24 < 12 ? "AM" : "PM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return mm === 0 ? `${h12} ${ampm}` : `${h12}:${String(mm).padStart(2, "0")} ${ampm}`;
};

// 12-hour labels with minutes for the availability editor, e.g. "7:00 AM", "10:00 PM"
const timeLabel = (m: number) => {
  const h24 = Math.floor(m / 60);
  const ampm = h24 < 12 ? "AM" : "PM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m % 60).padStart(2, "0")} ${ampm}`;
};

const TIME_OPTIONS: { min: number; label: string }[] = (() => {
  const out: { min: number; label: string }[] = [];
  for (let m = 6 * 60; m <= 22 * 60; m += 30) {
    out.push({ min: m, label: timeLabel(m) });
  }
  return out;
})();

// A booked class is one full hour, in center time (GMT+8).
// "Mon 29 Dec, 7 PM to 8 PM center time, one full hour"
function prettyBooking(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 8 * 60 * 60 * 1000);
  const start = d.getUTCHours() * 60 + d.getUTCMinutes();
  return `${DAYS[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}, ${shortLabel(start)} to ${shortLabel(start + 60)} center time, one full hour`;
}

export default function TeacherHome({ name, onSignOut, onOpenAttempt }: { name: string; onSignOut: () => void; onOpenAttempt: (id: string) => void }) {
  const [cert, setCert] = useState<CertStatus | null>(null);

  useEffect(() => {
    api<CertStatus>("/api/teacher/cert", undefined, "GET").then((r) => {
      setCert(r.ok && r.data ? r.data : { needed: true, passed: false, attempts: 0, remaining: 2, locked: false, questions: [] });
    });
  }, []);

  if (!cert) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (cert.needed) {
    return (
      <CertGate
        name={name}
        initial={cert}
        onPass={() => setCert({ ...cert, needed: false, passed: true })}
        onSignOut={onSignOut}
      />
    );
  }

  return <TeacherDesk name={name} onSignOut={onSignOut} onOpenAttempt={onOpenAttempt} />;
}

// ---------------- certification gate ----------------
function CertGate({ name, initial, onPass, onSignOut }: { name: string; initial: CertStatus; onPass: () => void; onSignOut: () => void }) {
  const [status, setStatus] = useState<CertStatus>(initial);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<CertResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const answered = status.questions.filter((q) => answers[q.id] !== undefined).length;
  const allAnswered = status.questions.length > 0 && answered === status.questions.length;

  const submit = async () => {
    setBusy(true);
    setError("");
    const res = await api<CertResult>("/api/teacher/cert", { answers });
    setBusy(false);
    if (res.ok && res.data) {
      setResult(res.data);
    } else {
      setError(res.error || "Could not submit the quiz");
    }
  };

  const reload = async () => {
    setBusy(true);
    const res = await api<CertStatus>("/api/teacher/cert", undefined, "GET");
    setBusy(false);
    if (res.ok && res.data) {
      setStatus(res.data);
      setAnswers({});
      setResult(null);
    }
  };

  if (result) {
    if (result.passed) {
      return (
        <div className="mx-auto mt-10 max-w-2xl px-4">
          <Card className="p-8 text-center">
            <Mascot size={100} mood="cheer" />
            <h2 className="mt-3 text-2xl font-black" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color: C.teal }}>
              Certified. Welcome to the Teacher Desk, {name.split(" ")[0]}.
            </h2>
            <p className="mt-2 text-sm font-bold" style={{ color: C.soft }}>
              You scored {result.score}/{result.total}. You understand the Shining Steps academic system, the DDA, the books and the speaking interview.
            </p>
            <div className="mt-5 flex justify-center">
              <BigButton onClick={onPass} color={C.teal}>Enter the Teacher Desk <CheckCheck size={18} /></BigButton>
            </div>
          </Card>
        </div>
      );
    }

    if (result.locked) {
      return (
        <div className="mx-auto mt-10 max-w-2xl px-4">
          <Card className="p-8 text-center">
            <Mascot size={100} mood="think" />
            <div className="mt-3 inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-extrabold" style={{ background: "#FFEAE2", color: C.coral }}>
              <ShieldCheck size={14} /> Certification not granted
            </div>
            <h2 className="mt-3 text-xl font-black" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color: C.ink }}>
              You are not ready to teach with Shining Steps Academy yet.
            </h2>
            <p className="mt-3 text-sm font-bold leading-relaxed" style={{ color: C.soft }}>
              Thank you for your effort and for the two attempts you have given the certification. The result is clear: at this time, you are not ready to teach with Shining Steps Academy. This is not a judgment of your character; it is the professional standard that protects every student placed in your care.
            </p>
            <p className="mt-2 text-sm font-bold leading-relaxed" style={{ color: C.soft }}>
              Please study the Shining Steps Teacher Training Booklet and the DDA Platform Guide seriously. When you feel truly prepared, ask the Admin to reset your attempts, then try again.
            </p>
            <div className="mt-5 flex justify-center">
              <BigButton onClick={onSignOut} color={C.coral}>Sign out</BigButton>
            </div>
          </Card>
        </div>
      );
    }

    // failed, but one attempt remains
    const wrong = (result.corrections || []).filter((c) => !c.correct);
    return (
      <div className="mx-auto mt-10 max-w-2xl px-4">
        <Card className="p-8">
          <div className="text-center">
            <Mascot size={90} mood="think" />
            <h2 className="mt-2 text-xl font-black" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color: C.coral }}>
              Not yet certified: {result.score}/{result.total}
            </h2>
            <p className="mt-2 text-sm font-bold" style={{ color: C.soft }}>
              The pass mark is 10 of {result.total}. Please re-read the Shining Steps Teacher Training Booklet and the DDA Platform Guide carefully before your second and final attempt.
            </p>
          </div>
          {wrong.length > 0 && (
            <div className="mt-4 grid gap-2">
              {wrong.map((w) => (
                <div key={w.id} className="rounded-xl px-3 py-2 text-sm font-bold" style={{ background: "#FFF3D6", color: "#B25E02" }}>
                  Question {w.id}: {w.why}
                </div>
              ))}
            </div>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <BigButton onClick={reload} disabled={busy} color={C.coral}>
              <RefreshCcw size={16} /> I have re-read. Retake the quiz ({result.remaining} attempt{result.remaining === 1 ? "" : "s"} left)
            </BigButton>
          </div>
        </Card>
      </div>
    );
  }

  // quiz screen
  if (status.locked || status.questions.length === 0) {
    return (
      <div className="mx-auto mt-10 max-w-2xl px-4">
        <Card className="p-8 text-center">
          <Mascot size={90} mood="think" />
          <h2 className="mt-2 text-xl font-black" style={{ color: C.ink }}>Certification not granted</h2>
          <div className="mt-3 rounded-2xl p-4 text-left text-sm font-bold leading-relaxed" style={{ background: "#FDF6EA", color: C.ink, border: `1px solid ${C.line}` }}>
            <p>
              Dear colleague, we sincerely appreciate the time and effort you invested in both attempts, and we are grateful for your interest in joining the Shining Steps Academy teaching team.
            </p>
            <p className="mt-2">
              The certification assessment exists for one reason only: our students deserve a teacher who has fully absorbed the Shining Steps academic system, the Digital Diagnostic Assessment, the ladder of books, and the live speaking interview. The pass mark of 10 out of 12 reflects the standard we hold ourselves to at the center.
            </p>
            <p className="mt-2">
              After careful review, we must respectfully inform you that, at this time, you are not yet ready to teach under the Shining Steps name, and the teacher desk remains closed. This is not a judgment of your character or your potential; it is a matter of academic readiness.
            </p>
            <p className="mt-2">
              The path forward is clear: study the Teacher Training Booklet and the DDA Platform Guide from cover to cover, take notes, and test yourself against their content. When you feel genuinely prepared, write to the Admin and ask for your certification attempts to be reset. We look forward to welcoming you properly prepared.
            </p>
            <p className="mt-2" style={{ color: C.soft }}>
              With respect and encouragement,<br />
              Mr. Ahmed Ali, ESL Center at PCLICK, Inc., Panglao, Bohol
            </p>
          </div>
          <div className="mt-4"><BigButton onClick={onSignOut} color={C.coral}>Sign out</BigButton></div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Card className="p-6">
        <div className="flex items-center gap-3">
          <Mascot size={54} color={C.violet} />
          <div>
            <div className="text-lg font-black" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color: C.ink }}>Shining Steps Teacher Certification</div>
            <div className="text-xs font-extrabold" style={{ color: C.soft }}>One quiz, two attempts, before your first sign-in to the desk.</div>
          </div>
        </div>
        <div className="mt-4 rounded-2xl p-4 text-sm font-bold leading-relaxed" style={{ background: "#F6F2FA", color: C.ink }}>
          Welcome, {name.split(" ")[0]}. Before you meet your first class, the center needs to know that you truly understand how we work: the Shining Steps academic system, the Digital Diagnostic Assessment (DDA), the books, and above all the live speaking interview.
          You have <b>{status.remaining} attempt{status.remaining === 1 ? "" : "s"}</b> and the pass mark is <b>10 of {status.questions.length}</b>. If an attempt is not enough, re-read the Teacher Training Booklet and the DDA Platform Guide carefully, then try again. Take your time; nothing is timed.
        </div>

        <div className="mt-5 grid gap-4">
          {status.questions.map((q, qi) => (
            <div key={q.id} className="rounded-2xl border-2 p-4" style={{ borderColor: C.line, background: "#fff" }}>
              <div className="text-sm font-extrabold" style={{ color: C.ink }}>
                {qi + 1}. {q.question}
              </div>
              <div className="mt-2 grid gap-1.5">
                {q.options.map((opt, oi) => {
                  const picked = answers[q.id] === oi;
                  return (
                    <button
                      key={oi}
                      onClick={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                      className="flex items-start gap-2 rounded-xl border-2 px-3 py-2 text-left text-sm font-bold transition-all"
                      style={{
                        borderColor: picked ? C.violet : C.line,
                        background: picked ? "#F6F2FA" : "#fff",
                        color: C.ink,
                      }}
                    >
                      <span className="mt-0.5 inline-block h-3.5 w-3.5 shrink-0 rounded-full border-2" style={{ borderColor: picked ? C.violet : C.line, background: picked ? C.violet : "#fff" }} />
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <BigButton onClick={submit} disabled={!allAnswered || busy} color={C.violet}>
            {busy ? "Checking..." : "Submit my certification attempt"}
          </BigButton>
          <span className="text-sm font-bold" style={{ color: allAnswered ? C.teal : C.soft }}>
            {allAnswered ? "All questions answered." : `Answered ${answered} of ${status.questions.length}.`}
          </span>
        </div>
        {error && <p className="mt-2 text-sm font-bold" style={{ color: C.coral }}>{error}</p>}
      </Card>
    </div>
  );
}

// ---------------- the desk itself ----------------
function TeacherDesk({ name, onSignOut, onOpenAttempt }: { name: string; onSignOut: () => void; onOpenAttempt: (id: string) => void }) {
  const [classes, setClasses] = useState<ClassData[] | null>(null);
  const [pending, setPending] = useState<PendingReview[] | null>(null);
  const [speakingStudents, setSpeakingStudents] = useState<SpeakingStudent[] | null>(null);
  const [myLogs, setMyLogs] = useState<LogRow[] | null>(null);
  const [bookings, setBookings] = useState<BookingRow[] | null>(null);
  const [logClass, setLogClass] = useState("");
  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [logContent, setLogContent] = useState("");
  const [logMsg, setLogMsg] = useState("");
  const [logBusy, setLogBusy] = useState(false);

  const load = useCallback(() => {
    api<ClassData[]>("/api/teacher/classes", undefined, "GET").then((r) => setClasses(r.ok && r.data ? r.data : []));
    api<PendingReview[]>("/api/teacher/review", undefined, "GET").then((r) => setPending(r.ok && r.data ? r.data : []));
    api<SpeakingStudent[]>("/api/teacher/speaking", undefined, "GET").then((r) => setSpeakingStudents(r.ok && r.data ? r.data : []));
    api<LogRow[]>("/api/teacher/log", undefined, "GET").then((r) => setMyLogs(r.ok && r.data ? r.data : []));
    api<BookingRow[]>("/api/teacher/bookings", undefined, "GET").then((r) => setBookings(r.ok && r.data ? r.data : []));
  }, []);

  useEffect(load, [load]);

  const saveLog = async () => {
    setLogBusy(true);
    setLogMsg("");
    const res = await api<{ id: string }>("/api/teacher/log", { classId: logClass, logDate, content: logContent });
    setLogBusy(false);
    if (res.ok) {
      setLogMsg("Saved to the class log.");
      setLogContent("");
      load();
    } else setLogMsg(res.error || "Could not save the log");
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Mascot size={50} color={C.violet} />
          <div>
            <div className="text-lg font-black" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color: C.ink }}>Teacher Desk</div>
            <div className="text-xs font-extrabold" style={{ color: C.soft }}>Welcome, {name} - certified</div>
          </div>
        </div>
        <button onClick={onSignOut} className="rounded-xl px-3 py-2 text-sm font-extrabold" style={{ background: "#FFEAE2", color: C.coral }}>
          <LogOut size={15} className="mr-1 inline" /> Sign out
        </button>
      </div>

      {/* pending writing reviews */}
      <Card className="p-6">
        <div className="flex items-center gap-2">
          <ClipboardList color={C.coral} />
          <SectionTitle kicker="Writing tasks waiting" title="Pending reviews" />
        </div>
        {!pending ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : pending.length === 0 ? (
          <p className="py-4 text-center font-bold" style={{ color: C.soft }}>Nothing waiting - every Big Task has been reviewed.</p>
        ) : (
          <div className="grid gap-3">
            {pending.map((p) => (
              <ReviewRow key={p.id} item={p} onDone={load} />
            ))}
          </div>
        )}
      </Card>

      {/* speaking interviews */}
      <Card className="mt-5 p-6">
        <div className="flex items-center gap-2">
          <Mic color={C.violet} />
          <SectionTitle kicker="The fourth pillar, assessed live" title="Speaking interviews" />
        </div>
        <p className="mb-3 text-sm font-bold" style={{ color: C.soft }}>
          Run a one-to-one interview with the adaptive kit, score the six criteria (0 to 4), and the platform computes the speaking level and finalizes the student's overall placement.
        </p>
        {!speakingStudents ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : (
          <SpeakingPanel students={speakingStudents} onDone={load} />
        )}
      </Card>

      {/* class log */}
      <Card className="mt-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <NotebookPen color={C.teal} />
            <SectionTitle kicker="What was taught" title="Class log" />
          </div>
          <a href="/api/class-log/pdf" className="rounded-lg px-3 py-1.5 text-xs font-extrabold text-white" style={{ background: C.teal }}>
            Download PDF
          </a>
        </div>
        <p className="mb-3 text-sm font-bold" style={{ color: C.soft }}>
          Record what you teach in every session. The Admin reads these logs, students see them in their own board, and you can download the whole story as a neat PDF.
        </p>
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl p-3" style={{ background: "#FDF6EA" }}>
          <select value={logClass} onChange={(e) => setLogClass(e.target.value)} className="rounded-xl border-2 px-3 py-2 text-sm font-bold outline-none" style={{ borderColor: C.line, color: C.ink }}>
            <option value="">Choose the class</option>
            {(classes ?? []).map((cl) => (
              <option key={cl.id} value={cl.id}>{cl.name} ({cl.code})</option>
            ))}
          </select>
          <input type="date" value={logDate} onChange={(e) => setLogDate(e.target.value)} className="rounded-xl border-2 px-3 py-2 text-sm font-bold outline-none" style={{ borderColor: C.line, color: C.ink }} />
          <input value={logContent} onChange={(e) => setLogContent(e.target.value)} placeholder="What did you teach? e.g. Level 2 Unit 1, past tense practice" className="min-w-[240px] flex-1 rounded-xl border-2 px-3 py-2 text-sm font-bold outline-none" style={{ borderColor: C.line, color: C.ink }} />
          <BigButton onClick={saveLog} disabled={logBusy} color={C.teal}>Save log</BigButton>
          {logMsg && <span className="text-sm font-bold" style={{ color: logMsg === "Saved to the class log." ? C.teal : C.coral }}>{logMsg}</span>}
        </div>
        {!myLogs ? null : myLogs.length === 0 ? (
          <p className="py-2 text-center font-bold" style={{ color: C.soft }}>No entries yet - log your first session above.</p>
        ) : (
          <div className="grid gap-2">
            {myLogs.map((l) => (
              <div key={l.id} className="rounded-xl bg-white px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                <div className="text-xs font-extrabold" style={{ color: C.violet }}>{l.logDate} - {l.className} ({l.classCode})</div>
                <div className="text-sm font-bold" style={{ color: C.ink }}>{l.content}</div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* booked classes: hours your students reserved with you */}
      <Card className="mt-5 p-6">
        <div className="flex items-center gap-2">
          <CalendarDays color={C.teal} />
          <SectionTitle kicker="Hours your students reserved" title="Booked classes" />
        </div>
        {!bookings ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : bookings.length === 0 ? (
          <p className="py-2 text-center font-bold" style={{ color: C.soft }}>
            No booked classes yet. Keep your availability up to date below, and your students can book the hours they need.
          </p>
        ) : (
          <div className="grid gap-2">
            {bookings.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
                <span className="text-sm font-extrabold" style={{ color: C.ink }}>{b.studentName}</span>
                <Chip color={C.amber}>{prettyBooking(b.preferredAt)}</Chip>
                <Chip color={b.source === "INVITE" ? C.violet : C.teal}>{b.source === "INVITE" ? "from the center's invitation" : "booked on their own"}</Chip>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* availability: defines the bookable slots students can pick */}
      <Card className="mt-5 p-6">
        <div className="flex items-center gap-2">
          <CheckCheck color={C.teal} />
          <SectionTitle kicker="When students can book you" title="My availability" />
        </div>
        <p className="mb-3 text-sm font-bold" style={{ color: C.soft }}>
          Set the weekly hours when you take classes. Your students can book as many of those hours as they need, any time, and every slot outside them is dimmed with "sorry, your teacher is not available".
        </p>
        <AvailabilityPanel />
      </Card>

      {/* classes */}
      <Card className="mt-5 p-6">
        <div className="flex items-center gap-2">
          <Users color={C.teal} />
          <SectionTitle kicker="My groups" title="Classes" />
        </div>

        {!classes ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : classes.length === 0 ? (
          <p className="py-4 text-center font-bold" style={{ color: C.soft }}>
            No classes yet - the center admin sets up your class and shares the join code.
          </p>
        ) : (
          <div className="grid gap-4">
            {classes.map((cl) => (
              <div key={cl.id} className="min-w-0 rounded-2xl p-4" style={{ background: "#FDF6EA", border: `1px solid ${C.line}` }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-black text-lg" style={{ color: C.ink }}>{cl.name}</div>
                  <div className="flex items-center gap-2">
                    <a href={`/api/class-log/pdf?classId=${cl.id}`} className="rounded-lg px-3 py-1.5 text-xs font-extrabold text-white" style={{ background: C.violet }}>
                      Class log PDF
                    </a>
                    <Chip color={C.violet}>Join code: {cl.code}</Chip>
                  </div>
                </div>
                <div className="mt-3 grid gap-2">
                  {cl.students.length === 0 && <div className="text-sm font-bold" style={{ color: C.soft }}>No students joined yet.</div>}
                  {cl.students.map((st) => (
                    <div key={st.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-white px-3 py-2.5" style={{ border: `1px solid ${C.line}` }}>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-extrabold" style={{ color: C.ink }}>{st.name}</div>
                        <div className="text-xs font-bold" style={{ color: C.soft }}>{st.email} - {st.xp} XP - {st.streak} day streak</div>
                      </div>
                      {st.lastAttempt ? (
                        <>
                          <Chip color={C.teal}>
                            L{st.lastAttempt.overallLevel ?? "-"} - {st.lastAttempt.fluencyPct ?? 0}% fluency
                          </Chip>
                          <Chip color={st.lastAttempt.bandCode === "EXCELLENT" ? C.teal : st.lastAttempt.bandCode === "REPEAT" ? C.coral : "#E8A200"}>
                            {st.lastAttempt.bandCode?.replace("_", " ").toLowerCase()}
                          </Chip>
                          <button onClick={() => onOpenAttempt(st.lastAttempt!.id)} className="rounded-lg px-3 py-1.5 text-xs font-extrabold text-white" style={{ background: C.teal }}>
                            Open report
                          </button>
                          <a href={`/api/teacher/report/${st.id}`} className="rounded-lg px-3 py-1.5 text-xs font-extrabold text-white" style={{ background: C.coral }}>
                            Parent PDF
                          </a>
                        </>
                      ) : (
                        <Chip color="#B9A98F">No diagnostic yet</Chip>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

// ---------------- availability panel ----------------
function AvailabilityPanel() {
  const [slots, setSlots] = useState<Record<number, { startMin: number; endMin: number } | null> | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ weekday: number; startMin: number; endMin: number }[]>("/api/teacher/availability", undefined, "GET").then((r) => {
      const map: Record<number, { startMin: number; endMin: number } | null> = {};
      for (let d = 0; d < 7; d++) map[d] = null;
      if (r.ok && r.data) for (const s of r.data) map[s.weekday] = { startMin: s.startMin, endMin: s.endMin };
      setSlots(map);
    });
  }, []);

  if (!slots) return <div className="flex justify-center py-4"><Spinner /></div>;

  const setDay = (d: number, val: { startMin: number; endMin: number } | null) => {
    setSlots((s) => ({ ...(s as Record<number, { startMin: number; endMin: number } | null>), [d]: val }));
  };

  const save = async () => {
    setBusy(true);
    setMsg("");
    const payload = Object.entries(slots)
      .filter(([, v]) => v && v.endMin > v.startMin)
      .map(([d, v]) => ({ weekday: Number(d), startMin: v!.startMin, endMin: v!.endMin }));
    const res = await api<{ saved: number }>("/api/teacher/availability", { slots: payload }, "PUT");
    setBusy(false);
    if (res.ok) setMsg(`Availability saved: ${res.data?.saved ?? payload.length} day${(res.data?.saved ?? payload.length) === 1 ? "" : "s"} bookable.`);
    else setMsg(res.error || "Could not save the availability");
  };

  return (
    <div>
      <div className="grid gap-2">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
          const v = slots[d];
          return (
            <div key={d} className="flex flex-wrap items-center gap-2 rounded-xl px-3 py-2" style={{ border: `1px solid ${C.line}`, background: v ? "#E4F2EE" : "#fff" }}>
              <span className="w-24 text-sm font-extrabold" style={{ color: C.ink }}>{DAYS[d]}</span>
              <button
                onClick={() => setDay(d, v ? null : { startMin: 9 * 60, endMin: 17 * 60 })}
                className="rounded-lg px-3 py-1.5 text-xs font-extrabold"
                style={{ background: v ? C.teal : "#EFE3D3", color: v ? "#fff" : C.soft }}
              >
                {v ? "Available" : "Not available"}
              </button>
              {v && (
                <>
                  <select
                    value={v.startMin}
                    onChange={(e) => setDay(d, { ...v, startMin: Number(e.target.value) })}
                    className="rounded-lg border-2 px-2 py-1.5 text-xs font-bold outline-none"
                    style={{ borderColor: C.line, color: C.ink }}
                  >
                    {TIME_OPTIONS.map((t) => (
                      <option key={t.min} value={t.min}>{t.label}</option>
                    ))}
                  </select>
                  <span className="text-xs font-extrabold" style={{ color: C.soft }}>to</span>
                  <select
                    value={v.endMin}
                    onChange={(e) => setDay(d, { ...v, endMin: Number(e.target.value) })}
                    className="rounded-lg border-2 px-2 py-1.5 text-xs font-bold outline-none"
                    style={{ borderColor: C.line, color: C.ink }}
                  >
                    {TIME_OPTIONS.map((t) => (
                      <option key={t.min} value={t.min}>{t.label}</option>
                    ))}
                  </select>
                  {v.endMin <= v.startMin && <span className="text-xs font-extrabold" style={{ color: C.coral }}>End must be after the start</span>}
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <BigButton onClick={save} disabled={busy} color={C.teal}>{busy ? "Saving..." : "Save availability"}</BigButton>
        {msg && <span className="text-sm font-bold" style={{ color: msg.startsWith("Availability saved") ? C.teal : C.coral }}>{msg}</span>}
      </div>
    </div>
  );
}

// ---------------- speaking interview panel ----------------
function SpeakingPanel({ students, onDone }: { students: SpeakingStudent[]; onDone: () => void }) {
  const [selectedId, setSelectedId] = useState<string>("");
  const selected = students.find((s) => s.id === selectedId) || null;
  const [kitLevel, setKitLevel] = useState(3);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  const pickStudent = (s: SpeakingStudent) => {
    setSelectedId(s.id);
    setKitLevel(s.lastOverallLevel !== null ? Math.max(0, Math.min(8, Math.round(s.lastOverallLevel))) : 3);
    setScores({});
    setNotes("");
    setSavedMsg("");
  };

  const kit = kitFor(kitLevel);
  const avg = CRITERIA.reduce((s, c) => s + (scores[c.key] ?? 0), 0) / CRITERIA.length;
  const computedLevel = Math.round(avg * 2 * 10) / 10;
  const allScored = CRITERIA.every((c) => scores[c.key] !== undefined);

  const save = async () => {
    if (!selected || !allScored || busy) return;
    setBusy(true);
    const res = await api<{ level: number }>("/api/teacher/speaking", {
      studentId: selected.id,
      kitLevel,
      criteria: scores,
      notes,
    });
    setBusy(false);
    if (res.ok) {
      setSavedMsg(`Saved - speaking level ${res.data?.level} recorded for ${selected.name}. Their overall placement is now finalized.`);
      onDone();
    } else setSavedMsg(res.error || "Could not save");
  };

  return (
    <div>
      {/* student chips */}
      <div className="mb-4 flex flex-wrap gap-2">
        {students.map((s) => {
          const done = Boolean(s.speaking);
          return (
            <button
              key={s.id}
              onClick={() => pickStudent(s)}
              className="rounded-xl border-2 px-3 py-2 text-sm font-extrabold transition-all hover:scale-105"
              style={{
                borderColor: selectedId === s.id ? C.violet : C.line,
                background: selectedId === s.id ? "#EFE9F7" : "#fff",
                color: C.ink,
              }}
            >
              {s.name}
              {done ? <Chip color={C.teal}> L{s.speaking!.level}</Chip> : <Chip color={C.coral}> pending</Chip>}
            </button>
          );
        })}
        {students.length === 0 && <p className="font-bold" style={{ color: C.soft }}>No students yet.</p>}
      </div>

      {selected && (
        <div className="rounded-2xl border-2 p-4" style={{ borderColor: C.violet, background: "#FCFAFF" }}>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <span className="font-black" style={{ color: C.ink }}>Interview kit level:</span>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((lv) => (
              <button
                key={lv}
                onClick={() => setKitLevel(lv)}
                className="rounded-lg px-2.5 py-1.5 text-xs font-extrabold"
                style={{
                  background: kitLevel === lv ? C.violet : "#fff",
                  color: kitLevel === lv ? "#fff" : C.soft,
                  border: `1px solid ${kitLevel === lv ? C.violet : C.line}`,
                }}
              >
                L{lv}
              </button>
            ))}
            <Chip color={C.violet}>CEFR {kit.cefr}</Chip>
          </div>

          {/* the kit */}
          <div className="rounded-xl p-3 text-sm font-semibold" style={{ background: "#fff", border: `1px solid ${C.line}`, color: C.ink }}>
            <div className="font-black" style={{ color: C.violet }}>{kit.title}</div>
            <div className="mt-1"><b>Warm-up:</b> {kit.warmup}</div>
            <div className="mt-2 grid gap-1.5">
              {kit.prompts.map((p, i) => (
                <div key={i} className="rounded-lg p-2" style={{ background: "#FDF6EA" }}>
                  <b>{i + 1}. {p.prompt}</b>
                  <div className="text-xs font-bold" style={{ color: C.soft }}>From: {p.from}</div>
                  <div className="text-xs font-bold" style={{ color: C.violet }}>Listen for: {p.listenFor}</div>
                </div>
              ))}
            </div>
            <div className="mt-2 text-xs font-extrabold" style={{ color: C.teal }}>Move up: {kit.upCue}</div>
            <div className="mt-1 text-xs font-extrabold" style={{ color: C.coral }}>Move down: {kit.downCue}</div>
          </div>

          {/* rubric */}
          <div className="mt-3 grid gap-2">
            {CRITERIA.map((c) => (
              <div key={c.key} className="flex flex-wrap items-center gap-2">
                <span className="w-40 text-sm font-extrabold" style={{ color: C.ink }}>
                  {c.label} <span className="text-[10px] font-bold" style={{ color: C.soft }}>({c.hint})</span>
                </span>
                <div className="flex gap-1">
                  {[0, 1, 2, 3, 4].map((v) => (
                    <button
                      key={v}
                      title={CRITERIA_ANCHORS[v]}
                      onClick={() => setScores((s) => ({ ...s, [c.key]: v }))}
                      className="h-8 w-8 rounded-lg text-xs font-black"
                      style={{
                        background: (scores[c.key] ?? -1) === v ? C.violet : "#fff",
                        color: (scores[c.key] ?? -1) === v ? "#fff" : C.soft,
                        border: `1.5px solid ${(scores[c.key] ?? -1) === v ? C.violet : C.line}`,
                      }}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 text-[10px] font-bold" style={{ color: C.soft }}>
            Anchors: {CRITERIA_ANCHORS.join(" | ")}
          </div>

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Your notes for the student and the next teacher..."
            className="mt-3 w-full rounded-xl border-2 p-3 text-sm font-semibold outline-none"
            style={{ borderColor: C.line, color: C.ink }}
          />

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="rounded-xl px-4 py-2 font-black" style={{ background: "#EFE9F7", color: C.violet }}>
              Speaking level: {allScored ? computedLevel : "score all six to compute"}
            </div>
            <BigButton onClick={save} disabled={!allScored || busy} color={C.violet}>
              {busy ? "Saving..." : "Save speaking assessment"} <CheckCheck size={18} />
            </BigButton>
            {savedMsg && <span className="text-sm font-bold" style={{ color: C.teal }}>{savedMsg}</span>}
          </div>
        </div>
      )}

      {/* existing assessments */}
      <div className="mt-4 grid gap-2">
        {students.filter((s) => s.speaking).map((s) => (
          <div key={s.id} className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl bg-white px-3 py-2" style={{ border: `1px solid ${C.line}` }}>
            <span className="text-sm font-extrabold" style={{ color: C.ink }}>{s.name}</span>
            <Chip color={C.teal}>L{s.speaking!.level} ({cefrOfLevel(s.speaking!.level)})</Chip>
            <SkillChip skill={"speaking" as Skill} />
            <span className="text-xs font-bold" style={{ color: C.soft }}>
              by {s.speaking!.teacher} - kit L{s.speaking!.kitLevel} - {new Date(s.speaking!.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
            </span>
            <div className="ml-auto flex gap-1">
              {CRITERIA.map((c) => (
                <span key={c.key} className="rounded-md px-1.5 py-0.5 text-[10px] font-black" style={{ background: SKILL_META.speaking.soft, color: C.violet }}>
                  {s.speaking!.criteria[c.key]}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------- pending writing review row ----------------
function ReviewRow({ item, onDone }: { item: PendingReview; onDone: () => void }) {
  const [score, setScore] = useState("");
  const [comment, setComment] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    const res = await api("/api/teacher/review", { responseId: item.id, score: Number(score), comment });
    setBusy(false);
    if (res.ok) {
      setDone(true);
      onDone();
    }
  };

  if (done) {
    return (
      <div className="flex items-center gap-2 rounded-2xl px-4 py-3 font-extrabold" style={{ background: "#E4F2EE", color: C.teal }}>
        <CheckCheck size={18} /> Review saved for {item.studentName}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border-2 p-4" style={{ borderColor: C.line, background: "#fff" }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-extrabold" style={{ color: C.ink }}>
          {item.studentName} <span style={{ color: C.soft }}>- Level {item.level} Big Task</span>
        </div>
        <SkillChip skill={"writing" as Skill} />
      </div>
      <div className="mt-2 rounded-xl p-3 text-sm font-semibold" style={{ background: "#FFFDF8", color: C.ink, border: `1px solid ${C.line}` }}>
        {item.openText}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="number"
          min={0}
          max={100}
          value={score}
          onChange={(e) => setScore(e.target.value)}
          placeholder="0-100"
          className="w-28 rounded-xl border-2 px-3 py-2 font-extrabold outline-none"
          style={{ borderColor: C.line, color: C.ink }}
        />
        <Bar pct={Number(score) || 0} color={SKILL_META.writing.color} />
        <input
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Encouraging comment for the student..."
          className="min-w-[220px] flex-1 rounded-xl border-2 px-3 py-2 font-bold outline-none"
          style={{ borderColor: C.line, color: C.ink }}
        />
        <BigButton onClick={submit} disabled={!score || busy} color={C.teal}>{busy ? "Saving..." : "Save review"}</BigButton>
      </div>
    </div>
  );
}
