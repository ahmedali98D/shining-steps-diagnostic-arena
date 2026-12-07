import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api";

// Students submit confidential feedback about their classes and teachers.
// This is visible ONLY to the center admin - no teacher-facing endpoint exists.

export async function POST(req: NextRequest) {
  try {
    const student = await requireRole("STUDENT");
    const body = await req.json();
    const rating = Math.round(Number(body.rating));
    const comment = String(body.comment || "").trim();

    if (!(rating >= 1 && rating <= 5)) return fail("Give a rating from 1 to 5 stars");
    if (comment.length < 3) return fail("Please write a short note");

    let classId: string | null = body.classId ? String(body.classId) : null;
    let teacherId: string | null = body.teacherId ? String(body.teacherId) : null;
    if (!classId) {
      const en = await db.enrollment.findFirst({
        where: { studentId: student.id },
        include: { class: { select: { id: true, teacherId: true } } },
      });
      if (en) {
        classId = en.class.id;
        teacherId = en.class.teacherId;
      }
    }

    await db.feedback.create({
      data: { studentId: student.id, classId, teacherId, rating, comment: comment.slice(0, 2000) },
    });
    return ok({ submitted: true });
  } catch (err) {
    return handleError(err);
  }
}
