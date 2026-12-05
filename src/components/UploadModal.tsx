"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, FileUp, Upload, X } from "lucide-react";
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
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
    >
      <div className="animate-modal-in w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <FileUp className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="upload-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                Import File into Editable Document
              </h2>
              <p className="text-xs text-slate-600">
                Supports <strong translate="no">.txt</strong> and{" "}
                <strong translate="no">.md</strong> files up to 2&nbsp;MB. Other
                file types are rejected.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
            aria-label="Close import modal"
          >
            <X className="h-5 w-5" aria-hidden="true" />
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
            className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none ${
              dragActive
                ? "border-indigo-500 bg-indigo-50/70"
                : selectedFile
                  ? "border-emerald-300 bg-emerald-50/40"
                  : "border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-slate-100/70"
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
            <Upload
              className="mx-auto h-8 w-8 text-slate-400"
              aria-hidden="true"
            />
            {selectedFile ? (
              <div className="mt-2">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {selectedFile.name}
                </p>
                <p className="tabular-nums mt-0.5 text-xs text-slate-600">
                  {(selectedFile.size / 1024).toFixed(1)}&nbsp;KB · Click or
                  press Enter to choose a different file
                </p>
              </div>
            ) : (
              <div className="mt-2">
                <p className="text-sm font-medium text-slate-700">
                  Drag &amp; drop a{" "}
                  <span translate="no" className="font-semibold">
                    .txt
                  </span>{" "}
                  or{" "}
                  <span translate="no" className="font-semibold">
                    .md
                  </span>{" "}
                  file here, or{" "}
                  <span className="font-semibold text-indigo-600 underline underline-offset-2">
                    browse files
                  </span>
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Markdown headings, bold/italic/underline marks, and lists
                  convert automatically into formatted editor blocks.
                </p>
              </div>
            )}
          </div>

          {selectedFile ? (
            <div>
              <label
                htmlFor="upload-doc-title"
                className="block text-xs font-semibold tracking-wide text-slate-700 uppercase"
              >
                Document Title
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
                placeholder="Imported document title…"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/25 focus-visible:outline-none"
              />
            </div>
          ) : null}

          <div aria-live="polite">
            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={uploading}
              className="pressable rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              data-testid="confirm-upload-button"
              className="pressable inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-50"
            >
              {uploading ? "Importing…" : "Import & Open Document"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
