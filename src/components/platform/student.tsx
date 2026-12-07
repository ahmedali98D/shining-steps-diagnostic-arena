"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, Flame, History, Lock, LogOut, Mic, Play, RefreshCcw, Rocket, Star, Trophy } from "lucide-react";
import { BigButton, Bar, Card, C, Chip, Ladder, Mascot, Ring, SectionTitle, SkillChip, Spinner, api } from "./kit";
import { SKILLS, SKILL_META, Skill } from "@/lib/questions/types";
import { BADGES, RANKS, badgeDef, rankFor } from "@/lib/gamification";

const SYSTEM_SKILLS: Skill[] = ["reading", "listening", "writing"];

// Everything on the booking popup runs in center time (Philippines, GMT+8),
// so the teacher availability matches no matter where the student lives.
const CENTER_OFFSET_MIN = 8 * 60;

interface AttemptSummary {
  id: string;
  mode: string;
  overallLevel: number | null;
  fluencyPct: number | null;
  bandCode: string | null;
  startRef: string | null;
  xpEarned: number;
  correctCount: number;
  totalCount: number;
  accuracyPct: number;
  finishedAt: string | null;
  progressPct: number | null;
  skills?: { skill: Skill; continuous: number; accuracy: number; source?: string; assessedBy?: string }[];
  provisional?: boolean;
}

interface Me {
  user: { id: string; name: string; role: string; xp: number; streak: number };
  badges: string[];
  classes: { id: string; name: string; code: string; teacher: string }[];
}

interface Inbox {
  feedbackReq: { id: string; message: string } | null;
  sessionReq: { id: string; note: string; teacherName: string } | null;
  availability: { weekday: number; startMin: number; endMin: number }[];
  slotStart: number;
  slotEnd: number;
}

function centerWeekday(dateStr: string): number {
  // weekday of the chosen calendar date in center time (GMT+8)
  return new Date(`${dateStr}T00:00:00+08:00`).getUTCDay();
}

function centerSlotIso(dateStr: string, minutes: number): string {
  // the exact instant of "dateStr at HH:MM center time" as a UTC ISO string
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hh = String(h).padStart(2, "0");
  const mm = String(m).padStart(2, "0");
  return new Date(`${dateStr}T${hh}:${mm}:00+08:00`).toISOString();
}

