import { NextResponse, type NextRequest } from "next/server";
import { decideClose, type CallRow } from "@/lib/calls/closeCall";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CompleteCallRequestSchema } from "@/shared/schemas";

/**
 * The end of a call: the only place a call row leaves `started`.
 *
 * The body is the client's transcript, which is the source of truth for the
 * report - the model cannot see a clock, so its closing remarks are a hint at
 * best and the assembled turns are the record.
 *
 * Idempotent by design: a closing tab, a dead socket and the End button can all
 * arrive, and the first one to land wins. A second call gets the same answer and
 * changes nothing.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ callId: string }> }) {
  const { callId } = await context.params;

  const parsed = CompleteCallRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: "Bad request." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ message: "Sign in to save a call." }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const { data: callRow, error: readError } = await admin
    .from("calls")
    .select("id, user_id, status, started_at")
    .eq("id", callId)
    .maybeSingle();

  if (readError) {
    return NextResponse.json({ message: "The call could not be read." }, { status: 500 });
  }

  const outcome = decideClose({
    call: (callRow as CallRow | null) ?? null,
    userId: user.id,
    body: parsed.data,
    now: new Date(),
  });

  if (outcome.kind === "not_found") {
    return NextResponse.json({ message: "No such call." }, { status: 404 });
  }
  if (outcome.kind === "forbidden") {
    return NextResponse.json({ message: "That call is not yours." }, { status: 403 });
  }
  if (outcome.kind === "already_closed") {
    return NextResponse.json({ status: outcome.status, alreadyClosed: true }, { status: 200 });
  }

  const { error: writeError } = await admin.from("calls").update(outcome.patch).eq("id", callId).eq("status", "started");
  if (writeError) {
    return NextResponse.json({ message: "The call could not be saved." }, { status: 500 });
  }

  return NextResponse.json({ status: "completed", alreadyClosed: false }, { status: 200 });
}
