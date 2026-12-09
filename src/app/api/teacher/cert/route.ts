import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api";
import { CERT_QUESTIONS, CERT_PASS_SCORE, CERT_MAX_ATTEMPTS } from "@/lib/certQuestions";

// Teacher certification quiz.
// GET: status + questions (only while the teacher still has attempts).
// POST: grade one attempt server-side. Two attempts max, admin can reset.

export async function GET() {
  try {
    const user = await requireRole("TEACHER", "ADMIN");
    if (user.role === "ADMIN") {
      return ok({ needed: false, passed: true, attempts: 0, remaining: CERT_MAX_ATTEMPTS, locked: false, questions: [] });
    }
    const row = await db.user.findUnique({
      where: { id: user.id },
      select: { certPassed: true, certAttempts: true },
    });
    const passed = row?.certPassed ?? false;
    const attempts = row?.certAttempts ?? 0;
    const locked = !passed && attempts >= CERT_MAX_ATTEMPTS;
    return ok({
      needed: !passed,
      passed,
      attempts,
      remaining: Math.max(0, CERT_MAX_ATTEMPTS - attempts),
      locked,
      questions: !passed && !locked ? CERT_QUESTIONS.map(({ id, question, options }) => ({ id, question, options })) : [],
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireRole("TEACHER", "ADMIN");
    if (user.role === "ADMIN") return fail("The admin does not take the certification quiz", 400);

    const row = await db.user.findUnique({
      where: { id: user.id },
      select: { certPassed: true, certAttempts: true },
    });
    if (row?.certPassed) return ok({ passed: true, score: null, attempts: row.certAttempts, remaining: 0, locked: false });

    const attempts = row?.certAttempts ?? 0;
    if (attempts >= CERT_MAX_ATTEMPTS) {
      return fail(
        "Both certification attempts are used. Ask the Admin (Mr. Ahmed Ali) to reset your attempts after re-reading the booklet and the guide.",
        403
      );
    }

    const body = await req.json();
    const answers: Record<string, number> = body?.answers || {};
    let score = 0;
    const corrections: { id: number; correct: boolean; why: string }[] = [];
    for (const q of CERT_QUESTIONS) {
      const picked = typeof answers[String(q.id)] === "number" ? answers[String(q.id)] : -1;
      const good = picked === q.answer;
      if (good) score += 1;
      corrections.push({ id: q.id, correct: good, why: good ? "" : q.why });
    }

    const passed = score >= CERT_PASS_SCORE;
    const newAttempts = attempts + 1;
    await db.user.update({
      where: { id: user.id },
      data: { certAttempts: newAttempts, certPassed: passed },
    });

    return ok({
      passed,
      score,
      total: CERT_QUESTIONS.length,
      attempts: newAttempts,
      remaining: Math.max(0, CERT_MAX_ATTEMPTS - newAttempts),
      locked: !passed && newAttempts >= CERT_MAX_ATTEMPTS,
      corrections,
    });
  } catch (err) {
    return handleError(err);
  }
}
