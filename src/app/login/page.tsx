import { Kullu } from "@/components/Kullu";
import { SignInButton } from "./SignInButton";
import { SignInForm } from "./SignInForm";

/**
 * Sign in (plan 10.1; screens PDF page 2).
 *
 * The phone card is the whole screen: Kullu, the promise in two lines, and the one
 * action at the bottom. Google stays behind its flag and CareerMonke's one-tap is
 * not built yet (B8), so neither button appears: a button that always fails is
 * worse than a button that is not there.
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
    <main className="flex min-h-dvh items-center justify-center bg-[#e8ecf5] px-4 py-6">
      <div className="flex min-h-[720px] w-full max-w-[380px] flex-col rounded-[40px] border-[3px] border-navy bg-card px-6 pb-7 pt-16">
        <Kullu className="mx-auto h-auto w-[230px]" />

        <h1 className="mt-7 text-center font-display text-[32px] font-extrabold leading-[1.15] text-navy">
          Speak well at work, ten minutes a day
        </h1>
        <p className="mt-4 text-center text-[17px] leading-6 text-muted">
          Talk to an AI, get a score, fix what you said.
        </p>

        {error ? (
          <p role="alert" className="mt-5 rounded-card border border-bad/30 bg-bad-bg px-4 py-3 text-sm text-bad">
            {error}
          </p>
        ) : null}

        <div className="mt-auto pt-10">
          <SignInForm />
        </div>

        {googleOn ? (
          <div className="mt-4">
            <SignInButton />
          </div>
        ) : null}
      </div>
    </main>
  );
}
