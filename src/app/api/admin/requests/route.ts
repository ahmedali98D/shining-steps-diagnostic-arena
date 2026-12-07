import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api";

// Communication hub: the Sole Admin sends two kinds of requests to a student
// (feedback about their class, and session booking) and reads everything that
// comes back, including confidential teacher-change reasons. Teachers have no
// endpoint that reaches any of this data.

export async function GET() {
  try {
    await requireRole("ADMIN");

    const [feedback, sessions, changes] = await Promise.all([
      db.feedbackRequest.findMany({
        orderBy: { createdAt: "desc" },
        take: 60,
        include: {
          student: { select: { name: true } },
          response: { select: { teacherScore: true, curriculumScore: true, atmosphereScore: true, comment: true, createdAt: true } },
        },
      }),
      db.sessionRequest.findMany({
        orderBy: { createdAt: "desc" },
        take: 60,
        include: {
          student: { select: { name: true } },
          teacher: { select: { name: true } },
        },
      }),
      db.teacherChangeRequest.findMany({
        orderBy: { createdAt: "desc" },
        take: 60,
        include: {
          student: { select: { name: true } },
          currentTeacher: { select: { name: true } },
        },
      }),
    ]);

    return ok({
      feedback: feedback.map((f) => ({
        id: f.id,
        studentName: f.student.name,
        status: f.status,
        createdAt: f.createdAt,
        response: f.response
          ? {
              teacherScore: f.response.teacherScore,
              curriculumScore: f.response.curriculumScore,
              atmosphereScore: f.response.atmosphereScore,
              comment: f.response.comment,
              createdAt: f.response.createdAt,
            }
          : null,
      })),
      sessions: sessions.map((s) => ({
        id: s.id,
        studentName: s.student.name,
        teacherName: s.teacher.name,
        status: s.status,
        preferredAt: s.preferredAt,
        note: s.note,
        createdAt: s.createdAt,
      })),
      changes: changes.map((c) => ({
        id: c.id,
        studentName: c.student.name,
        currentTeacherName: c.currentTeacher.name,
        reason: c.reason,
        status: c.status,
        createdAt: c.createdAt,
      })),
    });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireRole("ADMIN");
    const body = await req.json();
    const type = String(body?.type || "").toUpperCase();
    const studentId = String(body?.studentId || "").trim();
    if (!studentId) return fail("Choose the student");

    const student = await db.user.findUnique({ where: { id: studentId }, select: { id: true, role: true, name: true } });
    if (!student || student.role !== "STUDENT") return fail("That account is not a student");

    if (type === "FEEDBACK") {
      const existing = await db.feedbackRequest.findFirst({ where: { studentId, status: "PENDING" } });
      if (existing) return fail(`A feedback request is already waiting for ${student.name}`);
      const fr = await db.feedbackRequest.create({
        data: {
          studentId,
          message:
            "The center would love to hear from you. How are your classes going so far: your teacher, the lessons and materials, and the overall atmosphere?",
        },
      });
      return ok({ sent: true, kind: "FEEDBACK", id: fr.id });
    }

    if (type === "SESSION") {
      const enrollment = await db.enrollment.findFirst({
        where: { studentId },
        include: { class: { select: { teacherId: true } } },
      });
      const teacherId = enrollment?.class?.teacherId;
      if (!teacherId) return fail(`${student.name} has no class teacher yet. Place them in a class first.`);
      const existing = await db.sessionRequest.findFirst({ where: { studentId, status: "PENDING" } });
      if (existing) return fail(`A session booking request is already waiting for ${student.name}`);
      const sr = await db.sessionRequest.create({
        data: { studentId, teacherId, note: "Pick the date and time that suit you best for your upcoming session." },
      });
      return ok({ sent: true, kind: "SESSION", id: sr.id });
    }

    return fail("Unknown request type");
  } catch (err) {
    return handleError(err);
  }
}

// Sole Admin can close a teacher-change request once it has been handled.
export async function PATCH(req: NextRequest) {
  try {
    await requireRole("ADMIN");
    const body = await req.json();
    const id = String(body?.id || "").trim();
    if (!id) return fail("Missing request id");
    const tcr = await db.teacherChangeRequest.findUnique({ where: { id } });
    if (!tcr) return fail("Request not found");
    await db.teacherChangeRequest.update({ where: { id }, data: { status: "RESOLVED" } });
    return ok({ resolved: true });
  } catch (err) {
    return handleError(err);
  }
}
