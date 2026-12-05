import React from "react";

export default function DocumentEditorLoading() {
  return (
    <div
      className="min-h-dvh bg-[#fafafa]"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="h-14 border-b border-zinc-200/80 bg-white" />
      <div className="mx-auto flex max-w-[1440px] gap-6 px-4 pt-6 pb-16 sm:px-6">
        <div className="hidden w-60 shrink-0 rounded-xl border border-zinc-200/80 bg-white p-4 lg:block" />
        <div className="min-w-0 flex-1">
          <div className="mb-4 h-11 rounded-lg border border-zinc-200/80 bg-white" />
          <div className="rounded-xl border border-zinc-200/80 bg-white px-8 py-10 sm:px-14 sm:py-12">
            <div className="mx-auto max-w-[68ch] space-y-4">
              <div className="h-8 w-2/3 rounded-md bg-zinc-200/70" />
              <div className="h-4 w-full rounded bg-zinc-100" />
              <div className="h-4 w-11/12 rounded bg-zinc-100" />
              <div className="h-4 w-4/5 rounded bg-zinc-100" />
            </div>
          </div>
        </div>
        <div className="hidden w-64 shrink-0 rounded-xl border border-zinc-200/80 bg-white p-4 xl:block" />
      </div>
    </div>
  );
}
