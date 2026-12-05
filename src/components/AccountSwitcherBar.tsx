"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, FileText, LogOut } from "lucide-react";
import type { PublicUser } from "@/lib/types";
import { UserAvatar } from "./UserAvatar";

interface AccountSwitcherBarProps {
  currentUser: PublicUser;
  allUsers: PublicUser[];
  onSwitchUser: (userId: string) => Promise<void>;
  onLogout: () => Promise<void>;
  leftSlot?: React.ReactNode;
  rightActions?: React.ReactNode;
  mobileSubBar?: React.ReactNode;
  maxWidthClass?: string;
}

export function AccountSwitcherBar({
  currentUser,
  allUsers,
  onSwitchUser,
  onLogout,
  leftSlot,
  rightActions,
  mobileSubBar,
  maxWidthClass = "max-w-6xl",
}: AccountSwitcherBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handleOutsideClick(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const handleSelectUser = async (userId: string) => {
    if (userId === currentUser.id) {
      setMenuOpen(false);
      return;
    }
    setSwitchingId(userId);
    try {
      await onSwitchUser(userId);
      setMenuOpen(false);
    } finally {
      setSwitchingId(null);
    }
  };

  return (
    <header className="sticky top-0 z-30 w-full border-b border-zinc-200/80 bg-white/95 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xs">
      <div
        className={`mx-auto flex h-13 sm:h-14 ${maxWidthClass} items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          {leftSlot ? (
            leftSlot
          ) : (
            <Link
              href="/"
              className="pressable flex items-center gap-2.5 rounded-lg py-1 pr-2 hover:opacity-85 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-900 text-white">
                <FileText
                  className="h-4 w-4"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </span>
              <span
                translate="no"
                className="truncate text-[15px] font-medium tracking-tight text-zinc-900"
              >
                Ajaia Docs
              </span>
            </Link>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {rightActions}

          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="pressable flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white pr-2 pl-1.5 text-left text-[13px] hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none sm:gap-2 sm:pr-2.5"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={`Account menu for ${currentUser.name}`}
              data-testid="account-switcher-trigger"
            >
              <UserAvatar name={currentUser.name} size="xs" emphasis="solid" />
              <span className="hidden max-w-[120px] truncate font-medium text-zinc-800 lg:block">
                {currentUser.name}
              </span>
              <ChevronDown
                className="h-3.5 w-3.5 text-zinc-500"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </button>

            {menuOpen ? (
              <div
                role="menu"
                aria-label="Workspace accounts"
                className="animate-popover-in absolute right-0 z-50 mt-2 w-72 max-w-[calc(100vw-1.5rem)] overscroll-contain rounded-xl border border-zinc-200/90 bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.06)]"
              >
                <div className="border-b border-zinc-100 px-2.5 py-2">
                  <p className="text-xs text-zinc-500">Signed in</p>
                  <p className="mt-0.5 truncate text-sm font-medium text-zinc-900">
                    {currentUser.name}
                  </p>
                  <p className="truncate text-xs text-zinc-500">
                    {currentUser.email}
                  </p>
                </div>

                <div className="py-1">
                  <p className="px-2.5 pt-1.5 pb-1 text-xs text-zinc-500">
                    Switch account
                  </p>
                  {allUsers.map((user) => {
                    const isCurrent = user.id === currentUser.id;
                    const isBusy = switchingId === user.id;
                    return (
                      <button
                        key={user.id}
                        type="button"
                        role="menuitem"
                        disabled={switchingId !== null}
                        onClick={() => handleSelectUser(user.id)}
                        data-testid={`switch-user-${user.email}`}
                        className={`pressable flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
                          isCurrent
                            ? "bg-zinc-100 text-zinc-900"
                            : "text-zinc-700 hover:bg-zinc-50"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <UserAvatar
                            name={user.name}
                            size="sm"
                            emphasis={isCurrent ? "solid" : "subtle"}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium">
                              {user.name}
                              {isBusy ? " (Switching…)" : ""}
                            </p>
                            <p className="truncate text-xs text-zinc-500">
                              {user.roleTitle} · {user.email}
                            </p>
                          </div>
                        </div>
                        {isCurrent ? (
                          <Check
                            className="h-4 w-4 shrink-0 text-zinc-900"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <div className="border-t border-zinc-100 pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      setMenuOpen(false);
                      await onLogout();
                    }}
                    className="pressable flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
                  >
                    <LogOut
                      className="h-4 w-4 text-zinc-500"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    Sign out
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {mobileSubBar ? (
        <div className="border-t border-zinc-100 md:hidden">
          <div
            className={`mx-auto flex h-10 ${maxWidthClass} items-center justify-between gap-2 px-3`}
          >
            {mobileSubBar}
          </div>
        </div>
      ) : null}
    </header>
  );
}