function prettySlot(iso: string): string {
  const d = new Date(new Date(iso).getTime() + CENTER_OFFSET_MIN * 60 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")} at ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")} center time`;
}

export default function StudentHome({
  me,
  onStart,
  onOpenAttempt,
  onSignOut,
}: {
  me: Me;
  onStart: (mode: "FULL" | Skill, startLevel?: number) => void;
  onOpenAttempt: (id: string) => void;
  onSignOut: () => void;
}) {
  const [attempts, setAttempts] = useState<AttemptSummary[] | null>(null);
  const [view, setView] = useState<"home" | "history">("home");
  const [rating, setRating] = useState(0);
  const [fbText, setFbText] = useState("");
  const [fbMsg, setFbMsg] = useState("");
  const [fbBusy, setFbBusy] = useState(false);
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const dismissedRef = useRef<Set<string>>(new Set());
  const [tcReason, setTcReason] = useState("");
  const [tcMsg, setTcMsg] = useState("");
  const [tcBusy, setTcBusy] = useState(false);

  const load = useCallback(() => {
    api<AttemptSummary[]>("/api/attempts", undefined, "GET").then((res) => {
      if (res.ok && res.data) setAttempts(res.data);
      else setAttempts([]);
    });
  }, []);

  const pollInbox = useCallback(() => {
    api<Inbox>("/api/student/inbox", undefined, "GET").then((res) => {
      if (res.ok && res.data) setInbox(res.data);
      else setInbox({ feedbackReq: null, sessionReq: null, availability: [], slotStart: 420, slotEnd: 1260 });
    });
  }, []);

  useEffect(load, [load]);
  useEffect(() => {
    pollInbox();
    const t = setInterval(pollInbox, 15000);
    return () => clearInterval(t);
  }, [pollInbox]);

  const sendFeedback = async () => {
    setFbBusy(true);
    setFbMsg("");
    const res = await api<{ submitted: boolean }>("/api/student/feedback", { rating, comment: fbText });
    setFbBusy(false);
    if (res.ok) {
      setFbMsg("Thank you! Your note is safely with Mr. Ahmed only.");
      setFbText("");
      setRating(0);
    } else setFbMsg(res.error || "Could not send the feedback");
  };

  const sendTeacherChange = async () => {
    setTcBusy(true);
    setTcMsg("");
    const res = await api<{ submitted: boolean }>("/api/student/teacher-change", { reason: tcReason });
    setTcBusy(false);
    if (res.ok) {
      setTcMsg("Sent. Only Mr. Ahmed will read your reason, and he will talk with you about it.");
      setTcReason("");
    } else setTcMsg(res.error || "Could not send the request");
  };

  const user = me.user;
  const rank = rankFor(user.xp);
  const lastFull = attempts?.find((a) => a.mode === "FULL");
  const fluency = lastFull?.fluencyPct ?? null;
  const overall = lastFull?.overallLevel ?? null;

  const skillOf = (s: Skill) => lastFull?.skills?.find((x) => x.skill === s);

  // which popup shows first: feedback, then booking
  const showFeedbackPopup = Boolean(inbox?.feedbackReq && !dismissedRef.current.has(inbox.feedbackReq.id));
  const showSessionPopup = Boolean(inbox?.sessionReq && !showFeedbackPopup && !dismissedRef.current.has(inbox.sessionReq.id));

  const closePopup = (id: string) => {
    dismissedRef.current.add(id);
    setInbox((b) => (b ? { ...b } : b));
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      {/* popups from the center */}
      {inbox?.feedbackReq && showFeedbackPopup && (
        <FeedbackPopup
          req={inbox.feedbackReq}
          onClose={() => closePopup(inbox.feedbackReq!.id)}
          onDone={() => {
            if (inbox.feedbackReq) closePopup(inbox.feedbackReq.id);
            pollInbox();
          }}
        />
      )}
      {inbox?.sessionReq && showSessionPopup && (
        <SessionPopup
          req={inbox.sessionReq}
          inbox={inbox}
          onClose={() => closePopup(inbox.sessionReq!.id)}
          onDone={() => {
            if (inbox.sessionReq) closePopup(inbox.sessionReq.id);
            pollInbox();
          }}
        />
      )}

      {/* top bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Mascot size={54} />
          <div>
            <div className="text-lg font-black" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color: C.ink }}>
              Hi {user.name.split(" ")[0]}!
            </div>
            <div className="flex items-center gap-2 text-xs font-extrabold" style={{ color: C.soft }}>
              <Star size={13} color={C.amber} /> {rank.current.name} - {user.xp} XP
              {rank.next && <span style={{ color: C.coral }}> (next: {rank.next.name} at {rank.next.min} XP)</span>}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Chip color={C.coral}><Flame size={13} /> {user.streak} day streak</Chip>
          <button onClick={() => setView(view === "home" ? "history" : "home")} className="rounded-xl px-3 py-2 text-sm font-extrabold" style={{ background: "#EFE3D3", color: C.ink }}>
            <History size={15} className="mr-1 inline" />
            {view === "home" ? "My history" : "Dashboard"}
          </button>
          <button onClick={onSignOut} className="rounded-xl px-3 py-2 text-sm font-extrabold" style={{ background: "#FFEAE2", color: C.coral }}>
            <LogOut size={15} className="mr-1 inline" /> Sign out
          </button>
        </div>
      </div>

      {view === "home" ? (
        <>
          {/* hero row */}
          <div className="grid gap-4 md:grid-cols-3">
            <Card className="p-6 text-center md:col-span-1">
              <Ring
                pct={fluency ?? 0}
                color={fluency !== null ? "#15857A" : "#B9A98F"}
                sub={fluency !== null ? "of fluent English" : "take your first diagnostic"}
              />
              <div className="mt-1 font-black" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color: C.ink }}>
                {fluency !== null ? `Level ${overall} climber` : "Ready for takeoff"}
              </div>
              {lastFull && <div className="text-xs font-bold" style={{ color: C.soft }}>{lastFull.bandCode?.replace("_", " ").toLowerCase()} last run</div>}
              {lastFull && (
                <a href="/api/student/report" className="mt-3 inline-block rounded-xl px-3 py-2 text-xs font-extrabold text-white" style={{ background: C.coral }}>
                  My parent report (PDF)
                </a>
              )}
            </Card>

            <Card className="p-6 md:col-span-2">
              <SectionTitle kicker="Your mission" title="Climb the Fluency Ladder" />
              <Ladder current={overall ?? 0} compact />
              <div className="mt-3 flex flex-wrap gap-3">
                <BigButton onClick={() => onStart("FULL", 3)} color={C.coral}>
                  <Rocket size={20} /> {fluency === null ? "Start my first full diagnostic" : "New full diagnostic"}
                </BigButton>
              </div>
              {fluency === null && (
                <div className="mt-3 rounded-2xl p-3" style={{ background: "#FDF6EA", border: `1px dashed ${C.line}` }}>
                  <div className="text-xs font-extrabold" style={{ color: C.soft }}>
                    First time? Pick the step that feels right. The ladder will still move you up or down to find your true level.
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      onClick={() => onStart("FULL", 0)}
                      className="rounded-xl border-2 px-3 py-2 text-sm font-extrabold transition-all hover:scale-105"
                      style={{ borderColor: C.coral, color: C.coral, background: `${C.coral}0F` }}
                    >
                      I am just starting
                    </button>
                    <button
                      onClick={() => onStart("FULL", 3)}
                      className="rounded-xl border-2 px-3 py-2 text-sm font-extrabold transition-all hover:scale-105"
                      style={{ borderColor: C.teal, color: C.teal, background: `${C.teal}0F` }}
                    >
                      I know some English
                    </button>
                    <button
                      onClick={() => onStart("FULL", 6)}
                      className="rounded-xl border-2 px-3 py-2 text-sm font-extrabold transition-all hover:scale-105"
                      style={{ borderColor: C.violet, color: C.violet, background: `${C.violet}0F` }}
                    >
                      I know English well
                    </button>
                  </div>
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {SYSTEM_SKILLS.map((s) => (
                  <button
                    key={s}
                    onClick={() => onStart(s)}
                    className="rounded-xl border-2 px-3 py-2 text-sm font-extrabold transition-all hover:scale-105"
                    style={{ borderColor: SKILL_META[s].color, color: SKILL_META[s].color, background: `${SKILL_META[s].color}0F` }}
                  >
                    <Play size={13} className="mr-1 inline" /> Quick {SKILL_META[s].label} check
                  </button>
                ))}
                <span
                  className="rounded-xl border-2 border-dashed px-3 py-2 text-sm font-extrabold"
                  style={{ borderColor: SKILL_META.speaking.color, color: SKILL_META.speaking.color }}
                  title="Speaking is assessed live by your teacher-examiner"
                >
                  <Mic size={13} className="mr-1 inline" /> Speaking: live interview with your teacher
                </span>
              </div>
            </Card>
          </div>

          {/* skill cards */}
          <Card className="mt-5 p-6">
            <SectionTitle kicker="Pillar by pillar" title="Your four skills" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {SKILLS.map((s) => {
                const m = SKILL_META[s];
                const sk = skillOf(s);
                const isTeacherAssessed = sk?.source === "teacher" && sk.continuous > 0;
                const isPending = s === "speaking" && !isTeacherAssessed;
                return (
                  <div key={s} className="min-w-0 rounded-2xl p-4" style={{ background: m.soft, border: `1px solid ${C.line}` }}>
                    <div className="flex items-center justify-between">
                      <SkillChip skill={s} />
                      <span className="text-sm font-black" style={{ color: m.color }}>
                        {isTeacherAssessed ? `L${sk!.continuous}` : sk ? `L${sk.continuous}` : s === "speaking" ? "live" : "-"}
                      </span>
                    </div>
                    <div className="mt-2">
                      <Bar pct={sk && !(s === "speaking" && !isTeacherAssessed) ? Math.round(sk.accuracy * 100) : 0} color={m.color} />
                    </div>
                    <div className="mt-1 text-[11px] font-bold" style={{ color: C.soft }}>
                      {isPending ? "Book your live interview - your teacher scores fluency, pronunciation, vocabulary, grammar, comprehension and conversation" : m.blurb}
                    </div>
                    {isTeacherAssessed && sk?.assessedBy && (
                      <div className="mt-1 text-[10px] font-extrabold" style={{ color: m.color }}>
                        Live interview by {sk.assessedBy}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {lastFull && lastFull.provisional && (
              <div className="mt-4 rounded-2xl px-4 py-3 text-sm font-bold" style={{ background: "#FFF3D6", color: "#B25E02" }}>
                Your placement is provisional: three pillars are measured digitally. After your live speaking interview, your overall level and fluency percent finalize automatically.
              </div>
            )}
          </Card>

          {/* badges */}
          <Card className="mt-5 p-6">
            <SectionTitle kicker="Your collection" title="Badges" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {BADGES.map((b) => {
                const owned = me.badges.includes(b.code);
                return (
                  <div
                    key={b.code}
                    className="rounded-2xl p-3 text-center transition-transform"
                    style={{ background: owned ? "#FFF3D6" : "#F5EFE6", border: `1px solid ${C.line}`, opacity: owned ? 1 : 0.55 }}
                    title={b.desc}
                  >
                    <Trophy size={22} className="mx-auto" color={owned ? "#E8A200" : "#B9A98F"} />
                    <div className="mt-1 text-xs font-black" style={{ color: C.ink }}>{b.name}</div>
                    <div className="text-[10px] font-bold" style={{ color: C.soft }}>{b.desc}</div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* latest attempt */}
          {attempts && attempts.length > 0 && (
            <Card className="mt-5 p-6">
              <SectionTitle kicker="Latest" title="Your most recent result" />
              <button onClick={() => onOpenAttempt(attempts[0].id)} className="flex w-full items-center gap-3 rounded-2xl p-4 text-left transition-all hover:scale-[1.01]" style={{ background: "#FDF6EA", border: `1px solid ${C.line}` }}>
                <Mascot size={44} />
                <div className="flex-1">
                  <div className="font-extrabold" style={{ color: C.ink }}>
                    {attempts[0].mode === "FULL" ? "Full diagnostic" : `${attempts[0].mode} quick check`} - {attempts[0].accuracyPct}% accuracy
                  </div>
                  <div className="text-xs font-bold" style={{ color: C.soft }}>
                    {attempts[0].fluencyPct !== null ? `${attempts[0].fluencyPct}% of fluent English` : ""} {attempts[0].progressPct !== null ? `- ${attempts[0].progressPct >= 0 ? "+" : ""}${attempts[0].progressPct} vs previous` : ""}
                  </div>
                </div>
                <Chip color={C.teal}>+{attempts[0].xpEarned} XP</Chip>
              </button>
              {attempts[0].mode === "FULL" && (
                <div className="mt-3">
                  <a href="/api/student/report" className="inline-block rounded-xl px-4 py-2 text-sm font-extrabold text-white" style={{ background: C.coral }}>
                    Download my one-page report to share at home
                  </a>
                </div>
              )}
            </Card>
          )}

          {/* rank ladder */}
          <Card className="mt-5 p-6">
            <SectionTitle kicker="XP ranks" title={`You are a ${rank.current.name}`} />
            <div className="flex flex-wrap gap-2">
              {RANKS.map((rk) => (
                <Chip key={rk.name} color={user.xp >= rk.min ? C.teal : "#B9A98F"}>{rk.name} ({rk.min})</Chip>
              ))}
            </div>
          </Card>

          {/* confidential feedback */}
          <Card className="mt-5 p-6">
            <div className="flex items-center gap-2">
              <Lock size={20} color={C.violet} />
              <SectionTitle kicker="Private note to the center" title="Your class feedback" />
            </div>
            <div className="rounded-2xl px-4 py-3 text-sm font-bold" style={{ background: "#F6F2FA", color: "#6B4FA0" }}>
              <Lock size={13} className="mr-1 inline" /> Confidential: only the center admin, Mr. Ahmed, can read this. Your teachers cannot see it.
            </div>
            <div className="mt-3">
              <div className="mb-1 text-xs font-extrabold" style={{ color: C.soft }}>How are your classes going?</div>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} onClick={() => setRating(n)} className="p-1" title={`${n} star${n > 1 ? "s" : ""}`}>
                    <Star size={26} color={n <= rating ? "#E8A200" : "#D8CBB8"} fill={n <= rating ? "#FFC53D" : "none"} />
                  </button>
                ))}
              </div>
            </div>
            <textarea value={fbText} onChange={(e) => setFbText(e.target.value)} rows={3} placeholder="Tell the center what you think: the lessons, the teacher, what helps you, what could be better..." className="mt-3 w-full rounded-2xl border-2 px-4 py-3 font-bold outline-none" style={{ borderColor: C.line, color: C.ink }} />
            <div className="mt-2 flex items-center gap-3">
              <BigButton onClick={sendFeedback} disabled={fbBusy || rating === 0} color={C.violet}>Send privately</BigButton>
              {fbMsg && <span className="text-sm font-bold" style={{ color: fbMsg.startsWith("Thank") ? C.teal : C.coral }}>{fbMsg}</span>}
            </div>
          </Card>

          {/* teacher change request */}
          <Card className="mt-5 p-6">
            <div className="flex items-center gap-2">
              <History size={20} color={C.teal} />
              <SectionTitle kicker="Your comfort comes first" title="Thinking about a different teacher?" />
            </div>
            <div className="rounded-2xl px-4 py-3 text-sm font-bold" style={{ background: "#FDF6EA", color: "#B25E02" }}>
              <Lock size={13} className="mr-1 inline" /> Your reason is confidential. Only Mr. Ahmed reads it. Your teachers never see it, and it will never affect your grades.
            </div>
            <textarea value={tcReason} onChange={(e) => setTcReason(e.target.value)} rows={3} placeholder="Write your reason in your own words. A few honest sentences are perfect..." className="mt-3 w-full rounded-2xl border-2 px-4 py-3 font-bold outline-none" style={{ borderColor: C.line, color: C.ink }} />
            <div className="mt-2 flex items-center gap-3">
              <BigButton onClick={sendTeacherChange} disabled={tcBusy || tcReason.trim().length < 10} color={C.teal}>Send to Mr. Ahmed</BigButton>
              {tcMsg && <span className="text-sm font-bold" style={{ color: tcMsg.startsWith("Sent") ? C.teal : C.coral }}>{tcMsg}</span>}
            </div>
          </Card>
        </>
      ) : (
        /* history */
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <SectionTitle kicker="Progress over time" title="My history" />
            <button onClick={load} className="rounded-xl px-3 py-2 text-sm font-extrabold" style={{ background: "#EFE3D3", color: C.ink }}>
              <RefreshCcw size={14} className="mr-1 inline" /> Refresh
            </button>
          </div>
          {!attempts ? (
            <div className="flex justify-center py-8"><Spinner /></div>
          ) : attempts.length === 0 ? (
            <div className="py-8 text-center">
              <Mascot size={90} mood="think" />
              <p className="mt-2 font-bold" style={{ color: C.soft }}>No results yet - your first ladder report is waiting for you!</p>
            </div>
          ) : (
            <div className="grid gap-3">
              {attempts.map((a, i) => (
                <button
                  key={a.id}
                  onClick={() => onOpenAttempt(a.id)}
                  className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border-2 p-4 text-left transition-all hover:scale-[1.01]"
                  style={{ borderColor: C.line, background: i === 0 ? "#FDF6EA" : "#fff" }}
                >
                  <span className="font-black text-lg" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color: a.mode === "FULL" ? C.teal : C.violet }}>
                    {a.mode === "FULL" ? `L${a.overallLevel ?? "-"}` : a.mode.slice(0, 4).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-extrabold" style={{ color: C.ink }}>
                      {a.mode === "FULL" ? "Full diagnostic" : `${a.mode} quick check`} - {a.accuracyPct}% accuracy
                      {a.progressPct !== null && (
                        <span style={{ color: a.progressPct >= 0 ? C.teal : C.coral }}>
                          {" "}({a.progressPct >= 0 ? "+" : ""}{a.progressPct} pts)
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs font-bold" style={{ color: C.soft }}>
                      {a.startRef || ""}
                    </div>
                  </div>
                  <Chip color={C.coral}>+{a.xpEarned} XP</Chip>
                  <span className="text-xs font-bold" style={{ color: C.soft }}>
                    {a.finishedAt ? new Date(a.finishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : ""}
                  </span>
                </button>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

// ---------------- popup: requested feedback ----------------
function FeedbackPopup({ req, onClose, onDone }: { req: { id: string; message: string }; onClose: () => void; onDone: () => void }) {
  const [teacherScore, setTeacherScore] = useState(0);
  const [curriculumScore, setCurriculumScore] = useState(0);
  const [atmosphereScore, setAtmosphereScore] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError("");
    const res = await api<{ submitted: boolean }>("/api/student/inbox", {
      type: "FEEDBACK",
      requestId: req.id,
      teacherScore,
      curriculumScore,
      atmosphereScore,
      comment,
    });
    setBusy(false);
    if (res.ok) setSent(true);
    else setError(res.error || "Could not send");
  };

  return (
    <Overlay>
      <Card className="w-full max-w-lg p-6">
        {sent ? (
          <div className="py-4 text-center">
            <Mascot size={92} mood="cheer" />
            <div className="mt-2 text-lg font-black" style={{ color: C.teal }}>Thank you! Your answers flew to Mr. Ahmed.</div>
            <p className="mt-1 text-sm font-bold" style={{ color: C.soft }}>They are confidential: teachers never see them.</p>
            <div className="mt-4"><BigButton onClick={onDone} color={C.teal}>Back to my dashboard</BigButton></div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <Mascot size={48} mood="cheer" />
              <div>
                <div className="text-lg font-black" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color: C.ink }}>A quick mission from the center!</div>
                <div className="text-xs font-extrabold" style={{ color: C.soft }}>Mr. Ahmed wants to hear from you.</div>
              </div>
            </div>
            <p className="mt-3 rounded-2xl px-4 py-3 text-sm font-bold" style={{ background: "#F6F2FA", color: C.ink }}>{req.message}</p>
            <div className="mt-3 grid gap-3">
              <StarRow label="Your teacher" score={teacherScore} setScore={setTeacherScore} />
              <StarRow label="The lessons and materials" score={curriculumScore} setScore={setCurriculumScore} />
              <StarRow label="The class atmosphere" score={atmosphereScore} setScore={setAtmosphereScore} />
            </div>
            <div className="mt-3 rounded-2xl px-3 py-2 text-xs font-extrabold" style={{ background: "#F6F2FA", color: "#6B4FA0" }}>
              <Lock size={12} className="mr-1 inline" /> Confidential: only Mr. Ahmed reads this. Your teachers never see it.
            </div>
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} placeholder="Anything you want to tell the center? A few words are enough..." className="mt-3 w-full rounded-2xl border-2 px-4 py-3 font-bold outline-none" style={{ borderColor: C.line, color: C.ink }} />
            {error && <p className="mt-2 text-sm font-bold" style={{ color: C.coral }}>{error}</p>}
            <div className="mt-4 flex items-center gap-3">
              <BigButton onClick={submit} disabled={busy || !teacherScore || !curriculumScore || !atmosphereScore || comment.trim().length < 3} color={C.violet}>
                {busy ? "Sending..." : "Send my answers"}
              </BigButton>
              <button onClick={onClose} className="text-sm font-extrabold underline" style={{ color: C.soft }}>Maybe later</button>
            </div>
          </>
        )}
      </Card>
    </Overlay>
  );
}

function StarRow({ label, score, setScore }: { label: string; score: number; setScore: (n: number) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="min-w-[190px] text-sm font-extrabold" style={{ color: C.ink }}>{label}</span>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => setScore(n)} className="p-0.5" title={`${n} star${n > 1 ? "s" : ""}`}>
            <Star size={24} color={n <= score ? "#E8A200" : "#D8CBB8"} fill={n <= score ? "#FFC53D" : "none"} />
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------- popup: session booking with dimmed unavailable slots ----------------
function SessionPopup({ req, inbox, onClose, onDone }: { req: { id: string; note: string; teacherName: string }; inbox: Inbox; onClose: () => void; onDone: () => void }) {
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);
  const weekday = date ? centerWeekday(date) : null;
  const window = weekday !== null ? inbox.availability.find((a) => a.weekday === weekday) || null : null;

  const slots: number[] = [];
  for (let m = inbox.slotStart; m <= inbox.slotEnd; m += 30) slots.push(m);

  const pickable = (m: number) => Boolean(window && m >= window.startMin && m < window.endMin);

  const label = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

  const submit = async () => {
    if (!date || slot === null) return;
    setBusy(true);
    setError("");
    const res = await api<{ submitted: boolean }>("/api/student/inbox", {
      type: "SESSION",
      requestId: req.id,
      slot: centerSlotIso(date, slot),
      note,
    });
    setBusy(false);
    if (res.ok) setSent(true);
    else setError(res.error || "Could not send");
  };

  return (
    <Overlay>
      <Card className="max-h-[92vh] w-full max-w-xl overflow-y-auto p-6">
        {sent ? (
          <div className="py-4 text-center">
            <Mascot size={92} mood="cheer" />
            <div className="mt-2 text-lg font-black" style={{ color: C.teal }}>Your preferred time is on its way!</div>
            <p className="mt-1 text-sm font-bold" style={{ color: C.soft }}>
              {date && slot !== null ? `You picked ${date} at ${label(slot)} center time. The center will confirm your session with ${req.teacherName}.` : ""}
            </p>
            <div className="mt-4"><BigButton onClick={onDone} color={C.teal}>Back to my dashboard</BigButton></div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <Mascot size={48} mood="cheer" />
              <div>
                <div className="text-lg font-black" style={{ fontFamily: "var(--font-baloo), 'Baloo 2', sans-serif", color: C.ink }}>Time to book your session!</div>
                <div className="text-xs font-extrabold" style={{ color: C.soft }}>Pick a date and a time that suit you with {req.teacherName}.</div>
              </div>
            </div>
            {req.note && <p className="mt-3 rounded-2xl px-4 py-3 text-sm font-bold" style={{ background: "#E4F2EE", color: C.ink }}>{req.note}</p>}

            <div className="mt-4">
              <div className="mb-1 text-xs font-extrabold" style={{ color: C.soft }}>1. Choose a day</div>
              <input
                type="date"
                value={date}
                min={todayStr}
                onChange={(e) => {
                  setDate(e.target.value);
                  setSlot(null);
                }}
                className="rounded-xl border-2 px-3 py-2 text-sm font-bold outline-none"
                style={{ borderColor: C.line, color: C.ink }}
              />
            </div>

            {date && (
              <div className="mt-4">
                <div className="mb-1 text-xs font-extrabold" style={{ color: C.soft }}>2. Choose a time (center time, Philippines GMT+8)</div>
                {window ? (
                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                    {slots.map((m) => {
                      const ok = pickable(m);
                      const chosen = slot === m;
                      return (
                        <button
                          key={m}
                          disabled={!ok}
                          title={ok ? `Book ${label(m)}` : "Sorry, your teacher is not available at this time"}
                          onClick={() => setSlot(m)}
                          className="rounded-lg px-1 py-2 text-[11px] font-extrabold"
                          style={{
                            background: chosen ? C.teal : ok ? "#E4F2EE" : "#F1EAE0",
                            color: chosen ? "#fff" : ok ? C.teal : "#B9A98F",
                            border: `1px solid ${chosen ? C.teal : ok ? C.teal : C.line}`,
                            cursor: ok ? "pointer" : "not-allowed",
                            opacity: ok ? 1 : 0.55,
                          }}
                        >
                          {label(m)}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl px-3 py-3 text-sm font-bold" style={{ background: "#FFEAE2", color: C.coral }}>
                    Sorry, your teacher is not available on this day. Try another day.
                  </div>
                )}
                <div className="mt-1 text-[11px] font-bold" style={{ color: C.soft }}>
                  Lit slots are free. Dimmed slots are outside your teacher's hours.
                </div>
              </div>
            )}

            <div className="mt-4">
              <div className="mb-1 text-xs font-extrabold" style={{ color: C.soft }}>3. Anything the center should know? (optional)</div>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="e.g. after my football training on Wednesdays..." className="w-full rounded-2xl border-2 px-4 py-3 font-bold outline-none" style={{ borderColor: C.line, color: C.ink }} />
            </div>

            {error && <p className="mt-2 text-sm font-bold" style={{ color: C.coral }}>{error}</p>}
            <div className="mt-4 flex items-center gap-3">
              <BigButton onClick={submit} disabled={busy || !date || slot === null} color={C.teal}>
                <CalendarDays size={18} /> {busy ? "Sending..." : "Send my preferred time"}
              </BigButton>
              <button onClick={onClose} className="text-sm font-extrabold underline" style={{ color: C.soft }}>Maybe later</button>
            </div>
          </>
        )}
      </Card>
    </Overlay>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
      {children}
    </div>
  );
}

void badgeDef;
