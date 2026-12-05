"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Eye,
  ListTree,
  Loader2,
  MessageSquare,
  PanelLeftClose,
  PanelRightClose,
  Quote,
  RotateCcw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import type { TocHeadingItem } from "@/lib/toc";
import type { DocumentCommentView } from "@/lib/types";

interface TableOfContentsPanelProps {
  headings: TocHeadingItem[];
  onHide: () => void;
  onSelectHeading?: () => void;
}

export function TableOfContentsPanel({
  headings,
  onHide,
  onSelectHeading,
}: TableOfContentsPanelProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(
    headings[0]?.index ?? null
  );

  useEffect(() => {
    if (headings.length === 0) {
      setActiveIndex(null);
      return;
    }

    function updateActiveHeadingOnScroll() {
      const domHeadings = document.querySelectorAll<HTMLElement>(
        ".tiptap-editor .ProseMirror h1, .tiptap-editor .ProseMirror h2, .tiptap-editor .ProseMirror h3"
      );
      if (domHeadings.length === 0) return;

      let currentMatchedIndex = headings[0]?.index ?? null;
      const offsetThreshold = 148;

      for (const item of headings) {
        const el = domHeadings[item.index];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= offsetThreshold) {
          currentMatchedIndex = item.index;
        } else {
          break;
        }
      }

      setActiveIndex(currentMatchedIndex);
    }

    updateActiveHeadingOnScroll();
    window.addEventListener("scroll", updateActiveHeadingOnScroll, {
      passive: true,
    });
    return () => {
      window.removeEventListener("scroll", updateActiveHeadingOnScroll);
    };
  }, [headings]);

  const handleJumpToHeading = (headingIndex: number) => {
    setActiveIndex(headingIndex);
    onSelectHeading?.();

    // Defer by a frame so mobile drawer scroll-lock releases cleanly before scrolling
    requestAnimationFrame(() => {
      const domHeadings = document.querySelectorAll<HTMLElement>(
        ".tiptap-editor .ProseMirror h1, .tiptap-editor .ProseMirror h2, .tiptap-editor .ProseMirror h3"
      );
      const target = domHeadings[headingIndex];
      if (target) {
        const prefersReduced = window.matchMedia(
          "(prefers-reduced-motion: reduce)"
        ).matches;
        target.scrollIntoView({
          behavior: prefersReduced ? "auto" : "smooth",
          block: "start",
        });
      }
    });
  };

  return (
    <aside
      aria-label="Table of contents"
      data-testid="toc-side-panel"
      className="flex h-full flex-col rounded-xl border border-zinc-200/80 bg-white p-4"
    >
      <div className="flex items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2">
          <ListTree
            className="h-4 w-4 text-zinc-500"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <h2 className="text-xs font-medium text-zinc-900">
            Table of contents
          </h2>
        </div>

        <button
          type="button"
          onClick={onHide}
          title="Hide table of contents"
          aria-label="Hide table of contents"
          data-testid="hide-toc-panel-button"
          className="pressable rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
        >
          <PanelLeftClose
            className="h-4 w-4"
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </button>
      </div>

      {headings.length === 0 ? (
        <div className="py-6 text-left">
          <p className="text-xs leading-relaxed text-zinc-500">
            No headings yet. Add Heading&nbsp;1, 2, or 3 blocks in the document
            to generate a live outline.
          </p>
        </div>
      ) : (
        <nav
          aria-label="Document outline"
          className="mt-3 max-h-[calc(100dvh-11.5rem)] overflow-y-auto overscroll-contain pr-1"
        >
          <ul className="space-y-0.5 border-l border-zinc-200/80">
            {headings.map((item) => {
              const isActive = activeIndex === item.index;
              const indentClass =
                item.level === 1
                  ? "pl-3 text-[13px]"
                  : item.level === 2
                    ? "pl-5 text-[12.5px]"
                    : "pl-7 text-xs";

              return (
                <li key={`${item.index}-${item.level}`}>
                  <button
                    type="button"
                    onClick={() => handleJumpToHeading(item.index)}
                    data-testid={`toc-item-${item.index}`}
                    className={`-ml-px block w-full truncate border-l py-1.5 pr-2 text-left leading-snug transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-900 focus-visible:outline-none ${indentClass} ${
                      isActive
                        ? "border-zinc-900 font-medium text-zinc-900"
                        : "border-transparent text-zinc-500 hover:border-zinc-300 hover:text-zinc-900"
                    }`}
                    title={item.text}
                  >
                    {item.text}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </aside>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatCommentTime(iso: string): string {
  try {
    const date = new Date(iso);
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return iso;
  }
}

interface CommentsPanelProps {
  documentId: string;
  currentUserId: string;
  isDocumentOwner: boolean;
  canComment: boolean;
  comments: DocumentCommentView[];
  selectedQuote: string | null;
  onClearSelectedQuote: () => void;
  onCommentsChange: (nextComments: DocumentCommentView[]) => void;
  onHide: () => void;
}

export function CommentsPanel({
  documentId,
  currentUserId,
  isDocumentOwner,
  canComment,
  comments,
  selectedQuote,
  onClearSelectedQuote,
  onCommentsChange,
  onHide,
}: CommentsPanelProps) {
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [draftBody, setDraftBody] = useState("");
  const [attachQuote, setAttachQuote] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyCommentId, setBusyCommentId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedQuote) {
      setAttachQuote(true);
    }
  }, [selectedQuote]);

  const openComments = comments.filter((c) => !c.resolved);
  const resolvedCount = comments.length - openComments.length;
  const visibleComments = filter === "open" ? openComments : comments;
  const effectiveQuote =
    selectedQuote && attachQuote ? selectedQuote : null;

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canComment || submitting || !draftBody.trim()) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${documentId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: draftBody.trim(),
          quotedText: effectiveQuote,
        }),
      });
      const data = (await res.json()) as {
        comment?: DocumentCommentView;
        error?: string;
      };
      if (!res.ok || !data.comment) {
        setError(data.error ?? "Failed to post comment.");
        return;
      }

      onCommentsChange([...comments, data.comment]);
      setDraftBody("");
      onClearSelectedQuote();
      if (filter !== "open") {
        setFilter("open");
      }
    } catch {
      setError("Network error while posting comment.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleResolve = async (comment: DocumentCommentView) => {
    if (!canComment || busyCommentId) return;
    setBusyCommentId(comment.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/documents/${documentId}/comments/${comment.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resolved: !comment.resolved }),
        }
      );
      const data = (await res.json()) as {
        comment?: DocumentCommentView;
        error?: string;
      };
      if (!res.ok || !data.comment) {
        setError(data.error ?? "Failed to update comment.");
        return;
      }

      onCommentsChange(
        comments.map((c) => (c.id === data.comment!.id ? data.comment! : c))
      );
    } catch {
      setError("Network error while updating comment.");
    } finally {
      setBusyCommentId(null);
    }
  };

  const handleDelete = async (comment: DocumentCommentView) => {
    if (busyCommentId) return;
    setBusyCommentId(comment.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/documents/${documentId}/comments/${comment.id}`,
        {
          method: "DELETE",
        }
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Failed to delete comment.");
        return;
      }
      onCommentsChange(comments.filter((c) => c.id !== comment.id));
    } catch {
      setError("Network error while deleting comment.");
    } finally {
      setBusyCommentId(null);
    }
  };

  return (
    <aside
      aria-label="Comments"
      data-testid="comments-side-panel"
      className="flex h-full max-h-[calc(100dvh-5.75rem)] flex-col rounded-xl border border-zinc-200/80 bg-white p-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2">
          <MessageSquare
            className="h-4 w-4 text-zinc-500"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <h2 className="text-xs font-medium text-zinc-900">Comments</h2>
          <span className="font-mono-meta tabular-nums rounded bg-zinc-100 px-1.5 py-0.5 text-[10.5px] text-zinc-600">
            {openComments.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onHide}
          title="Hide comments panel"
          aria-label="Hide comments panel"
          data-testid="hide-comments-panel-button"
          className="pressable rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
        >
          <PanelRightClose
            className="h-4 w-4"
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Filter Bar (Open vs All) */}
      {comments.length > 0 ? (
        <div
          role="group"
          aria-label="Filter comments"
          className="mt-2.5 flex items-center gap-1 rounded-lg border border-zinc-200/80 bg-[#fafafa] p-0.5 text-[11px]"
        >
          <button
            type="button"
            onClick={() => setFilter("open")}
            data-testid="comments-filter-open"
            className={`flex-1 rounded-md py-1 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
              filter === "open"
                ? "bg-white text-zinc-900 shadow-2xs"
                : "text-zinc-500 hover:text-zinc-900"
            }`}
          >
            Open ({openComments.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("all")}
            data-testid="comments-filter-all"
            className={`flex-1 rounded-md py-1 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
              filter === "all"
                ? "bg-white text-zinc-900 shadow-2xs"
                : "text-zinc-500 hover:text-zinc-900"
            }`}
          >
            All ({comments.length}
            {resolvedCount > 0 ? ` · ${resolvedCount} done` : ""})
          </button>
        </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-2.5 rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-[11px] text-red-700"
        >
          {error}
        </p>
      ) : null}

      {/* Comment Composer (Editors & Owners) or Read-Only Notice (Viewers) */}
      {canComment ? (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="mt-3 rounded-lg border border-zinc-200/90 bg-[#fafafa] p-2.5"
        >
          {effectiveQuote ? (
            <div
              data-testid="comment-quote-chip"
              className="mb-2 flex items-start justify-between gap-1.5 rounded-md border border-zinc-200/80 bg-white px-2 py-1.5 text-[11px] text-zinc-600"
            >
              <div className="flex min-w-0 items-start gap-1.5">
                <Quote
                  className="mt-0.5 h-3 w-3 shrink-0 text-zinc-400"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span className="line-clamp-2 italic">
                  “{effectiveQuote}”
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAttachQuote(false);
                  onClearSelectedQuote();
                }}
                aria-label="Remove quoted passage"
                className="rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
              >
                <X className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <textarea
            rows={2}
            value={draftBody}
            maxLength={2000}
            placeholder="Add a comment… (select text to quote)"
            aria-label="Add a comment"
            data-testid="comment-body-input"
            onChange={(e) => setDraftBody(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            className="w-full resize-none bg-transparent text-xs leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
          />

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-zinc-200/70 pt-2">
            <span className="font-mono-meta text-[10px] text-zinc-400">
              ⌘+Enter
            </span>
            <button
              type="submit"
              disabled={submitting || !draftBody.trim()}
              data-testid="post-comment-button"
              className="pressable inline-flex h-7 items-center gap-1 rounded-md bg-zinc-900 px-2.5 text-[11px] font-medium text-white hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400"
            >
              {submitting ? (
                <Loader2
                  className="h-3 w-3 animate-spin"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              ) : (
                <Send
                  className="h-3 w-3"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              )}
              <span>Post</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-[#fafafa] px-2.5 py-2 text-[11px] text-zinc-500">
          <Eye
            className="h-3.5 w-3.5 shrink-0 text-zinc-400"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <span>View-only access — comment threads are read-only</span>
        </div>
      )}

      {/* Thread List */}
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
        {visibleComments.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-xs font-medium text-zinc-700">
              {comments.length === 0
                ? "No comments yet"
                : "All open comments resolved"}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
              {comments.length === 0
                ? "Highlight text in the editor or write a note above to start a thread."
                : "Switch to All to inspect resolved review notes."}
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5" data-testid="comments-list">
            {visibleComments.map((comment) => {
              const canDelete =
                comment.author.id === currentUserId || isDocumentOwner;
              const isBusy = busyCommentId === comment.id;

              return (
                <li
                  key={comment.id}
                  data-testid={`comment-card-${comment.id}`}
                  className={`rounded-lg border p-2.5 transition-colors ${
                    comment.resolved
                      ? "border-zinc-200/60 bg-[#fafafa]/70 opacity-75"
                      : "border-zinc-200/90 bg-white"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono-meta inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-zinc-300 bg-zinc-100 text-[9.5px] font-medium text-zinc-800">
                        {getInitials(comment.author.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-zinc-900">
                          {comment.author.name}
                        </p>
                        <p className="font-mono-meta text-[10px] text-zinc-400">
                          {formatCommentTime(comment.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {canComment ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleResolve(comment)}
                          title={
                            comment.resolved
                              ? "Reopen comment"
                              : "Resolve comment"
                          }
                          aria-label={
                            comment.resolved
                              ? "Reopen comment"
                              : "Resolve comment"
                          }
                          data-testid={`toggle-resolve-comment-${comment.id}`}
                          className="pressable rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none disabled:opacity-40"
                        >
                          {comment.resolved ? (
                            <RotateCcw
                              className="h-3.5 w-3.5"
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                          ) : (
                            <Check
                              className="h-3.5 w-3.5"
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      ) : null}

                      {canDelete ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(comment)}
                          title="Delete comment"
                          aria-label="Delete comment"
                          data-testid={`delete-comment-${comment.id}`}
                          className="pressable rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none disabled:opacity-40"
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

                  {comment.quotedText ? (
                    <blockquote className="mt-2 border-l-2 border-zinc-300 pl-2 text-[11px] italic leading-snug text-zinc-500">
                      “{comment.quotedText}”
                    </blockquote>
                  ) : null}

                  <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-700">
                    {comment.body}
                  </p>

                  {comment.resolved ? (
                    <span className="font-mono-meta mt-2 inline-flex items-center gap-1 rounded border border-zinc-200/80 bg-white px-1.5 py-0.5 text-[10px] text-zinc-500">
                      <Check
                        className="h-2.5 w-2.5"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      Resolved
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
