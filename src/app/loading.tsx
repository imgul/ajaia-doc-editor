import React from "react";

export default function WorkspaceLoading() {
  return (
    <div className="min-h-dvh bg-slate-50" aria-busy="true" aria-live="polite">
      <div className="h-14 border-b border-slate-200 bg-white/95" />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          <div className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
        <div className="mt-9 flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex gap-2">
            <div className="h-9 w-32 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-9 w-32 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-9 w-32 animate-pulse rounded-xl bg-slate-200" />
          </div>
          <div className="hidden h-9 w-64 animate-pulse rounded-xl bg-slate-200 sm:block" />
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
      </main>
    </div>
  );
}
