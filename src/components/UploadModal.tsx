"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, FileText, Upload, X } from "lucide-react";
import type { DocumentDetail } from "@/lib/types";
import { deriveTitleFromFileName, validateUploadFile } from "@/lib/validation";

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  onUploaded: (doc: DocumentDetail) => void;
}

export function UploadModal({ open, onClose, onUploaded }: UploadModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = useCallback(() => {
    setSelectedFile(null);
    setCustomTitle("");
    setError(null);
    setDragActive(false);
  }, []);

  const handleClose = useCallback(() => {
    if (uploading) return;
    resetState();
    onClose();
  }, [uploading, resetState, onClose]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        handleClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, handleClose]);

  if (!open) return null;

  const acceptCandidateFile = (file: File | undefined | null) => {
    if (!file) return;
    setError(null);
    const check = validateUploadFile({
      fileName: file.name,
      sizeBytes: file.size,
    });
    if (!check.ok) {
      setSelectedFile(null);
      setCustomTitle("");
      setError(check.error);
      return;
    }
    setSelectedFile(file);
    setCustomTitle(deriveTitleFromFileName(file.name));
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError("Select a .txt or .md file before importing.");
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      if (customTitle.trim()) {
        formData.append("title", customTitle.trim());
      }

      const res = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        document?: DocumentDetail;
        error?: string;
      };

      if (!res.ok || !data.document) {
        setError(
          data.error ?? "Upload failed. Check the file format and try again."
        );
        return;
      }

      resetState();
      onUploaded(data.document);
    } catch {
      setError("Network error while uploading file. Check your connection and retry.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-zinc-950/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
    >
      <div className="animate-modal-in w-full max-w-lg rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-[0_8px_24px_rgba(0,0,0,0.08)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200/80 bg-zinc-50 text-zinc-700">
              <Upload
                className="h-4 w-4"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </span>
            <div>
              <h2
                id="upload-modal-title"
                className="text-base font-medium text-zinc-900"
              >
                Import text or Markdown file
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Supports <span translate="no">.txt</span> and{" "}
                <span translate="no">.md</span> files up to 2&nbsp;MB
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="pressable rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
            aria-label="Close import modal"
          >
            <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleUploadSubmit} className="mt-5 space-y-4">
          <div
            role="button"
            tabIndex={0}
            aria-label="Choose a .txt or .md file to import"
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              acceptCandidateFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`cursor-pointer rounded-xl border border-dashed p-6 text-center transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none ${
              dragActive
                ? "border-zinc-900 bg-zinc-100/80"
                : selectedFile
                  ? "border-zinc-400 bg-zinc-50"
                  : "border-zinc-300 bg-[#fafafa] hover:border-zinc-400 hover:bg-zinc-50"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              name="file"
              aria-label="Upload .txt or .md file"
              accept=".txt,.md,text/plain,text/markdown"
              className="hidden"
              data-testid="upload-file-input"
              onChange={(e) => acceptCandidateFile(e.target.files?.[0])}
            />
            <FileText
              className="mx-auto h-5 w-5 text-zinc-500"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            {selectedFile ? (
              <div className="mt-2.5">
                <p className="truncate text-sm font-medium text-zinc-900">
                  {selectedFile.name}
                </p>
                <p className="font-mono-meta tabular-nums mt-0.5 text-xs text-zinc-500">
                  {(selectedFile.size / 1024).toFixed(1)}&nbsp;KB · Click to
                  replace
                </p>
              </div>
            ) : (
              <div className="mt-2.5">
                <p className="text-sm text-zinc-700">
                  Drop a{" "}
                  <span translate="no" className="font-medium text-zinc-900">
                    .txt
                  </span>{" "}
                  or{" "}
                  <span translate="no" className="font-medium text-zinc-900">
                    .md
                  </span>{" "}
                  file here, or{" "}
                  <span className="font-medium text-zinc-900 underline underline-offset-2">
                    browse
                  </span>
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Headings, bold/italic/underline marks, and lists convert into
                  structured editor blocks
                </p>
              </div>
            )}
          </div>

          {selectedFile ? (
            <div>
              <label
                htmlFor="upload-doc-title"
                className="block text-xs font-medium text-zinc-700"
              >
                Document title
              </label>
              <input
                id="upload-doc-title"
                name="title"
                type="text"
                autoComplete="off"
                required
                maxLength={200}
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Document title"
                className="mt-1.5 h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 focus:border-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900/15 focus-visible:outline-none"
              />
            </div>
          ) : null}

          <div aria-live="polite">
            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-700"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={uploading}
              className="pressable h-9 rounded-lg border border-zinc-200 bg-white px-3.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              data-testid="confirm-upload-button"
              className="pressable inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white hover:bg-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50"
            >
              {uploading ? "Importing…" : "Import document"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
