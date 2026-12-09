import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api";

// Sole Admin only: reset a teacher's certification attempts so they can
// retake the quiz (ideally after re-reading the booklet and the guide).

export async function POST(req: NextRequest) {
  try {
    await requireRole("ADMIN");
    const body = await req.json();
    const userId = String(body?.userId || "").trim();
    if (!userId) return fail("Choose the teacher");

    const teacher = await db.user.findUnique({ where: { id: userId }, select: { id: true, role: true, name: true } });
    if (!teacher || teacher.role !== "TEACHER") return fail("That account is not a teacher");

    await db.user.update({
      where: { id: userId },
      data: { certPassed: false, certAttempts: 0 },
    });
    return ok({ reset: true, name: teacher.name });
  } catch (err) {
    return handleError(err);
  }
}
