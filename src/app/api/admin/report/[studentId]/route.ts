import { NextRequest } from "next/server";
import { requireRole } from "@/lib/session";
import { handleError } from "@/lib/api";
import { buildParentReport, pdfResponse, pdfNotFound } from "@/lib/parentReport";

// The Sole Admin downloads the one-page parent report of any student.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  try {
    await requireRole("ADMIN");
    const { studentId } = await params;
    const payload = await buildParentReport(studentId);
    if (!payload) return pdfNotFound();
    return pdfResponse(payload);
  } catch (err) {
    return handleError(err);
  }
}
