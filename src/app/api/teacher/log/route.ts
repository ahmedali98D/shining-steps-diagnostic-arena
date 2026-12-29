import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireCertifiedTeacher } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api";
import { respectfulName } from "@/lib/names";

// Teachers keep a running log of what they teach in every class session.
// PATCH lets the owning teacher (or the Admin) correct an entry after the
// fact - names, dates, wording - so the record stays accurate.

export async function GET() {
  try {
    const teacher = await requireCertifiedTeacher();
    const where = teacher.role === "TEACHER" ? { teacherId: teacher.id } : {};
    const logs = await db.classLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        class: { select: { name: true, code: true } },
        teacher: { select: { name: true } },
      },
    });
    return ok(
      logs.map((l) => ({
        id: l.id,
        logDate: l.logDate,
        content: l.content,
        createdAt: l.createdAt,
        className: l.class.name,
        classCode: l.class.code,
        teacherName: respectfulName(l.teacher.name),
      }))
    );
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const teacher = await requireCertifiedTeacher();
    const body = await req.json();
    const classId = String(body.classId || "").trim();
    const logDate = String(body.logDate || "").trim();
    const content = String(body.content || "").trim();

    if (!classId) return fail("Choose the class");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(logDate)) return fail("Pick the lesson date");
    if (content.length < 3) return fail("Write what you taught (a few words is fine)");

    const cls = await db.class.findUnique({ where: { id: classId } });
    if (!cls) return fail("That class was not found");
    if (teacher.role === "TEACHER" && cls.teacherId !== teacher.id) return fail("That class is not yours");

    const log = await db.classLog.create({ data: { classId, teacherId: teacher.id, logDate, content: content.slice(0, 4000) } });
    return ok({ id: log.id });
  } catch (err) {
    return handleError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const teacher = await requireCertifiedTeacher();
    const body = await req.json();
    const id = String(body.id || "").trim();
    const content = String(body.content || "").trim();
    const logDate = body.logDate ? String(body.logDate).trim() : "";

    if (!id) return fail("Which log entry?");
    if (content.length < 3) return fail("Write what you taught (a few words is fine)");
    if (logDate && !/^\d{4}-\d{2}-\d{2}$/.test(logDate)) return fail("Pick a valid lesson date");

    const log = await db.classLog.findUnique({ where: { id } });
    if (!log) return fail("That log entry was not found");
    if (teacher.role === "TEACHER" && log.teacherId !== teacher.id) return fail("That log entry is not yours");

    const updated = await db.classLog.update({
      where: { id },
      data: { content: content.slice(0, 4000), ...(logDate ? { logDate } : {}) },
    });
    return ok({ id: updated.id });
  } catch (err) {
    return handleError(err);
  }
}
