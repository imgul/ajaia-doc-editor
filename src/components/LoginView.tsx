"use client";

import React, { useState } from "react";
import { ArrowRight, FileText, KeyRound, ShieldCheck, Sparkles } from "lucide-react";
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
    "Owns “Editor UX & Typography Spec” and has Editor access to Alex’s Launch Brief.",
  "priya@ajaia-demo.dev":
    "Owns “Architecture Review Checklist” and has View-only access to Alex’s Launch Brief.",
  "omar@ajaia-demo.dev":
    "Starts with 0 shared documents — ideal for testing new share grants & 403 access checks.",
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
        setError(data.error ?? "Unable to sign in. Please choose another account.");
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
    <main
      id="main-content"
      className="min-h-dvh bg-gradient-to-b from-slate-50 via-white to-indigo-50/40 px-4 py-10 sm:px-6 lg:py-16"
    >
      <div className="mx-auto max-w-5xl">
        <div className="mb-10 flex flex-col items-center text-center">
          <div className="mb-4 flex h-13 w-13 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-600/20">
            <FileText className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1
            translate="no"
            className="text-3xl font-bold tracking-tight text-balance text-slate-900 sm:text-4xl"
          >
            Ajaia Docs
          </h1>
          <p className="mt-2.5 max-w-xl text-base leading-relaxed text-pretty text-slate-600">
            A focused collaborative document editor with structured rich-text
            persistence,{" "}
            <code
              translate="no"
              className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800"
            >
              .txt
            </code>{" "}
            &amp;{" "}
            <code
              translate="no"
              className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800"
            >
              .md
            </code>{" "}
            file import, and role-aware sharing.
          </p>
        </div>

        <div aria-live="polite">
          {error ? (
            <div
              role="alert"
              className="mx-auto mb-6 max-w-2xl rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
            >
              {error}
            </div>
          ) : null}
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Instant Reviewer Switcher Cards */}
          <section
            aria-labelledby="quick-signin-heading"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7 lg:col-span-7"
          >
            <div className="mb-5">
              <div className="flex items-center gap-2">
                <Sparkles
                  className="h-4 w-4 text-indigo-600"
                  aria-hidden="true"
                />
                <h2
                  id="quick-signin-heading"
                  className="text-lg font-bold text-slate-900"
                >
                  Choose a Seeded Workspace Account
                </h2>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                Select any account for instant 1-click entry. Switch accounts
                anytime from the top bar to test sharing &amp; permissions.
              </p>
            </div>

            <div className="space-y-3">
              {users.map((user) => {
                const isLoading = loadingUserId === user.id;
                return (
                  <button
                    key={user.id}
                    type="button"
                    disabled={loadingUserId !== null || formLoading}
                    onClick={() => handleQuickSignIn(user.id)}
                    data-testid={`demo-login-${user.email}`}
                    className="pressable group flex w-full items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-left hover:border-indigo-300 hover:bg-indigo-50/40 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none disabled:opacity-60"
                  >
                    <div className="flex min-w-0 items-start gap-3.5">
                      <UserAvatar
                        name={user.name}
                        color={user.avatarColor}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {user.name}
                          </span>
                          <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200">
                            {user.roleTitle}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs font-medium text-slate-500">
                          {user.email}
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                          {ACCOUNT_DESCRIPTIONS[user.email] ??
                            "Seeded collaborator account for testing document ownership and sharing."}
                        </p>
                      </div>
                    </div>
                    <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-600 shadow-2xs ring-1 ring-slate-200 transition-colors group-hover:bg-indigo-600 group-hover:text-white group-hover:ring-indigo-600">
                      {isLoading ? "Entering…" : "Enter"}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Standard Email + Password Form */}
          <section
            aria-labelledby="credentials-signin-heading"
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7 lg:col-span-5"
          >
            <div>
              <div className="flex items-center gap-2">
                <KeyRound
                  className="h-4 w-4 text-slate-700"
                  aria-hidden="true"
                />
                <h2
                  id="credentials-signin-heading"
                  className="text-lg font-bold text-slate-900"
                >
                  Sign In with Email &amp; Password
                </h2>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                All 4 seeded accounts share the review password{" "}
                <code
                  translate="no"
                  className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800"
                >
                  {DEMO_PASSWORD}
                </code>
                .
              </p>

              <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold tracking-wide text-slate-700 uppercase"
                  >
                    Email Address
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
                    placeholder="alex@ajaia-demo.dev…"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/25 focus-visible:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold tracking-wide text-slate-700 uppercase"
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
                    placeholder="Enter password…"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/25 focus-visible:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={formLoading || loadingUserId !== null}
                  className="pressable flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
                >
                  {formLoading ? "Signing in…" : "Sign In with Credentials"}
                </button>
              </form>
            </div>

            <div className="mt-6 rounded-xl border border-slate-200/70 bg-slate-50 p-4 text-xs text-slate-600">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <ShieldCheck
                  className="h-4 w-4 text-emerald-600"
                  aria-hidden="true"
                />
                Session &amp; Access Security
              </div>
              <p className="mt-1 leading-relaxed">
                Sessions use HMAC-signed HTTP-only cookies with constant-time
                verification. Every document read, edit, import, and share
                mutation enforces ownership and role permissions on the server.
              </p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
