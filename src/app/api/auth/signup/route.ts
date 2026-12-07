import { fail } from "@/lib/api";

// Self-registration is permanently disabled on production.
// The Sole Admin creates every account from the Center View panel
// (/api/admin/users), so this endpoint rejects everyone.
export async function POST() {
  return fail("Registration is closed - the center admin creates all accounts", 403);
}
