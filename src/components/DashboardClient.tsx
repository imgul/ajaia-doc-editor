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
  Download,
  Eye,
  FileText,
  FolderOpen,
  Loader2,
  PenLine,
  Plus,
  Search,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from "lucide-react";
import type {
  DocumentDetail,
  DocumentSummary,
  PublicUser,
} from "@/lib/types";
import { AccountSwitcherBar } from "./AccountSwitcherBar";
import { ConfirmDeleteModal } from "./ConfirmDeleteModal";
import { triggerAuthenticatedExportDownload } from "./ExportMenu";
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
  onDownloadPdf,
  downloadingPdfId,
  deletingId,
}: {
  doc: DocumentSummary;
  onRequestDelete: (doc: DocumentSummary) => void;
  onDownloadPdf: (doc: DocumentSummary) => void;
  downloadingPdfId: string | null;
  deletingId: string | null;
}) {
  const isDownloadingPdf = downloadingPdfId === doc.id;

  return (
    <article
      data-testid={`doc-card-${doc.id}`}
      className="group relative flex flex-col justify-between rounded-xl border border-zinc-200/80 bg-white p-5 transition-colors hover:border-zinc-300"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          {/* Quiet Monochrome Access Tag */}
          {doc.isOwner ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
              <User
                className="h-3 w-3 text-zinc-500"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              Owner
            </span>
          ) : doc.accessRole === "edit" ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
              <PenLine
                className="h-3 w-3 text-zinc-500"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              Shared · Edit
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
              <Eye
                className="h-3 w-3 text-zinc-500"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              Shared · View
            </span>
          )}

          <div className="-mr-1 flex items-center gap-0.5">
            <button
              type="button"
              disabled={isDownloadingPdf}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onDownloadPdf(doc);
              }}
              title={`Download ${doc.title} as PDF`}
              aria-label={`Download ${doc.title} as PDF`}
              data-testid={`download-pdf-${doc.id}`}
              className="pressable rounded-md p-1.5 text-zinc-400 opacity-80 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none disabled:opacity-50"
            >
              {isDownloadingPdf ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              ) : (
                <Download
                  className="h-3.5 w-3.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              )}
            </button>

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
                className="pressable rounded-md p-1.5 text-zinc-400 opacity-80 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
              >
                <Trash2
                  className="h-3.5 w-3.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </button>
            ) : null}
          </div>
        </div>

        <Link
          href={`/documents/${doc.id}`}
          className="mt-3 block rounded-md focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
        >
          <h3 className="line-clamp-1 text-[15px] font-medium tracking-tight text-zinc-900 group-hover:text-zinc-950">
            {doc.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 min-h-[2.5rem] text-[13px] leading-relaxed text-zinc-500">
            {doc.snippet}
          </p>
        </Link>

        {doc.sourceFileName ? (
          <div className="mt-3">
            <span className="font-mono-meta inline-flex max-w-full items-center gap-1.5 rounded border border-zinc-200/70 bg-[#fafafa] px-2 py-0.5 text-[11px] text-zinc-500">
              <FileText
                className="h-3 w-3 shrink-0 text-zinc-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span className="truncate">{doc.sourceFileName}</span>
            </span>
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3.5 text-xs text-zinc-500">
        <div className="flex min-w-0 items-center gap-2">
          <UserAvatar name={doc.owner.name} size="xs" />
          <span className="truncate text-zinc-600">
            {doc.isOwner ? "You" : doc.owner.name}
          </span>
          {doc.shares.length > 0 ? (
            <span
              className="tabular-nums inline-flex shrink-0 items-center gap-1 rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 text-[11px] text-zinc-600"
              title={`Shared with ${doc.shares.map((s) => s.user.name).join(", ")}`}
            >
              <Users
                className="h-3 w-3 text-zinc-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              {doc.shares.length}
            </span>
          ) : null}
        </div>

        <time
          dateTime={doc.updatedAt}
          className="font-mono-meta tabular-nums shrink-0 text-[11px] text-zinc-400"
        >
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
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const handleDownloadCardPdf = useCallback(async (doc: DocumentSummary) => {
    setActionError(null);
    setDownloadingPdfId(doc.id);
    try {
      await triggerAuthenticatedExportDownload(doc.id, "pdf", doc.title);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Failed to download PDF. Check your connection and retry."
      );
    } finally {
      setDownloadingPdfId(null);
    }
  }, []);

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
      setActionError(
        "Network error while creating document. Check your connection and retry."
      );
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
    <div className="min-h-dvh bg-[#fafafa]">
      <AccountSwitcherBar
        currentUser={currentUser}
        allUsers={allUsers}
        onSwitchUser={handleSwitchUser}
        onLogout={handleLogout}
      />

      <main
        id="main-content"
        className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:py-10"
      >
        {/* Editorial Workspace Header + Primary Actions */}
        <section
          aria-labelledby="workspace-heading"
          className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
        >
          <div>
            <h1
              id="workspace-heading"
              className="text-2xl font-medium tracking-tight text-zinc-900"
            >
              Documents
            </h1>
            <p className="mt-1 text-sm text-zinc-500">
              Signed in as{" "}
              <span className="font-medium text-zinc-800">
                {currentUser.name}
              </span>{" "}
              ·{" "}
              <span className="tabular-nums">
                {documents.length}{" "}
                {documents.length === 1 ? "document" : "documents"}
              </span>
            </p>
          </div>

          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center sm:gap-2.5">
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              data-testid="open-upload-modal-button"
              className="pressable inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-zinc-200/90 bg-white px-3 text-xs font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none sm:px-3.5 sm:text-sm"
            >
              <Upload
                className="h-4 w-4 shrink-0 text-zinc-600"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span className="truncate">Import .txt / .md</span>
            </button>

            <button
              type="button"
              disabled={creatingDoc}
              onClick={handleCreateBlankDocument}
              data-testid="create-blank-doc-button"
              className="pressable inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-zinc-900 px-3 text-xs font-medium text-white hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60 sm:px-3.5 sm:text-sm"
            >
              <Plus
                className="h-4 w-4 shrink-0"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span className="truncate">
                {creatingDoc ? "Creating…" : "New document"}
              </span>
            </button>
          </div>
        </section>

        <div aria-live="polite">
          {actionError ? (
            <div
              role="alert"
              className="mt-5 rounded-lg border border-red-200 bg-red-50/70 px-4 py-2.5 text-sm text-red-700"
            >
              {actionError}
            </div>
          ) : null}
        </div>

        {/* Filter Tabs + Search */}
        <section className="mt-7 sm:mt-8" aria-label="Document list">
          <div className="flex flex-col justify-between gap-3 border-b border-zinc-200/80 pb-4 sm:flex-row sm:items-center">
            <div
              className="no-scrollbar tabular-nums flex flex-nowrap items-center gap-1 overflow-x-auto"
              role="tablist"
              aria-label="Filter documents by ownership"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "all"}
                onClick={() => setActiveTab("all")}
                className={`pressable h-8 shrink-0 rounded-lg px-3 text-[13px] font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
                  activeTab === "all"
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900"
                }`}
              >
                All ({documents.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "owned"}
                onClick={() => setActiveTab("owned")}
                data-testid="tab-owned"
                className={`pressable inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
                  activeTab === "owned"
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900"
                }`}
              >
                Owned ({ownedCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "shared"}
                onClick={() => setActiveTab("shared")}
                data-testid="tab-shared"
                className={`pressable inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
                  activeTab === "shared"
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900"
                }`}
              >
                Shared ({sharedCount})
              </button>
            </div>

            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
                strokeWidth={1.5}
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
                placeholder="Search documents…"
                className="h-9 w-full rounded-lg border border-zinc-200/90 bg-white pr-14 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900/15 focus-visible:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search query"
                  className="pressable absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
                >
                  <X
                    className="h-3.5 w-3.5"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="font-mono-meta pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 text-[10px] text-zinc-400 sm:inline-block"
                >
                  ⌘K
                </kbd>
              )}
            </div>
          </div>

          {filteredDocs.length === 0 ? (
            <div className="mt-10 flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center">
              <FolderOpen
                className="h-7 w-7 text-zinc-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <h3 className="mt-3 text-sm font-medium text-zinc-900">
                No matching documents
              </h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-zinc-500">
                {searchQuery.trim()
                  ? `No documents match “${searchQuery.trim()}”. Clear the search filter or create a new document.`
                  : activeTab === "shared"
                    ? "No documents have been shared with this account yet. Switch accounts in the header and share a document with this user to test."
                    : "Create a new document or import a .txt or .md file above to get started."}
              </p>
            </div>
          ) : activeTab === "all" ? (
            <div className="mt-6 space-y-9">
              {ownedFiltered.length > 0 ? (
                <div data-testid="owned-documents-section">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="tabular-nums text-xs font-medium text-zinc-500">
                      Owned by me ({ownedFiltered.length})
                    </h2>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {ownedFiltered.map((doc) => (
                      <DocumentCard
                        key={doc.id}
                        doc={doc}
                        onRequestDelete={setPendingDeleteDoc}
                        onDownloadPdf={handleDownloadCardPdf}
                        downloadingPdfId={downloadingPdfId}
                        deletingId={deletingId}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {sharedFiltered.length > 0 ? (
                <div data-testid="shared-documents-section">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="tabular-nums text-xs font-medium text-zinc-500">
                      Shared with me ({sharedFiltered.length})
                    </h2>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {sharedFiltered.map((doc) => (
                      <DocumentCard
                        key={doc.id}
                        doc={doc}
                        onRequestDelete={setPendingDeleteDoc}
                        onDownloadPdf={handleDownloadCardPdf}
                        downloadingPdfId={downloadingPdfId}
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
                  onDownloadPdf={handleDownloadCardPdf}
                  downloadingPdfId={downloadingPdfId}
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
