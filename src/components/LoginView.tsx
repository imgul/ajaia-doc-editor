"use client";

import React, { useState } from "react";
import { ArrowRight, FileText, Lock } from "lucide-react";
import { DEMO_PASSWORD } from "@/lib/seed-data";
import type { PublicUser } from "@/lib/types";
import { UserAvatar } from "./UserAvatar";

interface LoginViewProps {
  users: PublicUser[];
  onAuthenticated: () => void;
}

const ACCOUNT_DESCRIPTIONS: Record<string, string> = {
  "alex@ajaia-demo.dev":
    "Owns 2 documents (1 shared, 1 private) and has shared access to 2 collaborator docs.",
  "sam@ajaia-demo.dev":
    "Owns “Editor UX & Typography Spec” and can edit Alex’s Launch Brief.",
  "priya@ajaia-demo.dev":
    "Owns “Architecture Review Checklist” and has view-only access to Alex’s Launch Brief.",
  "omar@ajaia-demo.dev":
    "Starts with 0 shared documents — useful for testing new share grants and 403 checks.",
};

export function LoginView({ users, onAuthenticated }: LoginViewProps) {
  const [email, setEmail] = useState("alex@ajaia-demo.dev");
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [loadingUserId, setLoadingUserId] = useState<string | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleQuickSignIn = async (userId: string) => {
    setError(null);
    setLoadingUserId(userId);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demoUserId: userId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(
          data.error ?? "Unable to sign in. Choose another workspace account."
        );
        return;
      }
      onAuthenticated();
    } catch {
      setError("Network error while signing in. Check your connection and retry.");
    } finally {
      setLoadingUserId(null);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFormLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(
          data.error ??
            "Invalid email or password. Use one of the seeded accounts and review password."
        );
        return;
      }
      onAuthenticated();
    } catch {
      setError("Network error while signing in. Check your connection and retry.");
    } finally {
      setFormLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#fafafa]">
      {/* Quiet Top Bar */}
      <header className="border-b border-zinc-200/80 bg-white">
        <div className="mx-auto flex h-13 max-w-5xl items-center justify-between gap-2 px-4 sm:h-14 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-zinc-900 text-white">
              <FileText
                className="h-4 w-4"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </span>
            <span
              translate="no"
              className="text-[15px] font-medium tracking-tight text-zinc-900"
            >
              Ajaia Docs
            </span>
          </div>
          <span className="hidden text-xs text-zinc-500 sm:inline">
            Collaborative document workspace
          </span>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12 lg:py-16"
      >
        <div className="max-w-2xl">
          <h1 className="text-2xl font-medium tracking-tight text-balance text-zinc-900 sm:text-3xl lg:text-4xl">
            Structured documents with calm formatting and explicit access
            control
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-zinc-600">
            Draft rich-text specs, import{" "}
            <code
              translate="no"
              className="font-mono-meta rounded border border-zinc-200/90 bg-white px-1.5 py-0.5 text-xs text-zinc-800"
            >
              .txt
            </code>{" "}
            and{" "}
            <code
              translate="no"
              className="font-mono-meta rounded border border-zinc-200/90 bg-white px-1.5 py-0.5 text-xs text-zinc-800"
            >
              .md
            </code>{" "}
            files into editable blocks, and share documents with edit or
            view-only permissions.
          </p>
        </div>

        <div aria-live="polite">
          {error ? (
            <div
              role="alert"
              className="mt-6 max-w-2xl rounded-lg border border-red-200 bg-red-50/70 px-4 py-2.5 text-sm text-red-700"
            >
              {error}
            </div>
          ) : null}
        </div>

        <div className="mt-8 grid items-start gap-7 sm:mt-10 sm:gap-8 lg:grid-cols-12">
          {/* Left: Seeded Workspace Accounts */}
          <section
            aria-labelledby="quick-signin-heading"
            className="lg:col-span-7"
          >
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2
                id="quick-signin-heading"
                className="text-sm font-medium text-zinc-900"
              >
                Workspace accounts
              </h2>
              <span className="text-xs text-zinc-500">
                1-click entry · switch anytime in header
              </span>
            </div>

            <div className="divide-y divide-zinc-200/70 overflow-hidden rounded-xl border border-zinc-200/80 bg-white">
              {users.map((user) => {
                const isLoading = loadingUserId === user.id;
                return (
                  <button
                    key={user.id}
                    type="button"
                    disabled={loadingUserId !== null || formLoading}
                    onClick={() => handleQuickSignIn(user.id)}
                    data-testid={`demo-login-${user.email}`}
                    className="pressable group flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-zinc-50/90 focus-visible:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-900 focus-visible:outline-none disabled:opacity-60 sm:gap-4 sm:px-5 sm:py-4"
                  >
                    <div className="flex min-w-0 items-start gap-3 sm:gap-3.5">
                      <UserAvatar name={user.name} size="md" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="text-sm font-medium text-zinc-900">
                            {user.name}
                          </span>
                          <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 text-[11px] text-zinc-600">
                            {user.roleTitle}
                          </span>
                        </div>
                        <p className="font-mono-meta mt-0.5 truncate text-xs text-zinc-500">
                          {user.email}
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                          {ACCOUNT_DESCRIPTIONS[user.email] ??
                            "Seeded collaborator account for testing document ownership and sharing."}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-zinc-500 transition-colors group-hover:text-zinc-900 sm:gap-1.5">
                      <span className="hidden sm:inline">
                        {isLoading ? "Entering…" : "Enter"}
                      </span>
                      <ArrowRight
                        className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right: Standard Email + Password Form */}
          <section
            aria-labelledby="credentials-signin-heading"
            className="lg:col-span-5"
          >
            <div className="mb-3">
              <h2
                id="credentials-signin-heading"
                className="text-sm font-medium text-zinc-900"
              >
                Sign in with credentials
              </h2>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-white p-6">
              <p className="text-xs leading-relaxed text-zinc-500">
                All 4 seeded accounts share the review password{" "}
                <code
                  translate="no"
                  className="font-mono-meta rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 text-[11px] text-zinc-800"
                >
                  {DEMO_PASSWORD}
                </code>
              </p>

              <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Email address
                  </label>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@ajaia-demo.dev"
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900/15 focus-visible:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Password
                  </label>
                  <input
                    id="login-password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900/15 focus-visible:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={formLoading || loadingUserId !== null}
                  className="pressable flex h-10 w-full items-center justify-center rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
                >
                  {formLoading ? "Signing in…" : "Sign in"}
                </button>
              </form>

              <div className="mt-5 flex items-start gap-2.5 border-t border-zinc-100 pt-4 text-xs leading-relaxed text-zinc-500">
                <Lock
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span>
                  HTTP-only HMAC session cookies with constant-time credential
                  verification and server-enforced access checks.
                </span>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
