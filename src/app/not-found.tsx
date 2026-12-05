import React from "react";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="flex min-h-dvh items-center justify-center bg-[#fafafa] px-4 py-16"
    >
      <div className="w-full max-w-md rounded-xl border border-zinc-200/80 bg-white p-8 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200/80 bg-zinc-50 text-zinc-600">
          <FileText className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-medium tracking-tight text-zinc-900">
          Page not found
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">
          The page or document URL you requested does not exist or has been
          removed.
        </p>
        <div className="mt-6">
          <Link
            href="/"
            className="pressable inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <ArrowLeft
              className="h-4 w-4"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            Back to workspace
          </Link>
        </div>
      </div>
    </main>
  );
}
