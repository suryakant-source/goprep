import { NextResponse } from "next/server";
import { DELETE_ACCOUNT_WORD, canDeleteAccount } from "@/lib/settings/view";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Deletes the account, once the person has typed the word (plan 10.12). */
export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ message: "Sign in first." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { confirm?: string } | null;
  if (!canDeleteAccount(body?.confirm ?? "")) {
    return NextResponse.json({ message: `Type ${DELETE_ACCOUNT_WORD} to confirm.` }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("account delete failed", error.message);
    return NextResponse.json({ message: "That didn't work." }, { status: 500 });
  }
  return NextResponse.json({ deleted: true });
}
