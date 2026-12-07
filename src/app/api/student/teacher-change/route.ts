import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api";

// A student asks to change teachers. The reason is confidential:
// it is readable by the Sole Admin only, never by any teacher.

export async function POST(req: NextRequest) {
  try {
    const student = await requireRole("STUDENT");
    const body = await req.json();
    const reason = String(body?.reason || "").trim();
    if (reason.length < 10) return fail("Please explain your reason in at least a few words");

    const open = await db.teacherChangeRequest.findFirst({ where: { studentId: student.id, status: "OPEN" } });
    if (open) return fail("You already have an open request. Mr. Ahmed will read it soon.");

    const enrollment = await db.enrollment.findFirst({
      where: { studentId: student.id },
      include: { class: { select: { teacherId: true } } },
    });
    if (!enrollment?.class?.teacherId) return fail("You are not placed in a class yet");

    await db.teacherChangeRequest.create({
      data: { studentId: student.id, currentTeacherId: enrollment.class.teacherId, reason: reason.slice(0, 2000) },
    });
    return ok({ submitted: true });
  } catch (err) {
    return handleError(err);
  }
}
