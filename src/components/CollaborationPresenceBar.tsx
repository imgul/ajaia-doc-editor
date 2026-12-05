"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eye, PenLine, Radio } from "lucide-react";
import type { DocumentCollaboratorPresence } from "@/lib/types";

interface CollaborationPresenceBarProps {
  collaborators: DocumentCollaboratorPresence[];
  currentUserId: string;
  compact?: boolean;
  testId?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatRoleLabel(role: DocumentCollaboratorPresence["accessRole"]): string {
  if (role === "owner") return "Owner";
  if (role === "edit") return "Editor";
  return "Viewer";
}

export function CollaborationPresenceBar({
  collaborators,
  currentUserId,
  compact = false,
  testId = "collaboration-presence-bar",
}: CollaborationPresenceBarProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (collaborators.length === 0) {
    return null;
  }

  // Show other active collaborators first so multi-user presence stands out immediately
  const ordered = [...collaborators].sort((a, b) => {
    const aIsSelf = a.user.id === currentUserId;
    const bIsSelf = b.user.id === currentUserId;
    if (aIsSelf !== bIsSelf) return aIsSelf ? 1 : -1;
    if (a.status !== b.status) return a.status === "editing" ? -1 : 1;
    return a.user.name.localeCompare(b.user.name);
  });

  const othersCount = ordered.filter((c) => c.user.id !== currentUserId).length;
  const anyEditing = ordered.some((c) => c.status === "editing");
  const visibleStack = ordered.slice(0, 3);
  const overflowCount = Math.max(0, ordered.length - visibleStack.length);

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid={testId}
        title={
          othersCount > 0
            ? `${ordered.length} active in document (${othersCount} collaborator${othersCount === 1 ? "" : "s"})`
            : "Live collaboration presence (active)"
        }
        aria-label={`Active collaborators: ${ordered.length}`}
        className="pressable inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
      >
        <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
          {anyEditing ? (
            <span
              className="absolute inline-flex h-full w-full animate-ping rounded-full bg-zinc-900 opacity-35"
              aria-hidden="true"
            />
          ) : null}
          <span
            className={`relative inline-flex h-1.5 w-1.5 rounded-full ${
              anyEditing ? "bg-zinc-900" : "bg-zinc-400"
            }`}
            aria-hidden="true"
          />
        </span>

        <span className="flex items-center -space-x-1.5">
          {visibleStack.map((entry) => {
            const isSelf = entry.user.id === currentUserId;
            const isEditing = entry.status === "editing";
            return (
              <span
                key={entry.user.id}
                className={`font-mono-meta inline-flex h-5 w-5 items-center justify-center rounded-full border text-[9.5px] font-medium ring-1 ring-white ${
                  isEditing
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : isSelf
                      ? "border-zinc-300 bg-zinc-100 text-zinc-800"
                      : "border-zinc-300 bg-white text-zinc-700"
                }`}
              >
                {getInitials(entry.user.name)}
              </span>
            );
          })}
          {overflowCount > 0 ? (
            <span className="font-mono-meta tabular-nums inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 px-1 text-[9.5px] font-medium text-zinc-600 ring-1 ring-white">
              +{overflowCount}
            </span>
          ) : null}
        </span>

        {!compact ? (
          <span className="font-mono-meta tabular-nums hidden text-[11px] text-zinc-600 xl:inline">
            {othersCount > 0 ? `${ordered.length} live` : "Live"}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Active collaborators"
          data-testid="presence-popover"
          className="animate-popover-in absolute right-0 z-50 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-zinc-200/90 bg-white p-3 shadow-[0_8px_24px_rgba(0,0,0,0.06)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-zinc-100 pb-2">
            <div className="flex items-center gap-1.5">
              <Radio
                className="h-3.5 w-3.5 text-zinc-600"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span className="text-xs font-medium text-zinc-900">
                Active right now
              </span>
            </div>
            <span className="font-mono-meta tabular-nums rounded bg-zinc-100 px-1.5 py-0.5 text-[10.5px] text-zinc-600">
              {ordered.length} {ordered.length === 1 ? "person" : "people"}
            </span>
          </div>

          <ul className="mt-2 space-y-1.5">
            {ordered.map((entry) => {
              const isSelf = entry.user.id === currentUserId;
              const isEditing = entry.status === "editing";
              return (
                <li
                  key={entry.user.id}
                  data-testid={`presence-user-${entry.user.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg px-1.5 py-1.5 hover:bg-zinc-50"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`font-mono-meta inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-medium ${
                        isEditing
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-zinc-100 text-zinc-700"
                      }`}
                    >
                      {getInitials(entry.user.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-zinc-900">
                        {entry.user.name}
                        {isSelf ? (
                          <span className="ml-1 font-normal text-zinc-400">
                            (you)
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500">
                        {formatRoleLabel(entry.accessRole)}
                        {entry.tabCount > 1
                          ? ` · ${entry.tabCount} tabs`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] font-medium ${
                      isEditing
                        ? "border-zinc-900 bg-zinc-900 text-white"
                        : "border-zinc-200/80 bg-[#fafafa] text-zinc-600"
                    }`}
                  >
                    {isEditing ? (
                      <>
                        <PenLine
                          className="h-2.5 w-2.5"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                        Editing
                      </>
                    ) : (
                      <>
                        <Eye
                          className="h-2.5 w-2.5"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                        Viewing
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>

          <p className="mt-2.5 border-t border-zinc-100 pt-2 text-[11px] leading-relaxed text-zinc-400">
            Presence updates automatically across open tabs and collaborator
            sessions.
          </p>
        </div>
      ) : null}
    </div>
  );
}
