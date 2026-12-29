import { NextResponse } from "next/server";
import { AUDIO_CONSENT_VERSION } from "@/shared/consent";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Records that a person accepted the audio notice.
 *
 * Idempotent: the first acceptance stands, because it is the one that names what
 * they were actually shown. `profiles` has no version column yet - DEVIATIONS
 * section 14 records that it is wanted the next time the migration is touched, so a
 * recorded acceptance can name the words as well as the time. Until then the version
 * is returned to the caller and logged with the acceptance, not stored.
 */
export async function POST() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ message: "Sign in first." }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("profiles")
    .upsert(
      { user_id: user.id, notice_accepted_at: new Date().toISOString() },
      { onConflict: "user_id", ignoreDuplicates: true },
    );

  if (error) {
    return NextResponse.json({ message: "Your acceptance could not be saved." }, { status: 500 });
  }

  return NextResponse.json({ accepted: true, version: AUDIO_CONSENT_VERSION }, { status: 200 });
}
