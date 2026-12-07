import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { ok, handleError } from "@/lib/api";

// The Sole Admin reads every class log on the platform.

export async function GET() {
  try {
    await requireRole("ADMIN");
    const logs = await db.classLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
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
        teacherName: l.teacher.name,
      }))
    );
  } catch (err) {
    return handleError(err);
  }
}
