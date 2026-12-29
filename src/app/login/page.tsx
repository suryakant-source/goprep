import { SignInButton } from "./SignInButton";

/**
 * The sign-in page. It shows the reason when a sign-in attempt failed: the
 * callback route sends `?error=<sentence>`, and a page that silently returns to
 * a button after a failed Google round trip reads as "nothing happened".
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <h1 className="text-2xl font-semibold text-neutral-900">Speaking Coach</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Practise spoken English with an AI voice agent. Sign in with your Google account to start.
      </p>
      {error ? (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      <div className="mt-6">
        <SignInButton />
      </div>
    </main>
  );
}
