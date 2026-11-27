import Link from "next/link";
import { BookOpenText } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-sm text-center">
        <BookOpenText className="mx-auto h-10 w-10 text-brand-600" aria-hidden="true" />
        <p className="mt-4 text-sm font-semibold text-brand-700">404</p>
        <h1 className="mt-1 text-2xl font-semibold">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          This page doesn&apos;t exist, or you don&apos;t have access to it.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/app" className="btn-primary">Go to workspaces</Link>
          <Link href="/" className="btn-secondary">Home</Link>
        </div>
      </div>
    </main>
  );
}
