"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, FileText, LogOut, Users } from "lucide-react";
import type { PublicUser } from "@/lib/types";
import { UserAvatar } from "./UserAvatar";

interface AccountSwitcherBarProps {
  currentUser: PublicUser;
  allUsers: PublicUser[];
  onSwitchUser: (userId: string) => Promise<void>;
  onLogout: () => Promise<void>;
  leftSlot?: React.ReactNode;
  rightActions?: React.ReactNode;
}

export function AccountSwitcherBar({
  currentUser,
  allUsers,
  onSwitchUser,
  onLogout,
  leftSlot,
  rightActions,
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
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 pt-[env(safe-area-inset-top,0px)] backdrop-blur-xs">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {leftSlot ? (
            leftSlot
          ) : (
            <Link
              href="/"
              className="pressable flex items-center gap-2.5 rounded-lg py-1 pr-2 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <span
                  translate="no"
                  className="block text-base font-bold tracking-tight text-slate-900"
                >
                  Ajaia Docs
                </span>
                <span className="hidden text-xs text-slate-500 sm:block">
                  Collaborative Document Workspace
                </span>
              </div>
            </Link>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {rightActions}

          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="pressable flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pr-3 pl-1.5 text-left text-sm hover:border-slate-300 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={`Account menu for ${currentUser.name}`}
              data-testid="account-switcher-trigger"
            >
              <UserAvatar
                name={currentUser.name}
                color={currentUser.avatarColor}
                size="sm"
              />
              <span className="hidden max-w-[130px] truncate font-medium text-slate-800 sm:block">
                {currentUser.name}
              </span>
              <ChevronDown
                className="h-3.5 w-3.5 text-slate-500"
                aria-hidden="true"
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Workspace accounts"
                className="animate-popover-in absolute right-0 mt-2 w-76 overscroll-contain rounded-xl border border-slate-200 bg-white p-2 shadow-lg ring-1 ring-black/5"
              >
                <div className="border-b border-slate-100 px-3 py-2">
                  <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                    Signed in as
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                    {currentUser.name}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {currentUser.email}
                  </p>
                </div>

                <div className="py-1.5">
                  <div className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                    <Users className="h-3 w-3" aria-hidden="true" />
                    Quick Switch Reviewer Account
                  </div>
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
                        className={`pressable flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none ${
                          isCurrent
                            ? "bg-indigo-50/80 text-indigo-950"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <UserAvatar
                            name={user.name}
                            color={user.avatarColor}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {user.name}
                              {isBusy ? " (Switching…)" : ""}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {user.roleTitle} · {user.email}
                            </p>
                          </div>
                        </div>
                        {isCurrent && (
                          <Check
                            className="h-4 w-4 shrink-0 text-indigo-600"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="border-t border-slate-100 pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      setMenuOpen(false);
                      await onLogout();
                    }}
                    className="pressable flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:outline-none"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
