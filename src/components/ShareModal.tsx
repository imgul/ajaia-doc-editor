"use client";

import React, { useState } from "react";
import { AlertCircle, Check, Lock, Trash2, UserPlus, Users, X } from "lucide-react";
import type {
  DocumentDetail,
  PublicUser,
  SharePermission,
} from "@/lib/types";
import { UserAvatar } from "./UserAvatar";

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  document: DocumentDetail;
  allUsers: PublicUser[];
  onDocumentUpdated: (updated: DocumentDetail) => void;
}

export function ShareModal({
  open,
  onClose,
  document,
  allUsers,
  onDocumentUpdated,
}: ShareModalProps) {
  const [selectedTarget, setSelectedTarget] = useState("");
  const [permission, setPermission] = useState<SharePermission>("edit");
  const [submitting, setSubmitting] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);

  if (!open) return null;

  const candidateUsers = allUsers.filter((u) => u.id !== document.owner.id);

  const handleGrantShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTarget.trim()) {
      setError("Select a collaborator or enter an email address.");
      return;
    }

    setError(null);
    setSuccessNote(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/documents/${document.id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: selectedTarget.trim(),
          permission,
        }),
      });
      const data = (await res.json()) as {
        document?: DocumentDetail;
        error?: string;
      };

      if (!res.ok || !data.document) {
        setError(data.error ?? "Could not share document.");
        return;
      }

      onDocumentUpdated(data.document);
      setSelectedTarget("");
      setSuccessNote("Access updated.");
    } catch {
      setError("Network error while updating sharing settings.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePermission = async (
    userEmail: string,
    userId: string,
    nextPerm: SharePermission
  ) => {
    setError(null);
    setSuccessNote(null);
    setBusyUserId(userId);
    try {
      const res = await fetch(`/api/documents/${document.id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: userEmail,
          permission: nextPerm,
        }),
      });
      const data = (await res.json()) as {
        document?: DocumentDetail;
        error?: string;
      };
      if (!res.ok || !data.document) {
        setError(data.error ?? "Failed to update permission.");
        return;
      }
      onDocumentUpdated(data.document);
    } catch {
      setError("Network error while updating permission.");
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRevoke = async (userId: string) => {
    setError(null);
    setSuccessNote(null);
    setBusyUserId(userId);
    try {
      const res = await fetch(
        `/api/documents/${document.id}/shares?userId=${encodeURIComponent(userId)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as {
        document?: DocumentDetail;
        error?: string;
      };
      if (!res.ok || !data.document) {
        setError(data.error ?? "Failed to revoke access.");
        return;
      }
      onDocumentUpdated(data.document);
    } catch {
      setError("Network error while revoking access.");
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="share-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                Share &ldquo;{document.title}&rdquo;
              </h2>
              <p className="text-xs text-slate-500">
                {document.isOwner
                  ? "Grant or revoke collaborator access across workspace accounts."
                  : `Owned by ${document.owner.name} — only the owner can modify sharing.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {document.isOwner ? (
          <form onSubmit={handleGrantShare} className="mt-5 space-y-3">
            <label className="block text-xs font-semibold tracking-wide text-slate-700 uppercase">
              Grant Access to Collaborator
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={selectedTarget}
                onChange={(e) => {
                  setSelectedTarget(e.target.value);
                  setError(null);
                  setSuccessNote(null);
                }}
                data-testid="share-user-select"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              >
                <option value="">Select a workspace user…</option>
                {candidateUsers.map((u) => {
                  const existing = document.shares.find(
                    (s) => s.user.id === u.id
                  );
                  return (
                    <option key={u.id} value={u.email}>
                      {u.name} ({u.email})
                      {existing ? ` — currently ${existing.permission}` : ""}
                    </option>
                  );
                })}
              </select>

              <select
                value={permission}
                onChange={(e) =>
                  setPermission(e.target.value as SharePermission)
                }
                data-testid="share-permission-select"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                <option value="edit">Can edit</option>
                <option value="view">Can view</option>
              </select>

              <button
                type="submit"
                disabled={submitting || !selectedTarget}
                data-testid="share-submit-button"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                {submitting ? "Saving…" : "Share"}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              You have <strong>{document.accessRole === "edit" ? "Can edit" : "View only"}</strong>{" "}
              access granted by {document.owner.name}.
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successNote && (
          <div className="mt-3 flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-700">
            <Check className="h-4 w-4" />
            <span>{successNote}</span>
          </div>
        )}

        <div className="mt-5">
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            People with Access ({1 + document.shares.length})
          </h3>

          <div className="mt-2.5 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {/* Document Owner */}
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <UserAvatar
                  name={document.owner.name}
                  color={document.owner.avatarColor}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {document.owner.name}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {document.owner.email}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                Owner
              </span>
            </div>

            {/* Shared Collaborators */}
            {document.shares.map((share) => {
              const isBusy = busyUserId === share.user.id;
              return (
                <div
                  key={share.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <UserAvatar
                      name={share.user.name}
                      color={share.user.avatarColor}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {share.user.name}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {share.user.email}
                      </p>
                    </div>
                  </div>

                  {document.isOwner ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <select
                        disabled={isBusy}
                        value={share.permission}
                        onChange={(e) =>
                          handleChangePermission(
                            share.user.email,
                            share.user.id,
                            e.target.value as SharePermission
                          )
                        }
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="edit">Can edit</option>
                        <option value="view">Can view</option>
                      </select>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRevoke(share.user.id)}
                        title="Revoke access"
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                      {share.permission === "edit" ? "Can edit" : "Can view"}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
