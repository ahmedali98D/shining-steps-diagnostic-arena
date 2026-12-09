import { db } from "@/lib/db";
import { requireCertifiedTeacher } from "@/lib/session";
import { ok, handleError } from "@/lib/api";

// Upcoming booked classes for the signed-in teacher, so the desk shows the
// hours their students reserved. Cancelled classes are hidden.

export async function GET() {
  try {
    const user = await requireCertifiedTeacher();
    const rows = await db.bookingSlot.findMany({
      where: { teacherId: user.id, status: "PENDING", preferredAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
      orderBy: { preferredAt: "asc" },
      take: 100,
      select: {
        id: true,
        preferredAt: true,
        source: true,
        createdAt: true,
        student: { select: { name: true } },
      },
    });
    return ok(
      rows.map((r) => ({
        id: r.id,
        preferredAt: r.preferredAt,
        source: r.source,
        createdAt: r.createdAt,
        studentName: r.student.name,
      }))
    );
  } catch (err) {
    return handleError(err);
  }
}
