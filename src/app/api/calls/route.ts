import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Delete my history (plan, the `api/calls/` route).
 *
 * Reports go first: they reference calls, and a cascade that runs in the database
 * is not something to rely on when the row is removed through PostgREST with the
 * service key. Deleting only the caller's own rows is enforced by the filter, not
 * by RLS, because the service key bypasses RLS - so the user id comes from the
 * session and never from the request.
 */
export async function DELETE(_request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ message: "Sign in to delete your history." }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();

  const { error: reportsError } = await admin.from("reports").delete().eq("user_id", user.id);
  if (reportsError) {
    return NextResponse.json({ message: "Your history could not be deleted." }, { status: 500 });
  }

  const { error: callsError, count } = await admin
    .from("calls")
    .delete({ count: "exact" })
    .eq("user_id", user.id);

  if (callsError) {
    return NextResponse.json({ message: "Your history could not be deleted." }, { status: 500 });
  }

  return NextResponse.json({ deletedCalls: count ?? 0 }, { status: 200 });
}
