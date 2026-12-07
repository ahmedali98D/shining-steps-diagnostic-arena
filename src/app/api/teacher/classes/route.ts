import { db } from "@/lib/db";
import { requireCertifiedTeacher } from "@/lib/session";
import { ok, handleError } from "@/lib/api";

export async function GET() {
  try {
    const user = await requireCertifiedTeacher();
    const isTeacher = user.role === "TEACHER";
    const classes = await db.class.findMany({
      where: isTeacher ? { teacherId: user.id } : {},
      include: {
        teacher: { select: { name: true } },
        enrollments: {
          include: {
            student: {
              select: {
                id: true,
                name: true,
                email: true,
                xp: true,
                streak: true,
                attempts: {
                  where: { status: "COMPLETED" },
                  orderBy: { finishedAt: "desc" },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });

    return ok(
      classes.map((c) => ({
        id: c.id,
        name: c.name,
        code: c.code,
        teacher: c.teacher.name,
        students: c.enrollments.map((e) => {
          const last = e.student.attempts[0];
          return {
            id: e.student.id,
            name: e.student.name,
            email: e.student.email,
            xp: e.student.xp,
            streak: e.student.streak,
            lastAttempt: last
              ? {
                  id: last.id,
                  mode: last.mode,
                  fluencyPct: last.fluencyPct,
                  overallLevel: last.overallLevel,
                  bandCode: last.bandCode,
                  finishedAt: last.finishedAt,
                }
              : null,
          };
        }),
      }))
    );
  } catch (err) {
    return handleError(err);
  }
}
