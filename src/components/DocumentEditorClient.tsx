"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Crown,
  Eye,
  FileText,
  Loader2,
  Pencil,
  Save,
  Share2,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { canEditDocument } from "@/lib/access";
import type { DocumentDetail, PublicUser, TipTapDoc } from "@/lib/types";
import { validateDocumentTitle } from "@/lib/validation";
import { AccountSwitcherBar } from "./AccountSwitcherBar";
import { ConfirmDeleteModal } from "./ConfirmDeleteModal";
import { LoginView } from "./LoginView";
import { RichTextEditor } from "./RichTextEditor";
import { ShareModal } from "./ShareModal";

interface DocumentEditorClientProps {
  documentId: string;
  initialUser: PublicUser | null;
  initialUsers: PublicUser[];
  initialDocument: DocumentDetail | null;
  initialErrorStatus: number | null;
  initialErrorMessage: string | null;
}

type SaveStatus = "saved" | "dirty" | "saving" | "error";

export function DocumentEditorClient({
  documentId,
  initialUser,
  initialUsers,
  initialDocument,
  initialErrorStatus,
  initialErrorMessage,
}: DocumentEditorClientProps) {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(initialUser);
  const [allUsers, setAllUsers] = useState<PublicUser[]>(initialUsers);
  const [doc, setDoc] = useState<DocumentDetail | null>(initialDocument);
  const [errorStatus, setErrorStatus] = useState<number | null>(
    initialErrorStatus
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialErrorMessage
  );

  const [titleInput, setTitleInput] = useState(initialDocument?.title ?? "");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [editorContent, setEditorContent] = useState<TipTapDoc | null>(
    initialDocument?.content ?? null
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const pendingSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDraftRef = useRef<{ title: string; content: TipTapDoc | null }>({
    title: initialDocument?.title ?? "",
    content: initialDocument?.content ?? null,
  });

  useEffect(() => {
    latestDraftRef.current = { title: titleInput, content: editorContent };
  }, [titleInput, editorContent]);

  useEffect(() => {
    return () => {
      if (pendingSaveTimerRef.current) {
        clearTimeout(pendingSaveTimerRef.current);
      }
    };
  }, []);

  const canEdit = doc ? canEditDocument(doc.accessRole) : false;

  const persistChanges = useCallback(
    async (draftTitle: string, draftContent: TipTapDoc | null) => {
      if (!doc || !canEditDocument(doc.accessRole)) return false;

      const titleCheck = validateDocumentTitle(draftTitle);
      if (!titleCheck.ok) {
        setTitleError(titleCheck.error);
        setSaveStatus("error");
        setSaveError(titleCheck.error);
        return false;
      }

      setTitleError(null);
      setSaveError(null);
      setSaveStatus("saving");

      try {
        const res = await fetch(`/api/documents/${documentId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: titleCheck.value,
            content: draftContent ?? doc.content,
          }),
        });
        const data = (await res.json()) as {
          document?: DocumentDetail;
          error?: string;
        };

        if (!res.ok || !data.document) {
          setSaveStatus("error");
          setSaveError(data.error ?? "Failed to save changes.");
          return false;
        }

        setDoc(data.document);
        setTitleInput(data.document.title);
        setSaveStatus("saved");
        return true;
      } catch {
        setSaveStatus("error");
        setSaveError("Network error while saving. Click Retry Save when reconnected.");
        return false;
      }
    },
    [doc, documentId]
  );

  const scheduleAutosave = useCallback(
    (nextTitle: string, nextContent: TipTapDoc | null) => {
      if (pendingSaveTimerRef.current) {
        clearTimeout(pendingSaveTimerRef.current);
      }
      setSaveStatus("dirty");
      pendingSaveTimerRef.current = setTimeout(() => {
        void persistChanges(nextTitle, nextContent);
      }, 1000);
    },
    [persistChanges]
  );

  // Cmd/Ctrl+S keyboard shortcut for immediate save
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!canEdit) return;
        if (pendingSaveTimerRef.current) {
          clearTimeout(pendingSaveTimerRef.current);
        }
        void persistChanges(
          latestDraftRef.current.title,
          latestDraftRef.current.content
        );
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canEdit, persistChanges]);

  // Warn before closing tab if unsaved edits exist
  useEffect(() => {
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      if (saveStatus === "dirty" || saveStatus === "saving") {
        e.preventDefault();
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [saveStatus]);

  const reloadForActiveSession = useCallback(async () => {
    const [meRes, docRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch(`/api/documents/${documentId}`, { cache: "no-store" }),
    ]);

    const meData = (await meRes.json()) as {
      currentUser: PublicUser | null;
      users: PublicUser[];
    };
    setCurrentUser(meData.currentUser);
    setAllUsers(meData.users ?? []);

    if (!meData.currentUser) {
      setDoc(null);
      return;
    }

    const docData = (await docRes.json()) as {
      document?: DocumentDetail;
      error?: string;
    };

    if (!docRes.ok || !docData.document) {
      setDoc(null);
      setErrorStatus(docRes.status);
      setErrorMessage(
        docData.error ?? "Unable to load this document for the selected user."
      );
      return;
    }

    setErrorStatus(null);
    setErrorMessage(null);
    setDoc(docData.document);
    setTitleInput(docData.document.title);
    setEditorContent(docData.document.content);
    setSaveStatus("saved");
    setSaveError(null);
    setTitleError(null);
  }, [documentId]);

  const handleSwitchUser = async (userId: string) => {
    // Flush unsaved edits before switching identity
    if (canEdit && saveStatus === "dirty") {
      if (pendingSaveTimerRef.current) {
        clearTimeout(pendingSaveTimerRef.current);
      }
      await persistChanges(
        latestDraftRef.current.title,
        latestDraftRef.current.content
      );
    }

    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ demoUserId: userId }),
    });
    if (res.ok) {
      await reloadForActiveSession();
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setCurrentUser(null);
    setDoc(null);
  };

  const handleConfirmDelete = async () => {
    if (!doc || !doc.isOwner) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDeleteModalOpen(false);
        router.push("/");
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setSaveError(data.error ?? "Failed to delete document.");
        setDeleteModalOpen(false);
      }
    } finally {
      setDeleting(false);
    }
  };

  if (!currentUser) {
    return (
      <LoginView
        users={allUsers}
        onAuthenticated={() => {
          void reloadForActiveSession();
        }}
      />
    );
  }

  // Unauthorized (403) or Missing (404) State — keeps AccountSwitcherBar visible!
  if (!doc) {
    return (
      <div className="min-h-dvh bg-slate-50">
        <AccountSwitcherBar
          currentUser={currentUser}
          allUsers={allUsers}
          onSwitchUser={handleSwitchUser}
          onLogout={handleLogout}
        />

        <main
          id="main-content"
          className="mx-auto max-w-xl px-4 py-16 text-center"
        >
          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-slate-900">
              {errorStatus === 403
                ? "Access Restricted"
                : "Document Not Found"}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {errorMessage ??
                "You do not have access to view this document with the current account."}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Signed in as <strong>{currentUser.name}</strong> (
              {currentUser.email}). Switch accounts in the top-right menu or
              return to your workspace.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <Link
                href="/"
                className="pressable inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Workspace
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-slate-100/70">
      <AccountSwitcherBar
        currentUser={currentUser}
        allUsers={allUsers}
        onSwitchUser={handleSwitchUser}
        onLogout={handleLogout}
        leftSlot={
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Link
              href="/"
              title="Back to all documents"
              aria-label="Back to all documents"
              className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {canEdit ? (
                  <input
                    type="text"
                    name="document-title"
                    autoComplete="off"
                    value={titleInput}
                    maxLength={200}
                    placeholder="Untitled Document…"
                    aria-label="Document title"
                    data-testid="document-title-input"
                    onChange={(e) => {
                      const next = e.target.value;
                      setTitleInput(next);
                      if (!next.trim()) {
                        setTitleError("Document title cannot be empty.");
                      } else {
                        setTitleError(null);
                        scheduleAutosave(next, editorContent);
                      }
                    }}
                    onBlur={() => {
                      if (!titleInput.trim()) {
                        setTitleInput(doc.title);
                        setTitleError(null);
                        return;
                      }
                      if (titleInput.trim() !== doc.title) {
                        if (pendingSaveTimerRef.current) {
                          clearTimeout(pendingSaveTimerRef.current);
                        }
                        void persistChanges(titleInput, editorContent);
                      }
                    }}
                    className={`min-w-[160px] max-w-md rounded-lg border px-2 py-0.5 text-base font-bold text-slate-900 transition-colors focus:bg-white focus-visible:ring-2 focus-visible:outline-none ${
                      titleError
                        ? "border-rose-400 bg-rose-50/40 focus-visible:ring-rose-500/25"
                        : "border-transparent bg-transparent hover:border-slate-200 focus:border-indigo-500 focus-visible:ring-indigo-500/25"
                    }`}
                  />
                ) : (
                  <h1 className="truncate px-1 text-base font-bold text-slate-900">
                    {doc.title}
                  </h1>
                )}

                {/* Visible Ownership / Shared Distinction Pill */}
                {doc.isOwner ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                    <Crown className="h-3 w-3" aria-hidden="true" />
                    Owner
                  </span>
                ) : doc.accessRole === "edit" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Shared by {doc.owner.name} · Can edit
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    Shared by {doc.owner.name} · View only
                  </span>
                )}

                {doc.sourceFileName ? (
                  <span className="hidden items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 lg:inline-flex">
                    <FileText
                      className="h-3 w-3 text-slate-400"
                      aria-hidden="true"
                    />
                    {doc.sourceFileName}
                  </span>
                ) : null}
              </div>

              {titleError ? (
                <p
                  role="alert"
                  className="px-2 text-xs font-medium text-rose-600"
                >
                  {titleError}
                </p>
              ) : null}
            </div>
          </div>
        }
        rightActions={
          <div className="flex items-center gap-2">
            {/* Save Status Indicator */}
            {canEdit ? (
              <span
                aria-live="polite"
                data-testid="save-status-indicator"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600"
              >
                {saveStatus === "saving" ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin text-indigo-600"
                      aria-hidden="true"
                    />
                    <span className="hidden md:inline">Saving…</span>
                  </>
                ) : saveStatus === "saved" ? (
                  <>
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span className="hidden md:inline">Saved</span>
                  </>
                ) : saveStatus === "dirty" ? (
                  <span className="hidden text-amber-700 md:inline">
                    Unsaved changes
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-600">
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden md:inline">Save failed</span>
                  </span>
                )}
              </span>
            ) : null}

            {/* Explicit Save Button */}
            {canEdit ? (
              <button
                type="button"
                disabled={saveStatus === "saving"}
                onClick={() => {
                  if (pendingSaveTimerRef.current) {
                    clearTimeout(pendingSaveTimerRef.current);
                  }
                  void persistChanges(titleInput, editorContent);
                }}
                data-testid="save-document-button"
                title="Save document (Ctrl+S)"
                aria-label="Save document"
                className={`pressable inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none ${
                  saveStatus === "dirty" || saveStatus === "error"
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-2xs hover:bg-indigo-700"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Save</span>
              </button>
            ) : null}

            {/* Share Button */}
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              data-testid="open-share-modal-button"
              className="pressable inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Share</span>
              {doc.shares.length > 0 ? (
                <span className="tabular-nums rounded-full bg-white/20 px-1.5 py-0.2 text-[10px]">
                  {doc.shares.length}
                </span>
              ) : null}
            </button>

            {doc.isOwner ? (
              <button
                type="button"
                onClick={() => setDeleteModalOpen(true)}
                title="Delete document"
                aria-label="Delete document"
                className="pressable rounded-xl border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:outline-none"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        }
      />

      <main id="main-content">
        {saveError ? (
          <div className="mx-auto mt-4 max-w-4xl px-4 sm:px-6">
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700"
            >
              <span>{saveError}</span>
              <button
                type="button"
                onClick={() => void persistChanges(titleInput, editorContent)}
                className="pressable rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700 focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:outline-none"
              >
                Retry Save
              </button>
            </div>
          </div>
        ) : null}

        <div className="pt-5">
          <RichTextEditor
            key={doc.id}
            documentId={doc.id}
            initialContent={doc.content}
            editable={canEdit}
            onChange={(nextContent) => {
              setEditorContent(nextContent);
              if (canEdit) {
                scheduleAutosave(latestDraftRef.current.title, nextContent);
              }
            }}
          />
        </div>
      </main>

      <ShareModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        document={doc}
        allUsers={allUsers}
        onDocumentUpdated={(updated) => setDoc(updated)}
      />

      <ConfirmDeleteModal
        open={deleteModalOpen}
        documentTitle={doc.title}
        busy={deleting}
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
