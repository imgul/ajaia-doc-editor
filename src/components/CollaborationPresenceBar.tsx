"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, LocateFixed, PenLine, Radio } from "lucide-react";
import { resolveCollaboratorTheme } from "@/lib/collab-colors";
import type { DocumentCollaboratorPresence, PublicUser } from "@/lib/types";
import type { RemoteCollaboratorCursor } from "./CollaborationCursorsExtension";
import { getInitials } from "./UserAvatar";

interface CollaborationPresenceBarProps {
  collaborators: DocumentCollaboratorPresence[];
  currentUser: PublicUser;
  currentTabId: string;
  currentDeviceLabel?: string;
  remoteCursors?: RemoteCollaboratorCursor[];
  realtimeConnected?: boolean;
  onJumpToCursor?: (cursor: RemoteCollaboratorCursor) => void;
  compact?: boolean;
  testId?: string;
}

interface UnifiedLiveItem {
  key: string;
  userId: string;
  name: string;
  deviceLabel: string;
  roleLabel: string;
  status: "editing" | "viewing";
  colorSolid: string;
  isCurrentTab: boolean;
  remoteCursor: RemoteCollaboratorCursor | null;
}

function formatRoleLabel(
  role: DocumentCollaboratorPresence["accessRole"]
): string {
  if (role === "owner") return "Owner";
  if (role === "edit") return "Editor";
  return "Viewer";
}

