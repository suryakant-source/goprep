"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

/**
 * Email sign-in by one-time code, not a magic link.
 *
 * The owner tests on a phone: a six-digit code he types is one action, where a
 * link opens a new tab and its token expires while the mail is being found in
 * spam. Supabase sends a code only when the email template contains
 * `{{ .Token }}` - the default template carries `{{ .ConfirmationURL }}` and
 * would arrive as a link, so that template is set alongside this page.
 *
 * The email is the identity and no password exists, so a wrong address cannot
 * lock anyone out; the code is the only secret and it is single-use.
 */

const CODE_LENGTH = 8;

export function SignInForm() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function sendCode(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          // This is a closed pilot with no public sign-up; the first sign-in
          // creates the account and nothing else does.
          shouldCreateUser: true,
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        setMessage(readable(error.message));
        return;
      }
      setStep("code");
      setMessage(`If ${email.trim()} is reachable, a code is on its way. It expires in an hour.`);
    } catch {
      setMessage("The sign-in service did not answer. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: code.trim(),
        type: "email",
      });
      if (error) {
        setMessage(readable(error.message));
        return;
      }
      // Today is the home screen (plan 10.3). Onboarding sends a new person on to
      // /start from there; everyone else lands on the day.
      router.replace("/today");
      router.refresh();
    } catch {
      setMessage("The sign-in service did not answer. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {step === "email" ? (
        <form onSubmit={sendCode} className="space-y-2">
          <label htmlFor="email" className="sr-only">
            Your email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Your email"
            className="w-full rounded-2xl border border-transparent bg-[#eef1f6] px-5 py-4 text-[17px] text-navy placeholder:text-muted"
          />
          <button
            type="submit"
            disabled={busy || email.trim().length === 0}
            className="mt-3 min-h-14 w-full rounded-2xl bg-marigold px-4 text-[18px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)] disabled:opacity-60"
          >
            {busy ? "Sending..." : "Send me a code"}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyCode} className="space-y-2">
          <label htmlFor="code" className="sr-only">
            Code from the email
          </label>
          <input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            maxLength={CODE_LENGTH + 2}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="12345678"
            className="w-full rounded-2xl border border-transparent bg-[#eef1f6] px-5 py-4 text-[17px] tracking-[0.3em] text-navy"
          />
          <button
            type="submit"
            disabled={busy || code.trim().length < 6}
            className="mt-3 min-h-14 w-full rounded-2xl bg-marigold px-4 text-[18px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)] disabled:opacity-60"
          >
            {busy ? "Checking..." : "Sign in"}
          </button>
          <button
            type="button"
            onClick={() => {
              setStep("email");
              setCode("");
              setMessage(null);
            }}
            className="min-h-11 w-full text-sm font-medium text-blue"
          >
            Use a different email
          </button>
        </form>
      )}

      {message ? (
        <p role="status" className="rounded-card border border-line bg-ground px-4 py-3 text-sm text-navy">
          {message}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Supabase's messages are accurate but not always actionable. The one that bites
 * is the built-in mailer's rate limit, which reads as a generic failure.
 */
function readable(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("rate limit") || lower.includes("too many")) {
    return "Too many codes requested in the last hour. The built-in mail sender allows only a couple; wait a few minutes and try once more.";
  }
  if (lower.includes("invalid") && lower.includes("token")) {
    return "That code is not right, or it has expired. Ask for a new one.";
  }
  if (lower.includes("expired")) {
    return "That code has expired. Ask for a new one.";
  }
  return message;
}
