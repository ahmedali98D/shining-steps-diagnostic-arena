import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { ok, handleError } from "@/lib/api";

// Confidential student feedback - readable by the Sole Admin only.
// Teachers have no endpoint that reaches this data.

export async function GET() {
  try {
    await requireRole("ADMIN");
    const feedback = await db.feedback.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        student: { select: { name: true, email: true } },
        class: { select: { name: true, code: true } },
        teacher: { select: { name: true } },
      },
    });
    return ok(
      feedback.map((f) => ({
        id: f.id,
        rating: f.rating,
        comment: f.comment,
        createdAt: f.createdAt,
        studentName: f.student.name,
        className: f.class?.name || null,
        teacherName: f.teacher?.name || null,
      }))
    );
  } catch (err) {
    return handleError(err);
  }
}
