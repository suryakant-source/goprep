import { NextResponse, type NextRequest } from "next/server";
import { writeReportForCall } from "@/lib/report/writeReport";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { TranscriptTurn } from "@/shared/types";

/**
 * Rerun the report for a finished call (plan 10.1, the retry the report page
 * offers). Same rules as closing: the call must be yours and it must be finished -
 * a report on a call still in progress would be a report on half a conversation.
 */
export async function POST(_request: NextRequest, context: { params: Promise<{ callId: string }> }) {
  const { callId } = await context.params;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ message: "Sign in to retry a report." }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const { data: call } = await admin
    .from("calls")
    .select("id, user_id, status, scene_id, transcript, user_speaking_ms")
    .eq("id", callId)
    .maybeSingle();

  if (!call) return NextResponse.json({ message: "No such call." }, { status: 404 });
  if (call.user_id !== user.id) return NextResponse.json({ message: "That call is not yours." }, { status: 403 });
  if (call.status === "started") {
    return NextResponse.json({ message: "That call has not finished yet." }, { status: 409 });
  }

  const report = await writeReportForCall({
    admin,
    callId,
    userId: user.id,
    sceneId: call.scene_id as string,
    transcript: (call.transcript ?? []) as TranscriptTurn[],
    userSpeakingMs: (call.user_speaking_ms ?? 0) as number,
  });

  return NextResponse.json(report, { status: 200 });
}
