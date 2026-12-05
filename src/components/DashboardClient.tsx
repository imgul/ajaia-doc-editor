"use client";

import React, {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Crown,
  Eye,
  FilePlus2,
  FileText,
  FileUp,
  FolderOpen,
  Pencil,
  Search,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import type {
  DocumentDetail,
  DocumentSummary,
  PublicUser,
} from "@/lib/types";
import { AccountSwitcherBar } from "./AccountSwitcherBar";
import { ConfirmDeleteModal } from "./ConfirmDeleteModal";
import { LoginView } from "./LoginView";
import { UploadModal } from "./UploadModal";
import { UserAvatar } from "./UserAvatar";

interface DashboardClientProps {
  initialUser: PublicUser | null;
  initialUsers: PublicUser[];
  initialDocuments: DocumentSummary[];
}

type FilterTab = "all" | "owned" | "shared";

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatUpdatedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return SHORT_DATE_FORMATTER.format(date);
}

const DocumentCard = memo(function DocumentCard({
  doc,
  onRequestDelete,
  deletingId,
}: {
  doc: DocumentSummary;
  onRequestDelete: (doc: DocumentSummary) => void;
  deletingId: string | null;
}) {
  return (
    <article
      data-testid={`doc-card-${doc.id}`}
      className="group relative flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-indigo-300"
    >
      <div>
        <div className="flex items-start justify-between gap-2.5">
          {/* Ownership vs Shared Badge */}
          {doc.isOwner ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200/70">
              <Crown className="h-3 w-3" aria-hidden="true" />
              Owned by me
            </span>
          ) : doc.accessRole === "edit" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/70">
              <Pencil className="h-3 w-3" aria-hidden="true" />
              Shared · Can edit
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200/70">
              <Eye className="h-3 w-3" aria-hidden="true" />
              Shared · View only
            </span>
          )}

          {doc.isOwner ? (
            <button
              type="button"
              disabled={deletingId === doc.id}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onRequestDelete(doc);
              }}
              title={`Delete ${doc.title}`}
              aria-label={`Delete ${doc.title}`}
              className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:outline-none"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <Link
          href={`/documents/${doc.id}`}
          className="mt-3 block rounded-lg focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
        >
          <h3 className="line-clamp-1 text-base font-bold text-slate-900 transition-colors group-hover:text-indigo-600">
            {doc.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 min-h-[2.5rem] text-sm leading-relaxed text-slate-600">
            {doc.snippet}
          </p>
        </Link>

        {doc.sourceFileName ? (
          <div className="mt-2.5">
            <span className="inline-flex max-w-full items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              <FileText
                className="h-3 w-3 shrink-0 text-slate-400"
                aria-hidden="true"
              />
              <span className="truncate">
                Imported from {doc.sourceFileName}
              </span>
            </span>
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5 text-xs text-slate-500">
        <div className="flex min-w-0 items-center gap-2">
          <UserAvatar
            name={doc.owner.name}
            color={doc.owner.avatarColor}
            size="xs"
          />
          <span className="truncate">
            {doc.isOwner ? "You" : doc.owner.name}
          </span>
          {doc.shares.length > 0 ? (
            <span
              className="tabular-nums inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
              title={`Shared with ${doc.shares.map((s) => s.user.name).join(", ")}`}
            >
              <Share2 className="h-2.5 w-2.5" aria-hidden="true" />
              {doc.shares.length}
            </span>
          ) : null}
        </div>

        <time
          dateTime={doc.updatedAt}
          className="tabular-nums inline-flex shrink-0 items-center gap-1 text-slate-500"
        >
          <Clock className="h-3 w-3" aria-hidden="true" />
          {formatUpdatedDate(doc.updatedAt)}
        </time>
      </div>
    </article>
  );
});

export function DashboardClient({
  initialUser,
  initialUsers,
  initialDocuments,
}: DashboardClientProps) {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(initialUser);
  const [allUsers, setAllUsers] = useState<PublicUser[]>(initialUsers);
  const [documents, setDocuments] = useState<DocumentSummary[]>(initialDocuments);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [creatingDoc, setCreatingDoc] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [pendingDeleteDoc, setPendingDeleteDoc] =
    useState<DocumentSummary | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Cmd/Ctrl+K or "/" focuses the document search input
  useEffect(() => {
    if (!currentUser) return;
    function handleShortcut(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isEditableTarget =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (!isEditableTarget && e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [currentUser]);

  const refreshWorkspace = useCallback(async () => {
    const [meRes, docsRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/documents", { cache: "no-store" }),
    ]);

    const meData = (await meRes.json()) as {
      currentUser: PublicUser | null;
      users: PublicUser[];
    };
    setCurrentUser(meData.currentUser);
    setAllUsers(meData.users ?? []);

    if (meData.currentUser && docsRes.ok) {
      const docsData = (await docsRes.json()) as {
        documents: DocumentSummary[];
      };
      setDocuments(docsData.documents ?? []);
    } else {
      setDocuments([]);
    }
  }, []);

  const handleSwitchUser = async (userId: string) => {
    setActionError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ demoUserId: userId }),
    });
    if (!res.ok) {
      setActionError("Failed to switch account. Please try again.");
      return;
    }
    await refreshWorkspace();
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setCurrentUser(null);
    setDocuments([]);
  };

  const handleCreateBlankDocument = async () => {
    setActionError(null);
    setCreatingDoc(true);
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Untitled Document" }),
      });
      const data = (await res.json()) as {
        document?: DocumentDetail;
        error?: string;
      };
      if (!res.ok || !data.document) {
        setActionError(data.error ?? "Failed to create document.");
        return;
      }
      router.push(`/documents/${data.document.id}`);
    } catch {
      setActionError("Network error while creating document. Check your connection and retry.");
    } finally {
      setCreatingDoc(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteDoc) return;
    const doc = pendingDeleteDoc;

    setActionError(null);
    setDeletingId(doc.id);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setActionError(data.error ?? "Failed to delete document.");
        return;
      }
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      setPendingDeleteDoc(null);
    } catch {
      setActionError("Network error while deleting document.");
    } finally {
      setDeletingId(null);
    }
  };

  const { ownedCount, sharedCount } = useMemo(() => {
    let owned = 0;
    let shared = 0;
    for (const d of documents) {
      if (d.isOwner) owned += 1;
      else shared += 1;
    }
    return { ownedCount: owned, sharedCount: shared };
  }, [documents]);

  const filteredDocs = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (activeTab === "owned" && !doc.isOwner) return false;
      if (activeTab === "shared" && doc.isOwner) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.snippet.toLowerCase().includes(q) ||
        doc.owner.name.toLowerCase().includes(q)
      );
    });
  }, [documents, activeTab, deferredSearchQuery]);

  if (!currentUser) {
    return (
      <LoginView
        users={allUsers}
        onAuthenticated={() => {
          void refreshWorkspace();
        }}
      />
    );
  }

  const ownedFiltered = filteredDocs.filter((d) => d.isOwner);
  const sharedFiltered = filteredDocs.filter((d) => !d.isOwner);

  return (
    <div className="min-h-dvh bg-slate-50">
      <AccountSwitcherBar
        currentUser={currentUser}
        allUsers={allUsers}
        onSwitchUser={handleSwitchUser}
        onLogout={handleLogout}
      />

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Quick Start Action Cards */}
        <section aria-labelledby="workspace-heading">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h1
              id="workspace-heading"
              className="text-xl font-bold tracking-tight text-slate-900"
            >
              Documents Workspace
            </h1>
            <span className="text-xs text-slate-600">
              Signed in as{" "}
              <strong className="font-semibold text-slate-900">
                {currentUser.name}
              </strong>
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              disabled={creatingDoc}
              onClick={handleCreateBlankDocument}
              data-testid="create-blank-doc-button"
              className="pressable group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none disabled:opacity-60"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs transition-transform duration-150 group-hover:scale-105">
                <FilePlus2 className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900 transition-colors group-hover:text-indigo-600">
                  {creatingDoc ? "Creating Document…" : "New Blank Document"}
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                  Open the rich-text editor with headings, bold, italic,
                  underline, and lists.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              data-testid="open-upload-modal-button"
              className="pressable group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left hover:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs transition-transform duration-150 group-hover:scale-105">
                <FileUp className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900 transition-colors group-hover:text-indigo-600">
                  Import File (.txt or .md)
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                  Upload a plain-text or Markdown file (max 2&nbsp;MB) to create
                  an editable document.
                </p>
              </div>
            </button>
          </div>
        </section>

        <div aria-live="polite">
          {actionError ? (
            <div
              role="alert"
              className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
            >
              {actionError}
            </div>
          ) : null}
        </div>

        {/* Filter Tabs + Search */}
        <section className="mt-9" aria-label="Document list">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
            <div
              className="tabular-nums flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="Filter documents by ownership"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "all"}
                onClick={() => setActiveTab("all")}
                className={`pressable rounded-xl px-3.5 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none ${
                  activeTab === "all"
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "text-slate-600 hover:bg-slate-200/60"
                }`}
              >
                All Documents ({documents.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "owned"}
                onClick={() => setActiveTab("owned")}
                data-testid="tab-owned"
                className={`pressable inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none ${
                  activeTab === "owned"
                    ? "bg-indigo-600 text-white shadow-2xs"
                    : "text-slate-600 hover:bg-slate-200/60"
                }`}
              >
                <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                Owned by Me ({ownedCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "shared"}
                onClick={() => setActiveTab("shared")}
                data-testid="tab-shared"
                className={`pressable inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none ${
                  activeTab === "shared"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "text-slate-600 hover:bg-slate-200/60"
                }`}
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                Shared with Me ({sharedCount})
              </button>
            </div>

            <div className="relative w-full sm:w-76">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                name="search"
                autoComplete="off"
                aria-label="Search documents by title, content, or owner"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, content, owner…"
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-14 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/25 focus-visible:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search query"
                  className="pressable absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:inline-block"
                >
                  ⌘K
                </kbd>
              )}
            </div>
          </div>

          {filteredDocs.length === 0 ? (
            <div className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <FolderOpen
                className="h-10 w-10 text-slate-300"
                aria-hidden="true"
              />
              <h3 className="mt-3 text-base font-bold text-slate-900">
                No Matching Documents
              </h3>
              <p className="mt-1 max-w-md text-sm leading-relaxed text-slate-600">
                {searchQuery.trim()
                  ? `No documents match “${searchQuery.trim()}”. Clear the search filter or create a new document.`
                  : activeTab === "shared"
                    ? "No documents have been shared with this account yet. Switch to another account in the top bar and share a document with this user to test."
                    : "Create a new blank document or import a .txt / .md file above to get started."}
              </p>
            </div>
          ) : activeTab === "all" ? (
            <div className="mt-6 space-y-8">
              {ownedFiltered.length > 0 ? (
                <div data-testid="owned-documents-section">
                  <div className="mb-3 flex items-center gap-2">
                    <Crown
                      className="h-4 w-4 text-indigo-600"
                      aria-hidden="true"
                    />
                    <h2 className="tabular-nums text-sm font-bold text-slate-800">
                      Owned by Me ({ownedFiltered.length})
                    </h2>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {ownedFiltered.map((doc) => (
                      <DocumentCard
                        key={doc.id}
                        doc={doc}
                        onRequestDelete={setPendingDeleteDoc}
                        deletingId={deletingId}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {sharedFiltered.length > 0 ? (
                <div data-testid="shared-documents-section">
                  <div className="mb-3 flex items-center gap-2">
                    <Share2
                      className="h-4 w-4 text-emerald-600"
                      aria-hidden="true"
                    />
                    <h2 className="tabular-nums text-sm font-bold text-slate-800">
                      Shared with Me ({sharedFiltered.length})
                    </h2>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {sharedFiltered.map((doc) => (
                      <DocumentCard
                        key={doc.id}
                        doc={doc}
                        onRequestDelete={setPendingDeleteDoc}
                        deletingId={deletingId}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredDocs.map((doc) => (
                <DocumentCard
                  key={doc.id}
                  doc={doc}
                  onRequestDelete={setPendingDeleteDoc}
                  deletingId={deletingId}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      <UploadModal
        open={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onUploaded={(doc) => {
          setUploadModalOpen(false);
          router.push(`/documents/${doc.id}`);
        }}
      />

      <ConfirmDeleteModal
        open={pendingDeleteDoc !== null}
        documentTitle={pendingDeleteDoc?.title ?? ""}
        busy={deletingId !== null}
        onCancel={() => setPendingDeleteDoc(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
