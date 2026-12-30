import Link from "next/link";
import { SignInButton } from "./SignInButton";
import { SignInForm } from "./SignInForm";
import { Window } from "@/components/ui/Window";

/**
 * Sign in (plan 10.1, the design's first screen).
 *
 * The building with one lit window is the whole identity of the product in one
 * shape, so it is the first thing on the page. Under it: the promise, the email
 * code form, and the other ways in.
 *
 * Google stays behind its flag and CareerMonke's one-tap sign-in is not built yet
 * (B8), so neither button appears: a button that always fails is worse than a
 * button that is not there.
 *
 * `?error=<sentence>` is shown, not swallowed: the callback route sends it, and a
 * silent return to the same button after a failed round trip reads as nothing
 * having happened.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const googleOn = process.env.GOOGLE_SIGNIN === "on";

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="grid grid-cols-4 gap-2" aria-hidden>
        {Array.from({ length: 8 }).map((_, index) => (
          <Window key={index} state={index === 5 ? "lit" : "dark"} label="" />
        ))}
      </div>

      <h1 className="mt-8 text-[28px] font-bold leading-8 text-navy">
        Speak well at work, ten minutes a day
      </h1>
      <p className="mt-2 text-muted">Talk to an AI, get a score, fix what you said.</p>

      {error ? (
        <p role="alert" className="mt-4 rounded-card border border-bad/30 bg-bad-bg px-4 py-3 text-sm text-bad">
          {error}
        </p>
      ) : null}

      <div className="mt-6">
        <SignInForm />
      </div>

      <div className="my-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-line" />
        <span className="text-xs uppercase tracking-wide text-muted">or</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      {googleOn ? <SignInButton /> : null}

      <p className="mt-6 text-sm text-muted">
        New here?{" "}
        <Link href="/start" className="font-medium text-blue">
          Start with two minutes
        </Link>
        .
      </p>
    </main>
  );
}
