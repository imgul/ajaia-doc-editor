"use client";

import React, { useEffect, useState } from "react";
import {
  BookmarkPlus,
  Check,
  Clock,
  Eye,
  History,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";
import type {
  DocumentDetail,
  DocumentVersionDetail,
  TipTapDoc,
  TipTapNode,
} from "@/lib/types";

interface VersionHistoryModalProps {
  open: boolean;
  onClose: () => void;
  documentId: string;
  currentTitle: string;
  canEdit: boolean;
  versions: DocumentVersionDetail[];
  onVersionsChange: (nextVersions: DocumentVersionDetail[]) => void;
  onVersionRestored: (payload: {
    document: DocumentDetail;
    versions: DocumentVersionDetail[];
  }) => void;
  onBeforeAction?: () => Promise<void>;
}

function formatVersionTimestamp(iso: string): string {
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

function renderInlineNodes(nodes?: TipTapNode[]): React.ReactNode {
  if (!nodes || nodes.length === 0) return null;
  return nodes.map((node, idx) => {
    if (node.type === "hardBreak") {
      return <br key={idx} />;
    }
    let content: React.ReactNode = node.text ?? "";
    if (Array.isArray(node.marks)) {
      for (const mark of node.marks) {
        if (mark.type === "bold") {
          content = <strong key={`${idx}-b`}>{content}</strong>;
        } else if (mark.type === "italic") {
          content = <em key={`${idx}-i`}>{content}</em>;
        } else if (mark.type === "underline") {
          content = (
            <span key={`${idx}-u`} className="underline underline-offset-2">
              {content}
            </span>
          );
        }
      }
    }
    return <React.Fragment key={idx}>{content}</React.Fragment>;
  });
}

function TipTapReadOnlyPreview({ doc }: { doc: TipTapDoc }) {
  if (!doc || !Array.isArray(doc.content) || doc.content.length === 0) {
    return (
      <p className="text-sm italic text-zinc-400">Empty document snapshot</p>
    );
  }

  return (
    <div className="space-y-3 text-sm leading-relaxed text-zinc-800">
      {doc.content.map((block, idx) => {
        if (block.type === "heading") {
          const level = Number(block.attrs?.level ?? 1);
          if (level === 1) {
            return (
              <h3
                key={idx}
                className="pt-1 text-lg font-semibold tracking-tight text-zinc-900"
              >
                {renderInlineNodes(block.content)}
              </h3>
            );
          }
          if (level === 2) {
            return (
              <h4
                key={idx}
                className="pt-1 text-[15px] font-semibold tracking-tight text-zinc-900"
              >
                {renderInlineNodes(block.content)}
              </h4>
            );
          }
          return (
            <h5
              key={idx}
              className="pt-0.5 text-sm font-semibold text-zinc-900"
            >
              {renderInlineNodes(block.content)}
            </h5>
          );
        }

        if (block.type === "bulletList") {
          return (
            <ul key={idx} className="list-disc space-y-1 pl-5 text-zinc-700">
              {(block.content ?? []).map((li, liIdx) => (
                <li key={liIdx}>
                  {(li.content ?? []).map((child, cIdx) => (
                    <span key={cIdx}>{renderInlineNodes(child.content)}</span>
                  ))}
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === "orderedList") {
          return (
            <ol key={idx} className="list-decimal space-y-1 pl-5 text-zinc-700">
              {(block.content ?? []).map((li, liIdx) => (
                <li key={liIdx}>
                  {(li.content ?? []).map((child, cIdx) => (
                    <span key={cIdx}>{renderInlineNodes(child.content)}</span>
                  ))}
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={idx} className="text-zinc-700">
            {renderInlineNodes(block.content)}
          </p>
        );
      })}
    </div>
  );
}

export function VersionHistoryModal({
  open,
  onClose,
  documentId,
  currentTitle,
  canEdit,
  versions,
  onVersionsChange,
  onVersionRestored,
  onBeforeAction,
}: VersionHistoryModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    versions[0]?.id ?? null
  );
  const [loading, setLoading] = useState(false);
  const [savingCheckpoint, setSavingCheckpoint] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkpointNotice, setCheckpointNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    setError(null);
    setCheckpointNotice(null);

    let cancelled = false;
    async function refreshVersions() {
      setLoading(true);
      try {
        if (onBeforeAction) {
          await onBeforeAction();
        }
        const res = await fetch(`/api/documents/${documentId}/versions`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          versions?: DocumentVersionDetail[];
          error?: string;
        };
        if (!cancelled && res.ok && data.versions) {
          onVersionsChange(data.versions);
          setSelectedId((prev) =>
            prev && data.versions!.some((v) => v.id === prev)
              ? prev
              : (data.versions![0]?.id ?? null)
          );
        } else if (!cancelled && !res.ok) {
          setError(data.error ?? "Failed to load version history.");
        }
      } catch {
        if (!cancelled) {
          setError("Network error while loading version history.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void refreshVersions();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, documentId, onBeforeAction, onClose, onVersionsChange]);

  useEffect(() => {
    if (versions.length > 0 && !versions.some((v) => v.id === selectedId)) {
      setSelectedId(versions[0].id);
    }
  }, [versions, selectedId]);

  if (!open) return null;

  const selectedVersion =
    versions.find((v) => v.id === selectedId) ?? versions[0] ?? null;
  const isLatestSelected =
    selectedVersion !== null && versions[0]?.id === selectedVersion.id;

  const handleSaveCheckpoint = async () => {
    if (!canEdit || savingCheckpoint) return;
    setSavingCheckpoint(true);
    setError(null);
    setCheckpointNotice(null);
    try {
      if (onBeforeAction) {
        await onBeforeAction();
      }
      const res = await fetch(`/api/documents/${documentId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Manual checkpoint" }),
      });
      const data = (await res.json()) as {
        version?: DocumentVersionDetail;
        error?: string;
      };
      if (!res.ok || !data.version) {
        setError(data.error ?? "Failed to save checkpoint.");
        return;
      }

      const listRes = await fetch(`/api/documents/${documentId}/versions`, {
        cache: "no-store",
      });
      const listData = (await listRes.json()) as {
        versions?: DocumentVersionDetail[];
      };
      if (listRes.ok && listData.versions) {
        onVersionsChange(listData.versions);
        setSelectedId(data.version.id);
      }
      setCheckpointNotice("Checkpoint saved.");
    } catch {
      setError("Network error while saving checkpoint.");
    } finally {
      setSavingCheckpoint(false);
    }
  };

  const handleRestore = async () => {
    if (!canEdit || !selectedVersion || restoring) return;
    setRestoring(true);
    setError(null);
    try {
      if (onBeforeAction) {
        await onBeforeAction();
      }
      const res = await fetch(
        `/api/documents/${documentId}/versions/${selectedVersion.id}/restore`,
        {
          method: "POST",
        }
      );
      const data = (await res.json()) as {
        document?: DocumentDetail;
        versions?: DocumentVersionDetail[];
        error?: string;
      };
      if (!res.ok || !data.document || !data.versions) {
        setError(data.error ?? "Failed to restore selected version.");
        return;
      }
      onVersionRestored({
        document: data.document,
        versions: data.versions,
      });
      onClose();
    } catch {
      setError("Network error while restoring version.");
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="version-history-modal-title"
      data-testid="version-history-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-[0_16px_48px_rgba(0,0,0,0.12)]">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200/80 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <History
                className="h-4 w-4 shrink-0 text-zinc-600"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <h2
                id="version-history-modal-title"
                className="truncate text-sm font-semibold text-zinc-900"
              >
                Version history
              </h2>
              <span className="font-mono-meta tabular-nums rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-600">
                {versions.length}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-zinc-500">
              {currentTitle}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {canEdit ? (
              <button
                type="button"
                disabled={savingCheckpoint}
                onClick={() => void handleSaveCheckpoint()}
                data-testid="create-checkpoint-button"
                className="pressable inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none disabled:opacity-50"
              >
                {savingCheckpoint ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                ) : (
                  <BookmarkPlus
                    className="h-3.5 w-3.5"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                )}
                <span className="hidden sm:inline">Save checkpoint</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close version history"
              data-testid="close-version-history-button"
              className="pressable flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
            >
              <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="border-b border-red-200 bg-red-50/70 px-4 py-2 text-xs text-red-700 sm:px-5"
          >
            {error}
          </div>
        ) : null}

        {checkpointNotice ? (
          <div className="flex items-center gap-1.5 border-b border-zinc-200/80 bg-[#fafafa] px-4 py-2 text-xs text-zinc-700 sm:px-5">
            <Check
              className="h-3.5 w-3.5 text-zinc-900"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>{checkpointNotice}</span>
          </div>
        ) : null}

        {/* 2-Pane Timeline + Preview Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-zinc-200/80 overflow-hidden md:grid-cols-[272px_1fr] md:divide-x md:divide-y-0">
          {/* Left Timeline List */}
          <div className="max-h-48 overflow-y-auto overscroll-contain bg-[#fafafa] p-2.5 md:max-h-none">
            {loading && versions.length === 0 ? (
              <div className="flex items-center gap-2 px-3 py-6 text-xs text-zinc-500">
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span>Loading checkpoints…</span>
              </div>
            ) : versions.length === 0 ? (
              <p className="px-3 py-6 text-xs text-zinc-500">
                No checkpoints recorded yet.
              </p>
            ) : (
              <ul className="space-y-1" aria-label="Document versions">
                {versions.map((ver, index) => {
                  const isSelected = selectedVersion?.id === ver.id;
                  const isCurrent = index === 0;
                  return (
                    <li key={ver.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(ver.id)}
                        data-testid={`version-item-${ver.id}`}
                        className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
                          isSelected
                            ? "border-zinc-900 bg-white shadow-2xs"
                            : "border-transparent hover:border-zinc-200/80 hover:bg-white/70"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-medium text-zinc-900">
                            {ver.reason}
                          </span>
                          {isCurrent ? (
                            <span className="font-mono-meta shrink-0 rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-white">
                              Latest
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-500">
                          <Clock
                            className="h-3 w-3 shrink-0 text-zinc-400"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {formatVersionTimestamp(ver.createdAt)}
                          </span>
                        </div>

                        <div className="font-mono-meta tabular-nums mt-1 flex items-center justify-between gap-2 text-[10.5px] text-zinc-400">
                          <span className="truncate">{ver.author.name}</span>
                          <span className="shrink-0">
                            {ver.wordCount}{" "}
                            {ver.wordCount === 1 ? "word" : "words"}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Right Read-Only Snapshot Preview */}
          <div className="flex min-h-0 flex-col bg-white">
            {selectedVersion ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3 sm:px-6">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-zinc-900">
                      {selectedVersion.title}
                    </p>
                    <p className="font-mono-meta tabular-nums mt-0.5 text-[11px] text-zinc-500">
                      Saved by {selectedVersion.author.name} ·{" "}
                      {formatVersionTimestamp(selectedVersion.createdAt)} ·{" "}
                      {selectedVersion.wordCount}{" "}
                      {selectedVersion.wordCount === 1 ? "word" : "words"}
                    </p>
                  </div>

                  {canEdit ? (
                    <button
                      type="button"
                      disabled={restoring || isLatestSelected}
                      onClick={() => void handleRestore()}
                      data-testid="restore-version-button"
                      className="pressable inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-xs font-medium text-white hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
                    >
                      {restoring ? (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                      ) : (
                        <RotateCcw
                          className="h-3.5 w-3.5"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {isLatestSelected
                          ? "Current version"
                          : "Restore this version"}
                      </span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded border border-zinc-200/80 bg-[#fafafa] px-2 py-1 text-[11px] text-zinc-500">
                      <Eye
                        className="h-3 w-3 text-zinc-400"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      View-only preview
                    </span>
                  )}
                </div>

                <div
                  data-testid="version-preview-content"
                  className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6"
                >
                  <div className="rounded-xl border border-zinc-200/80 bg-[#fafafa]/60 p-4 sm:p-6">
                    <TipTapReadOnlyPreview doc={selectedVersion.content} />
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-8 text-xs text-zinc-500">
                Select a checkpoint from the timeline to preview its contents.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
