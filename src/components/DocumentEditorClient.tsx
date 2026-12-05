"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Eye,
  FileText,
  ListTree,
  Loader2,
  Lock,
  MessageSquare,
  PenLine,
  Save,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { canEditDocument } from "@/lib/access";
import { extractHeadingsFromTipTap } from "@/lib/toc";
import type { DocumentDetail, PublicUser, TipTapDoc } from "@/lib/types";
import { validateDocumentTitle } from "@/lib/validation";
import { AccountSwitcherBar } from "./AccountSwitcherBar";
import { ConfirmDeleteModal } from "./ConfirmDeleteModal";
import {
  CommentsComingSoonPanel,
  TableOfContentsPanel,
} from "./EditorSidePanels";
import { ExportMenu } from "./ExportMenu";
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

  // Toggle-able Left (Table of Contents) & Right (Comments) side panels
  const [tocOpen, setTocOpen] = useState(true);
  const [commentsOpen, setCommentsOpen] = useState(true);
  // Mobile/tablet drawer state (< lg screens) so mobile canvas stays clean by default
  const [mobileDrawer, setMobileDrawer] = useState<"toc" | "comments" | null>(
    null
  );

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

  const headings = useMemo(
    () => extractHeadingsFromTipTap(editorContent ?? doc?.content ?? null),
    [editorContent, doc?.content]
  );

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
        setSaveError(
          "Network error while saving. Click Retry save when reconnected."
        );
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

  const handleToggleToc = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileDrawer((prev) => (prev === "toc" ? null : "toc"));
    } else {
      setTocOpen((prev) => !prev);
    }
  };

  const handleToggleComments = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileDrawer((prev) => (prev === "comments" ? null : "comments"));
    } else {
      setCommentsOpen((prev) => !prev);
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
      <div className="min-h-dvh bg-[#fafafa]">
        <AccountSwitcherBar
          currentUser={currentUser}
          allUsers={allUsers}
          onSwitchUser={handleSwitchUser}
          onLogout={handleLogout}
        />

        <main
          id="main-content"
          className="mx-auto max-w-lg px-4 py-16 text-center"
        >
          <div className="rounded-xl border border-zinc-200/80 bg-white p-8">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200/80 bg-zinc-50 text-zinc-600">
              <Lock className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-lg font-medium text-zinc-900">
              {errorStatus === 403 ? "Access restricted" : "Document not found"}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600">
              {errorMessage ??
                "You do not have access to view this document with the current account."}
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              Signed in as{" "}
              <strong className="font-medium text-zinc-800">
                {currentUser.name}
              </strong>{" "}
              ({currentUser.email}). Switch accounts in the top-right menu or
              return to your workspace.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <Link
                href="/"
                className="pressable inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none"
              >
                <ArrowLeft
                  className="h-4 w-4"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                Back to documents
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const spaciousCanvas = !tocOpen || !commentsOpen;

  return (
    <div className="min-h-dvh bg-[#fafafa]">
      <AccountSwitcherBar
        currentUser={currentUser}
        allUsers={allUsers}
        onSwitchUser={handleSwitchUser}
        onLogout={handleLogout}
        maxWidthClass="max-w-[1440px]"
        leftSlot={
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Link
              href="/"
              title="Back to all documents"
              aria-label="Back to all documents"
              className="pressable flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
            >
              <ArrowLeft
                className="h-4 w-4"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </Link>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {canEdit ? (
                  <input
                    type="text"
                    name="document-title"
                    autoComplete="off"
                    value={titleInput}
                    maxLength={200}
                    placeholder="Untitled document…"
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
                    className={`min-w-[140px] max-w-sm rounded-md border px-2 py-0.5 text-[15px] font-medium tracking-tight text-zinc-900 transition-colors focus:bg-white focus-visible:ring-2 focus-visible:outline-none ${
                      titleError
                        ? "border-red-400 bg-red-50/40 focus-visible:ring-red-500/20"
                        : "border-transparent bg-transparent hover:border-zinc-200 focus:border-zinc-900 focus-visible:ring-zinc-900/15"
                    }`}
                  />
                ) : (
                  <h1 className="truncate px-1 text-[15px] font-medium tracking-tight text-zinc-900">
                    {doc.title}
                  </h1>
                )}

                {/* Quiet Monochrome Ownership / Shared Distinction Pill */}
                {doc.isOwner ? (
                  <span className="hidden items-center gap-1 rounded border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-600 sm:inline-flex">
                    <User
                      className="h-3 w-3 text-zinc-400"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    Owner
                  </span>
                ) : doc.accessRole === "edit" ? (
                  <span className="hidden items-center gap-1 rounded border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-600 sm:inline-flex">
                    <PenLine
                      className="h-3 w-3 text-zinc-400"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    {doc.owner.name} · Can edit
                  </span>
                ) : (
                  <span className="hidden items-center gap-1 rounded border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-600 sm:inline-flex">
                    <Eye
                      className="h-3 w-3 text-zinc-400"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    {doc.owner.name} · View only
                  </span>
                )}

                {doc.sourceFileName ? (
                  <span className="font-mono-meta hidden items-center gap-1 rounded border border-zinc-200/70 bg-[#fafafa] px-1.5 py-0.5 text-[11px] text-zinc-500 xl:inline-flex">
                    <FileText
                      className="h-3 w-3 text-zinc-400"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    {doc.sourceFileName}
                  </span>
                ) : null}
              </div>

              {titleError ? (
                <p role="alert" className="px-2 text-xs text-red-600">
                  {titleError}
                </p>
              ) : null}
            </div>
          </div>
        }
        rightActions={
          <div className="flex items-center gap-1.5">
            {/* Side Panel Toggles (Outline + Comments) */}
            <div
              role="group"
              aria-label="Side panels"
              className="flex items-center gap-1 rounded-lg border border-zinc-200/90 bg-[#fafafa] p-0.5"
            >
              <button
                type="button"
                onClick={handleToggleToc}
                aria-pressed={tocOpen}
                title={
                  tocOpen
                    ? "Hide table of contents"
                    : "Show table of contents"
                }
                aria-label="Toggle table of contents"
                data-testid="toggle-toc-panel-button"
                className={`pressable inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
                  tocOpen
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                <ListTree
                  className="h-3.5 w-3.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span className="hidden md:inline">Outline</span>
              </button>

              <button
                type="button"
                onClick={handleToggleComments}
                aria-pressed={commentsOpen}
                title={
                  commentsOpen ? "Hide comments panel" : "Show comments panel"
                }
                aria-label="Toggle comments panel"
                data-testid="toggle-comments-panel-button"
                className={`pressable inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
                  commentsOpen
                    ? "bg-white text-zinc-900 shadow-2xs"
                    : "text-zinc-500 hover:text-zinc-900"
                }`}
              >
                <MessageSquare
                  className="h-3.5 w-3.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span className="hidden md:inline">Comments</span>
              </button>
            </div>

            {/* Quiet Monochrome Save Status Indicator */}
            {canEdit ? (
              <span
                aria-live="polite"
                data-testid="save-status-indicator"
                className="hidden items-center gap-1 px-1 text-xs text-zinc-500 xl:inline-flex"
              >
                {saveStatus === "saving" ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin text-zinc-500"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span>Saving…</span>
                  </>
                ) : saveStatus === "saved" ? (
                  <>
                    <Check
                      className="h-3.5 w-3.5 text-zinc-500"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span>Saved</span>
                  </>
                ) : saveStatus === "dirty" ? (
                  <span className="text-zinc-500">Edited</span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-red-600">
                    <AlertCircle
                      className="h-3.5 w-3.5"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span>Save failed</span>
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
                className={`pressable inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
                  saveStatus === "dirty" || saveStatus === "error"
                    ? "border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800"
                    : "border-zinc-200/90 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                <Save
                  className="h-3.5 w-3.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Save</span>
              </button>
            ) : null}

            {/* Export / Download Dropdown (PDF, DOCX, Markdown, TXT, HTML) */}
            <ExportMenu
              documentId={doc.id}
              documentTitle={titleInput.trim() || doc.title}
              onBeforeExport={async () => {
                if (canEdit && saveStatus === "dirty") {
                  if (pendingSaveTimerRef.current) {
                    clearTimeout(pendingSaveTimerRef.current);
                  }
                  await persistChanges(
                    latestDraftRef.current.title,
                    latestDraftRef.current.content
                  );
                }
              }}
              onExportError={(msg) => setSaveError(msg)}
            />

            {/* Share Button */}
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              data-testid="open-share-modal-button"
              className="pressable inline-flex h-8 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-xs font-medium text-white hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              <Users
                className="h-3.5 w-3.5"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>Share</span>
              {doc.shares.length > 0 ? (
                <span className="font-mono-meta tabular-nums rounded bg-white/15 px-1.5 py-0.2 text-[10px]">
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
                className="pressable flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200/90 bg-white text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
              >
                <Trash2
                  className="h-4 w-4"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </button>
            ) : null}
          </div>
        }
      />

      <main id="main-content" className="mx-auto max-w-[1440px] px-4 sm:px-6">
        {saveError ? (
          <div className="mx-auto mt-4 max-w-3xl">
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50/70 px-4 py-2.5 text-xs text-red-700"
            >
              <span>{saveError}</span>
              <button
                type="button"
                onClick={() => void persistChanges(titleInput, editorContent)}
                className="pressable rounded-md bg-zinc-900 px-2.5 py-1 font-medium text-white hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
              >
                Retry save
              </button>
            </div>
          </div>
        ) : null}

        {/* 3-Column Toggle-able Workspace Layout */}
        <div className="flex items-start justify-center gap-6 pt-6">
          {/* Left Side Panel: Table of Contents (Desktop) */}
          {tocOpen ? (
            <div className="sticky top-[74px] hidden w-64 shrink-0 lg:block">
              <TableOfContentsPanel
                headings={headings}
                onHide={() => setTocOpen(false)}
              />
            </div>
          ) : null}

          {/* Center Column: Spacious Document Canvas */}
          <div className="min-w-0 flex-1">
            <RichTextEditor
              key={doc.id}
              documentId={doc.id}
              initialContent={doc.content}
              editable={canEdit}
              spacious={spaciousCanvas}
              onChange={(nextContent) => {
                setEditorContent(nextContent);
                if (canEdit) {
                  scheduleAutosave(latestDraftRef.current.title, nextContent);
                }
              }}
            />
          </div>

          {/* Right Side Panel: Comments — Coming Soon (Desktop) */}
          {commentsOpen ? (
            <div className="sticky top-[74px] hidden min-h-[320px] w-68 shrink-0 lg:block">
              <CommentsComingSoonPanel onHide={() => setCommentsOpen(false)} />
            </div>
          ) : null}
        </div>
      </main>

      {/* Mobile / Tablet Slide-Over Drawer (< lg screens) */}
      {mobileDrawer ? (
        <div
          className="fixed inset-0 z-40 flex bg-zinc-950/30 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={
            mobileDrawer === "toc" ? "Table of contents" : "Comments"
          }
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setMobileDrawer(null);
            }
          }}
        >
          <div
            className={`h-full w-76 max-w-[85vw] p-3 ${
              mobileDrawer === "comments" ? "ml-auto" : "mr-auto"
            }`}
          >
            {mobileDrawer === "toc" ? (
              <TableOfContentsPanel
                headings={headings}
                onHide={() => setMobileDrawer(null)}
                onSelectHeading={() => setMobileDrawer(null)}
              />
            ) : (
              <CommentsComingSoonPanel onHide={() => setMobileDrawer(null)} />
            )}
          </div>
        </div>
      ) : null}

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
