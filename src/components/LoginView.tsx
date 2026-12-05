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
    "Owns 'Editor UX & Typography Spec' and has Editor access to Alex's Launch Brief.",
  "priya@ajaia-demo.dev":
    "Owns 'Architecture Review Checklist' and has View-only access to Alex's Launch Brief.",
  "omar@ajaia-demo.dev":
    "Starts with no shared documents — ideal for testing new share grants & 403 access checks.",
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
        setError(data.error ?? "Unable to sign in.");
        return;
      }
      onAuthenticated();
    } catch {
      setError("Network error while signing in. Please try again.");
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
        setError(data.error ?? "Invalid credentials.");
        return;
      }
      onAuthenticated();
    } catch {
      setError("Network error while signing in. Please try again.");
    } finally {
      setFormLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-indigo-50/40 px-4 py-10 sm:px-6 lg:py-16">
      <div className="mx-auto max-w-5xl">
        <div className="mb-10 flex flex-col items-center text-center">
          <div className="mb-4 flex h-13 w-13 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-600/20">
            <FileText className="h-7 w-7" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Ajaia Docs
          </h1>
          <p className="mt-2.5 max-w-xl text-base text-slate-600">
            A focused collaborative document editor with structured rich-text
            persistence, <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">.txt</code> /{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">.md</code>{" "}
            file import, and role-aware sharing.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mx-auto mb-6 max-w-2xl rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
          >
            {error}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Instant Reviewer Switcher Cards */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7 sm:p-7">
            <div className="mb-5 flex items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  1-Click Reviewer Access
                </span>
                <h2 className="mt-2 text-lg font-bold text-slate-900">
                  Choose a Seeded Workspace Account
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Click any account to enter immediately — you can switch between
                  accounts anytime from the top bar to test sharing.
                </p>
              </div>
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
                    className="group flex w-full items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 disabled:opacity-60"
                  >
                    <div className="flex items-start gap-3.5">
                      <UserAvatar
                        name={user.name}
                        color={user.avatarColor}
                        size="md"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {user.name}
                          </span>
                          <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200">
                            {user.roleTitle}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-medium text-slate-500">
                          {user.email}
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                          {ACCOUNT_DESCRIPTIONS[user.email] ??
                            "Seeded collaborator account for testing document ownership and sharing."}
                        </p>
                      </div>
                    </div>
                    <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-600 shadow-2xs ring-1 ring-slate-200 transition group-hover:bg-indigo-600 group-hover:text-white group-hover:ring-indigo-600">
                      {isLoading ? "Entering…" : "Enter"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Standard Email + Password Form */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5 sm:p-7">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                <KeyRound className="h-3.5 w-3.5" />
                Credentials Sign-In
              </div>
              <h2 className="mt-2 text-lg font-bold text-slate-900">
                Sign in with Email &amp; Password
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                All seeded accounts share the review password{" "}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">
                  {DEMO_PASSWORD}
                </code>
                .
              </p>

              <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-slate-700 uppercase tracking-wide"
                  >
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@ajaia-demo.dev"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700 uppercase tracking-wide"
                  >
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={formLoading || loadingUserId !== null}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {formLoading ? "Signing in…" : "Sign in with Credentials"}
                </button>
              </form>
            </div>

            <div className="mt-6 rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs text-slate-600">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Session &amp; Access Security
              </div>
              <p className="mt-1 leading-relaxed">
                Sessions use HMAC-signed HTTP-only cookies. Every document read,
                update, file import, and share mutation verifies ownership or
                collaborator permissions on the server.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
