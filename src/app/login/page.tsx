import { SignInButton } from "./SignInButton";

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <h1 className="text-2xl font-semibold text-neutral-900">Speaking Coach</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Practise spoken English with an AI voice agent. Sign in with your Google account to start.
      </p>
      <div className="mt-6">
        <SignInButton />
      </div>
    </main>
  );
}
