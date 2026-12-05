import React from "react";

export default function DocumentEditorLoading() {
  return (
    <div
      className="min-h-dvh bg-[#fafafa]"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="h-[93px] border-b border-zinc-200/80 bg-white md:h-14" />
      <div className="mx-auto flex max-w-[1440px] gap-6 px-3 pt-3 pb-16 sm:px-6 sm:pt-6">
        <div className="hidden w-64 shrink-0 rounded-xl border border-zinc-200/80 bg-white p-4 lg:block" />
        <div className="min-w-0 flex-1">
          <div className="mx-auto max-w-3xl">
            <div className="mb-3 h-11 rounded-xl border border-zinc-200/80 bg-white sm:mb-4" />
            <div className="rounded-xl border border-zinc-200/80 bg-white px-5 py-6 sm:px-12 sm:py-10 lg:px-14 lg:py-12">
              <div className="mx-auto max-w-[68ch] space-y-4">
                <div className="h-7 w-2/3 rounded-md bg-zinc-200/70 sm:h-8" />
                <div className="h-4 w-full rounded bg-zinc-100" />
                <div className="h-4 w-11/12 rounded bg-zinc-100" />
                <div className="h-4 w-4/5 rounded bg-zinc-100" />
              </div>
            </div>
          </div>
        </div>
        <div className="hidden w-68 shrink-0 rounded-xl border border-zinc-200/80 bg-white p-4 lg:block" />
      </div>
    </div>
  );
}
