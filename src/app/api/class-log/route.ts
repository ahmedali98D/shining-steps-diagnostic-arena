import { requireUser } from "@/lib/session";
import { ok, handleError } from "@/lib/api";
import { loadClassLogs } from "@/lib/classLogPdf";
import { respectfulName } from "@/lib/names";

// Role-aware class log list for the boards: students see the log of the
// classes they are enrolled in, teachers of the classes they teach, and the
// admin everything. The student board reads this endpoint.

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    const logs = await loadClassLogs(user);
    return ok(
      logs.map((l) => ({
        logDate: l.logDate,
        content: l.content,
        className: l.className,
        classCode: l.classCode,
        teacherName: respectfulName(l.teacherName),
        createdAt: l.createdAt,
      }))
    );
  } catch (err) {
    return handleError(err);
  }
}
