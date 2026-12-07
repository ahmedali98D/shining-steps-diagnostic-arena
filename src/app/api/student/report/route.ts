import { requireRole } from "@/lib/session";
import { handleError } from "@/lib/api";
import { buildParentReport, pdfResponse, pdfNotFound } from "@/lib/parentReport";

// Students download their own one-page parent report, ready to share at home.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const student = await requireRole("STUDENT");
    const payload = await buildParentReport(student.id);
    if (!payload) return pdfNotFound();
    return pdfResponse(payload);
  } catch (err) {
    return handleError(err);
  }
}
