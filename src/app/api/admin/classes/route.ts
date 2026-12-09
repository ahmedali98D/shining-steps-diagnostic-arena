import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { ok, fail, handleError } from "@/lib/api";

// The Sole Admin creates classes and owns the join codes.
// Teachers can no longer create classes themselves.

export async function GET() {
  try {
    await requireRole("ADMIN");
    const classes = await db.class.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        code: true,
        teacher: { select: { name: true, email: true } },
        enrollments: { select: { studentId: true } },
      },
    });
    return ok(
      classes.map((c) => ({
        id: c.id,
        name: c.name,
        code: c.code,
        teacher: c.teacher.name,
        teacherEmail: c.teacher.email,
        students: c.enrollments.length,
      }))
    );
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireRole("ADMIN");
    const body = await req.json();
    const name = String(body.name || "").trim();
    const code = String(body.code || "").trim().toUpperCase();
    const teacherId = String(body.teacherId || "").trim();

    if (name.length < 2) return fail("Give the class a name");
    if (!/^[A-Z0-9]{4,10}$/.test(code)) return fail("Class code must be 4 to 10 letters or numbers");
    if (!teacherId) return fail("Choose the teacher for this class");

    const teacher = await db.user.findUnique({ where: { id: teacherId } });
    if (!teacher || teacher.role === "STUDENT") return fail("That teacher was not found");

    const exists = await db.class.findUnique({ where: { code } });
    if (exists) return fail("That class code is already taken");

    const cls = await db.class.create({ data: { name, code, teacherId } });
    return ok({ id: cls.id, name: cls.name, code: cls.code });
  } catch (err) {
    return handleError(err);
  }
}
