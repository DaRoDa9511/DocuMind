import Link from "next/link";
import { BookOpenText } from "lucide-react";
import { login, signup } from "./actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  const { error, message } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 flex items-center justify-center gap-2 text-lg font-semibold">
          <BookOpenText className="h-6 w-6 text-brand-600" /> DocuMind
        </Link>
        <form className="card space-y-4 p-6">
          <div>
            <h1 className="text-xl font-semibold">Welcome</h1>
            <p className="text-sm text-slate-500">Sign in or create a free account.</p>
          </div>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          {message && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p>}
          <label className="block space-y-1">
            <span className="text-sm font-medium">Email</span>
            <input className="input" name="email" type="email" required autoComplete="email" />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">Password</span>
            <input className="input" name="password" type="password" required minLength={8} autoComplete="current-password" />
          </label>
          <div className="flex gap-2 pt-2">
            <button formAction={login} className="btn-primary flex-1">
              Sign in
            </button>
            <button formAction={signup} className="btn-secondary flex-1">
              Create account
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
