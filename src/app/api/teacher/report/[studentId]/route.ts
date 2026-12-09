import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireCertifiedTeacher } from "@/lib/session";
import { handleError } from "@/lib/api";
import { buildParentReport, pdfResponse, pdfNotFound } from "@/lib/parentReport";

// Certified teachers download the one-page parent report of students placed
// in their own classes. The admin bypasses the class ownership check.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    const user = await requireCertifiedTeacher();
    const { studentId } = await params;

    const enrollment = await db.enrollment.findFirst({
      where: { studentId, class: { teacherId: user.id } },
      select: { id: true },
    });
    if (user.role !== "ADMIN" && !enrollment) return pdfNotFound();

    const payload = await buildParentReport(studentId);
    if (!payload) return pdfNotFound();
    return pdfResponse(payload);
  } catch (err) {
    return handleError(err);
  }
}
