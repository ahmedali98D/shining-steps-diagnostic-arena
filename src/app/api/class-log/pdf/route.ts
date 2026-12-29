import { NextRequest } from "next/server";
import { requireUser } from "@/lib/session";
import { handleError } from "@/lib/api";
import { buildClassLogPdf } from "@/lib/classLogPdf";
import { pdfResponse } from "@/lib/parentReport";

// The class log as a downloadable PDF. Role-aware: students download the log
// of their own classes, teachers of the classes they teach, and the admin
// everything. An optional ?classId= narrows it to one class.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const classId = req.nextUrl.searchParams.get("classId") || undefined;
    const payload = await buildClassLogPdf(user, classId);
    if (!payload) {
      return new Response(JSON.stringify({ ok: false, error: "No class log entries yet" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }
    return pdfResponse(payload);
  } catch (err) {
    return handleError(err);
  }
}
