import { SignInButton } from "./SignInButton";
import { SignInForm } from "./SignInForm";

/**
 * Sign in (plan 10.1; screens PDF pages 2 to 4).
 *
 * The phone card is the whole screen. The hero, the promise and the form belong to
 * the form's own two steps, so the code screen can drop the hero the way page 3
 * does without a second round trip.
 *
 * Google stays behind its flag and CareerMonke's one-tap is not built yet (B8), so
 * neither button appears: a button that always fails is worse than a button that is
 * not there.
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
      <div className="flex min-h-[720px] w-full max-w-[380px] flex-col rounded-[40px] border-[3px] border-navy bg-card px-6 pb-7 pt-10">
        {error ? (
          <p role="alert" className="mb-4 rounded-card border border-bad/30 bg-bad-bg px-4 py-3 text-sm text-bad">
            {error}
          </p>
        ) : null}

        <div className="flex flex-1 flex-col">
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
