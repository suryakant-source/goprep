import { SignInButton } from "./SignInButton";
import { SignInForm } from "./SignInForm";

/**
 * The sign-in page. Two ways in, and the reason is practical rather than
 * decorative: email with a one-time code works for everyone, and the Google
 * button stays because it is the account the owner already has - it works the
 * moment the Google client's secret is sorted, and removing it would be a design
 * change nobody asked for.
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

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-10">
      <h1 className="text-2xl font-semibold text-neutral-900">Speaking Coach</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Practise spoken English with an AI voice agent. Sign in to start.
      </p>

      {error ? (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}

      <div className="mt-6">
        <SignInForm />
      </div>

      <div className="my-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-neutral-200" />
        <span className="text-xs uppercase tracking-wide text-neutral-400">or</span>
        <span className="h-px flex-1 bg-neutral-200" />
      </div>

      <SignInButton />
    </main>
  );
}
