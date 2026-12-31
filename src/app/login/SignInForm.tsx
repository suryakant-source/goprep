"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Kullu } from "@/components/Kullu";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

/**
 * Email sign-in by one-time code, not a magic link (plan 10.1; screens PDF pages 2
 * to 4).
 *
 * The owner tests on a phone: a code he types is one action, where a link opens a
 * new tab and its token expires while the mail is being found in spam. The email
 * carries both, so either works.
 *
 * The email is the identity and no password exists, so a wrong address cannot lock
 * anyone out; the code is the only secret and it is single-use.
 */

const CODE_LENGTH = 8;

export function SignInForm() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  const code = digits.join("");

  async function sendCode(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    setWrong(false);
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
      setMessage(null);
      setTimeout(() => boxes.current[0]?.focus(), 50);
    } catch {
      setMessage("The sign-in service did not answer. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    setWrong(false);
    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
      if (error) {
        setWrong(true);
        setMessage(readable(error.message));
        setDigits(Array(CODE_LENGTH).fill(""));
        boxes.current[0]?.focus();
        return;
      }
      // Today is the home screen (plan 10.3).
      router.replace("/today");
      router.refresh();
    } catch {
      setMessage("The sign-in service did not answer. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  function setDigit(index: number, value: string) {
    const clean = value.replace(/\D/g, "");
    if (!clean) {
      setDigits((current) => current.map((digit, at) => (at === index ? "" : digit)));
      return;
    }
    // A pasted code arrives as one change with every digit in it: fill the boxes
    // from the first, never from the box that happened to be focused.
    if (clean.length > 1) {
      setDigits(Array.from({ length: CODE_LENGTH }, (_, at) => clean[at] ?? ""));
      boxes.current[Math.min(CODE_LENGTH - 1, clean.length - 1)]?.focus();
      return;
    }
    setDigits((current) => current.map((digit, at) => (at === index ? clean : digit)));
    boxes.current[Math.min(CODE_LENGTH - 1, index + 1)]?.focus();
  }

  if (step === "code") {
    return (
      <form onSubmit={verifyCode} className="space-y-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setStep("email");
              setMessage(null);
              setWrong(false);
            }}
            aria-label="Back to your email"
            className="flex size-8 items-center justify-center rounded-full text-[20px] text-navy"
          >
            ‹
          </button>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
            <div className="h-full w-2/3 rounded-full bg-marigold" />
          </div>
        </div>

        <div className="flex items-start gap-3">
          <Kullu className="h-auto w-[76px] shrink-0" />
          <p className="rounded-2xl border border-line px-4 py-3 text-[17px] font-semibold leading-6 text-navy">
            Check your email for a code
          </p>
        </div>

        <p className="text-[15px] leading-6 text-muted">
          We sent a code to {email.trim() || "your email"}. It can take a minute.
        </p>

        <div className="flex justify-between gap-1.5">
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(element) => {
                boxes.current[index] = element;
              }}
              value={digit}
              onChange={(event) => setDigit(index, event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Backspace" && !digits[index] && index > 0) boxes.current[index - 1]?.focus();
              }}
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              maxLength={CODE_LENGTH}
              aria-label={`Digit ${index + 1}`}
              className={`h-14 w-full rounded-xl border-2 bg-[#eef1f6] text-center text-[20px] font-semibold text-navy ${
                wrong ? "border-bad" : "border-transparent"
              }`}
            />
          ))}
        </div>

        {message ? (
          <p role="alert" className="rounded-2xl bg-bad-bg px-4 py-3 text-[15px] leading-6 text-bad">
            {message}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy || code.length < CODE_LENGTH}
          className="min-h-14 w-full rounded-2xl bg-marigold text-[18px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)] disabled:opacity-60"
        >
          {busy ? "Signing in..." : "Sign in"}
        </button>
        <button
          type="button"
          onClick={() => {
            setStep("email");
            setMessage(null);
            setWrong(false);
          }}
          className="w-full text-center text-[16px] font-semibold text-blue"
        >
          Use a different email
        </button>
      </form>
    );
  }

  return (
    <>
      <div className="flex flex-col">
        <Kullu className="mx-auto h-auto w-[230px]" />
        <h1 className="mt-7 text-center font-display text-[32px] font-extrabold leading-[1.15] text-navy">
          Speak well at work, ten minutes a day
        </h1>
        <p className="mt-4 text-center text-[17px] leading-6 text-muted">
          Talk to an AI, get a score, fix what you said.
        </p>
      </div>

    <form onSubmit={sendCode} className="mt-auto space-y-3 pt-10">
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
        disabled={busy}
        className="min-h-14 w-full rounded-2xl bg-marigold text-[18px] font-bold text-navy shadow-[0_6px_0_0_var(--color-marigold-deep)] disabled:opacity-60"
      >
        {busy ? "Sending..." : "Send me a code"}
      </button>
      {message ? (
        <p role="status" className="rounded-2xl border border-line bg-ground px-4 py-3 text-[15px] leading-6 text-navy">
          {message}
        </p>
      ) : null}
    </form>
    </>
  );
}

/**
 * Supabase's messages are accurate but not always actionable. The one that bites
 * is the built-in mailer's rate limit, which reads as a generic failure.
 */
function readable(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("rate limit") || lower.includes("too many")) {
    return "Too many codes requested in the last hour. Wait a few minutes and try once more.";
  }
  if (lower.includes("invalid") && lower.includes("token")) {
    return "That code isn't right, or it has expired. Try again.";
  }
  if (lower.includes("expired")) {
    return "That code has expired. Ask for a new one.";
  }
  return message;
}
