import React from "react";

export default function WorkspaceLoading() {
  return (
    <div className="min-h-dvh bg-[#fafafa]" aria-busy="true" aria-live="polite">
      <div className="h-14 border-b border-zinc-200/80 bg-white" />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex items-center justify-between">
          <div className="h-7 w-40 rounded-md bg-zinc-200/70" />
          <div className="flex gap-2">
            <div className="h-9 w-32 rounded-lg bg-zinc-200/70" />
            <div className="h-9 w-32 rounded-lg bg-zinc-200/70" />
          </div>
        </div>
        <div className="mt-8 flex items-center justify-between border-b border-zinc-200/80 pb-4">
          <div className="h-9 w-72 rounded-lg bg-zinc-200/60" />
          <div className="hidden h-9 w-64 rounded-lg bg-zinc-200/60 sm:block" />
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-40 rounded-xl border border-zinc-200/80 bg-white p-5"
            />
          ))}
        </div>
      </main>
    </div>
  );
}
