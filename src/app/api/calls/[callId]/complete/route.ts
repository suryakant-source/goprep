import { NextResponse, type NextRequest } from "next/server";
import { decideClose, type CallRow } from "@/lib/calls/closeCall";
import { writeReportForCall } from "@/lib/report/writeReport";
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

  // A malformed id is a not-found, not a database error: a client that sends
  // garbage should get 404 rather than a 500 that reads like our fault.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(callId)) {
    return NextResponse.json({ message: "No such call." }, { status: 404 });
  }

  const parsed = CompleteCallRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: "Bad request." }, { status: 400 });
  }

  // Plan 10.1 step 2: a turn is capped at 2,000 characters. A transcript is a
  // practice record, not a document, and an unbounded turn is a way to fill the
  // table and the prompt with something that is not a conversation.
  const body = {
    ...parsed.data,
    transcript: parsed.data.transcript.map((turn) => ({ ...turn, text: turn.text.slice(0, 2000) })),
  };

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
    .select("id, user_id, status, started_at, scene_id")
    .eq("id", callId)
    .maybeSingle();

  if (readError) {
    return NextResponse.json({ message: "The call could not be read." }, { status: 500 });
  }

  const existingCall = (callRow as CallRow | null) ?? null;
  const outcome = decideClose({
    call: existingCall,
    userId: user.id,
    body,
    now: new Date(),
  });

  if (outcome.kind === "not_found") {
    return NextResponse.json({ message: "No such call." }, { status: 404 });
  }
  if (outcome.kind === "forbidden") {
    return NextResponse.json({ message: "That call is not yours." }, { status: 403 });
  }
  if (outcome.kind === "already_closed") {
    // Idempotent: the call is closed, so the report is not rewritten here. The
    // retry route exists for a report that failed.
    return NextResponse.json({ status: outcome.status, alreadyClosed: true }, { status: 200 });
  }

  const { error: writeError } = await admin.from("calls").update(outcome.patch).eq("id", callId).eq("status", "started");
  if (writeError) {
    return NextResponse.json({ message: "The call could not be saved." }, { status: 500 });
  }

  // Plan 10.1 steps 4-7: the report is written as part of closing the call, so a
  // person who ends a call gets a report rather than a row waiting for one.
  const report = await writeReportForCall({
    admin,
    callId,
    userId: user.id,
    sceneId: (existingCall as CallRow & { scene_id?: string }).scene_id ?? "",
    transcript: body.transcript,
    userSpeakingMs: body.userSpeakingMs,
    eventsSeen: body.eventsSeen,
  });

  return NextResponse.json({ status: "completed", alreadyClosed: false, report }, { status: 200 });
}
