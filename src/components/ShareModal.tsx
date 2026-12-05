"use client";

import React, { useEffect, useState } from "react";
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

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const candidateUsers = allUsers.filter((u) => u.id !== document.owner.id);

  const handleGrantShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTarget.trim()) {
      setError("Select a collaborator from the workspace list first.");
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
        setError(data.error ?? "Could not share document. Please try again.");
        return;
      }

      onDocumentUpdated(data.document);
      setSelectedTarget("");
      setSuccessNote("Collaborator access updated.");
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
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="animate-modal-in max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="share-modal-title"
                className="truncate text-lg font-bold text-slate-900"
              >
                Share &ldquo;{document.title}&rdquo;
              </h2>
              <p className="text-xs text-slate-600">
                {document.isOwner
                  ? "Grant or revoke collaborator access across workspace accounts."
                  : `Owned by ${document.owner.name} — only the owner can modify sharing.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
            aria-label="Close share modal"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {document.isOwner ? (
          <form onSubmit={handleGrantShare} className="mt-5 space-y-3">
            <label
              htmlFor="share-collaborator-select"
              className="block text-xs font-semibold tracking-wide text-slate-700 uppercase"
            >
              Grant Access to Collaborator
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                id="share-collaborator-select"
                name="collaborator"
                value={selectedTarget}
                onChange={(e) => {
                  setSelectedTarget(e.target.value);
                  setError(null);
                  setSuccessNote(null);
                }}
                data-testid="share-user-select"
                className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/25 focus-visible:outline-none"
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
                name="permission"
                aria-label="Permission level for selected collaborator"
                value={permission}
                onChange={(e) =>
                  setPermission(e.target.value as SharePermission)
                }
                data-testid="share-permission-select"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/25 focus-visible:outline-none"
              >
                <option value="edit">Can edit</option>
                <option value="view">Can view</option>
              </select>

              <button
                type="submit"
                disabled={submitting || !selectedTarget}
                data-testid="share-submit-button"
                className="pressable inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                {submitting ? "Saving…" : "Share"}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              You have{" "}
              <strong>
                {document.accessRole === "edit" ? "Can edit" : "View only"}
              </strong>{" "}
              access granted by {document.owner.name}.
            </span>
          </div>
        )}

        <div aria-live="polite">
          {error ? (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          ) : null}

          {successNote ? (
            <div className="mt-3 flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-700">
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{successNote}</span>
            </div>
          ) : null}
        </div>

        <div className="mt-5">
          <h3 className="tabular-nums text-xs font-semibold tracking-wide text-slate-600 uppercase">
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
                        aria-label={`Access permission for ${share.user.name}`}
                        value={share.permission}
                        onChange={(e) =>
                          handleChangePermission(
                            share.user.email,
                            share.user.id,
                            e.target.value as SharePermission
                          )
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/25 focus-visible:outline-none"
                      >
                        <option value="edit">Can edit</option>
                        <option value="view">Can view</option>
                      </select>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRevoke(share.user.id)}
                        title={`Revoke access for ${share.user.name}`}
                        aria-label={`Revoke access for ${share.user.name}`}
                        className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:outline-none"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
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
            className="pressable rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
