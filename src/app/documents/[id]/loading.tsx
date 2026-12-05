import React from "react";

export default function DocumentEditorLoading() {
  return (
    <div
      className="min-h-dvh bg-slate-100/70"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="h-14 border-b border-slate-200 bg-white/95" />
      <div className="mx-auto max-w-4xl px-4 pt-5 pb-16 sm:px-6">
        <div className="mb-5 h-12 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="rounded-2xl border border-slate-200/90 bg-white px-7 py-9 shadow-sm sm:px-14 sm:py-12">
          <div className="mx-auto max-w-[72ch] space-y-4">
            <div className="h-8 w-2/3 animate-pulse rounded-lg bg-slate-200" />
            <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-11/12 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      </div>
    </div>
  );
}