export function CollaborationPresenceBar({
  collaborators,
  currentUser,
  currentTabId,
  currentDeviceLabel = "Web",
  remoteCursors = [],
  realtimeConnected = false,
  onJumpToCursor,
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

  const liveItems: UnifiedLiveItem[] = useMemo(() => {
    const roleByUserId = new Map<
      string,
      DocumentCollaboratorPresence["accessRole"]
    >();
    const selfCollab = collaborators.find((c) => c.user.id === currentUser.id);
    for (const c of collaborators) {
      roleByUserId.set(c.user.id, c.accessRole);
    }

    const items: UnifiedLiveItem[] = [];

    // 1. Add every active remote cursor session first (MacBook, iPhone, Linux, etc.)
    for (const rc of remoteCursors) {
      const role = roleByUserId.get(rc.userId) ?? "edit";
      items.push({
        key: rc.tabId,
        userId: rc.userId,
        name: rc.userName,
        deviceLabel: rc.deviceLabel,
        roleLabel: formatRoleLabel(role),
        status: rc.status,
        colorSolid: rc.theme.solid,
        isCurrentTab: false,
        remoteCursor: rc,
      });
    }

    // 2. Add any server-reported collaborators without a remoteCursor entry yet
    for (const collab of collaborators) {
      if (collab.user.id === currentUser.id) continue;
      const alreadyRepresented = items.some(
        (it) => it.userId === collab.user.id
      );
      if (!alreadyRepresented) {
        const theme = resolveCollaboratorTheme({ userId: collab.user.id });
        items.push({
          key: `user-${collab.user.id}`,
          userId: collab.user.id,
          name: collab.user.name,
          deviceLabel: collab.sessions?.[0]?.deviceLabel ?? "Web",
          roleLabel: formatRoleLabel(collab.accessRole),
          status: collab.status,
          colorSolid: theme.solid,
          isCurrentTab: false,
          remoteCursor: null,
        });
      }
    }

    // 3. Add current local device/tab at the end
    const selfTheme = resolveCollaboratorTheme({
      userId: currentUser.id,
      tabId: currentTabId,
      duplicateUserSessionIndex: 0,
    });
    const selfSession = selfCollab?.sessions?.find(
      (s) => s.tabId === currentTabId
    );
    items.push({
      key: currentTabId,
      userId: currentUser.id,
      name: currentUser.name,
      deviceLabel: currentDeviceLabel,
      roleLabel: formatRoleLabel(selfCollab?.accessRole ?? "edit"),
      status: selfSession?.status ?? selfCollab?.status ?? "viewing",
      colorSolid: selfTheme.solid,
      isCurrentTab: true,
      remoteCursor: null,
    });

    return items;
  }, [
    collaborators,
    remoteCursors,
    currentUser,
    currentTabId,
    currentDeviceLabel,
  ]);

  if (liveItems.length === 0) {
    return null;
  }

  const remoteCount = liveItems.filter((i) => !i.isCurrentTab).length;
  const anyEditing = liveItems.some((i) => i.status === "editing");
  const visibleStack = liveItems.slice(0, 4);
  const overflowCount = Math.max(0, liveItems.length - visibleStack.length);

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid={testId}
        title={
          remoteCount > 0
            ? `${liveItems.length} active sessions (${remoteCount} live cursor${remoteCount === 1 ? "" : "s"})`
            : "Live collaboration presence (active)"
        }
        aria-label={`Active collaborators: ${liveItems.length}`}
        className="pressable inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
      >
        <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
          {anyEditing || realtimeConnected ? (
            <span
              className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-35"
              aria-hidden="true"
            />
          ) : null}
          <span
            className={`relative inline-flex h-1.5 w-1.5 rounded-full ${
              remoteCount > 0 || realtimeConnected
                ? "bg-emerald-600"
                : "bg-zinc-400"
            }`}
            aria-hidden="true"
          />
        </span>

        <span className="flex items-center -space-x-1.5">
          {visibleStack.map((item) => (
            <span
              key={item.key}
              style={
                item.isCurrentTab
                  ? undefined
                  : {
                      backgroundColor: item.colorSolid,
                      borderColor: "#ffffff",
                      color: "#ffffff",
                    }
              }
              className={`font-mono-meta inline-flex h-5 w-5 items-center justify-center rounded-full border text-[9.5px] font-semibold ring-1 ring-white ${
                item.isCurrentTab
                  ? "border-zinc-300 bg-zinc-100 text-zinc-800"
                  : ""
              }`}
            >
              {getInitials(item.name)}
            </span>
          ))}
          {overflowCount > 0 ? (
            <span className="font-mono-meta tabular-nums inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 px-1 text-[9.5px] font-medium text-zinc-600 ring-1 ring-white">
              +{overflowCount}
            </span>
          ) : null}
        </span>

        {!compact ? (
          <span className="font-mono-meta tabular-nums hidden text-[11px] text-zinc-600 xl:inline">
            {remoteCount > 0 ? `${liveItems.length} live` : "Live"}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Active collaborators"
          data-testid="presence-popover"
          className="animate-popover-in absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-xl border border-zinc-200/90 bg-white p-3 shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-zinc-100 pb-2">
            <div className="flex items-center gap-1.5">
              <Radio
                className="h-3.5 w-3.5 text-zinc-600"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span className="text-xs font-medium text-zinc-900">
                Live sessions &amp; cursors
              </span>
            </div>
            <span className="font-mono-meta tabular-nums rounded bg-zinc-100 px-1.5 py-0.5 text-[10.5px] text-zinc-600">
              {liveItems.length} {liveItems.length === 1 ? "device" : "devices"}
            </span>
          </div>

          <ul className="mt-2 space-y-1.5">
            {liveItems.map((item) => {
              const isEditing = item.status === "editing";
              const canJump = Boolean(item.remoteCursor && onJumpToCursor);

              return (
                <li
                  key={item.key}
                  data-testid={`presence-user-${item.userId}`}
                  className="flex items-center justify-between gap-2 rounded-lg px-1.5 py-1.5 hover:bg-zinc-50"
                >
                  <button
                    type="button"
                    disabled={!canJump}
                    onClick={() => {
                      if (item.remoteCursor && onJumpToCursor) {
                        onJumpToCursor(item.remoteCursor);
                        setOpen(false);
                      }
                    }}
                    title={
                      canJump
                        ? `Jump to ${item.name}'s cursor (${item.deviceLabel})`
                        : undefined
                    }
                    className={`flex min-w-0 flex-1 items-center gap-2 text-left ${
                      canJump ? "cursor-pointer" : "cursor-default"
                    }`}
                  >
                    <span
                      style={
                        item.isCurrentTab
                          ? undefined
                          : {
                              backgroundColor: item.colorSolid,
                              color: "#ffffff",
                            }
                      }
                      className={`font-mono-meta inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${
                        item.isCurrentTab
                          ? "border border-zinc-200 bg-zinc-100 text-zinc-700"
                          : "shadow-2xs"
                      }`}
                    >
                      {getInitials(item.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-zinc-900">
                        {item.name}
                        {item.deviceLabel && item.deviceLabel !== "Web" ? (
                          <span className="ml-1 font-normal text-zinc-500">
                            · {item.deviceLabel}
                          </span>
                        ) : null}
                        {item.isCurrentTab ? (
                          <span className="ml-1 font-normal text-zinc-400">
                            (you)
                          </span>
                        ) : null}
                      </p>
                      <p className="flex items-center gap-1 truncate text-[11px] text-zinc-500">
                        <span>{item.roleLabel}</span>
                        {canJump ? (
                          <span className="inline-flex items-center gap-0.5 text-zinc-700">
                            ·{" "}
                            <LocateFixed
                              className="h-2.5 w-2.5"
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                            Jump to cursor
                          </span>
                        ) : null}
                      </p>
                    </div>
                  </button>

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
        </div>
      ) : null}
    </div>
  );
}
