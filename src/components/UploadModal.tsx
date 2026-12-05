"use client";

import React, { useRef, useState } from "react";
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

  if (!open) return null;

  const resetState = () => {
    setSelectedFile(null);
    setCustomTitle("");
    setError(null);
    setDragActive(false);
  };

  const handleClose = () => {
    if (uploading) return;
    resetState();
    onClose();
  };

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
      setError("Please select a .txt or .md file first.");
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
        setError(data.error ?? "Upload failed. Please check the file and retry.");
        return;
      }

      resetState();
      onUploaded(data.document);
    } catch {
      setError("Network error while uploading file. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <FileUp className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="upload-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                Import File into Editable Document
              </h2>
              <p className="text-xs text-slate-500">
                Supports <strong>.txt</strong> and <strong>.md</strong> files up
                to 2 MB. Other file types are rejected.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleUploadSubmit} className="mt-5 space-y-4">
          <div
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
            className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition ${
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
              accept=".txt,.md,text/plain,text/markdown"
              className="hidden"
              data-testid="upload-file-input"
              onChange={(e) => acceptCandidateFile(e.target.files?.[0])}
            />
            <Upload className="mx-auto h-8 w-8 text-slate-400" />
            {selectedFile ? (
              <div className="mt-2">
                <p className="text-sm font-semibold text-slate-900">
                  {selectedFile.name}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {(selectedFile.size / 1024).toFixed(1)} KB · Click to choose a
                  different file
                </p>
              </div>
            ) : (
              <div className="mt-2">
                <p className="text-sm font-medium text-slate-700">
                  Drag &amp; drop a <span className="font-semibold">.txt</span> or{" "}
                  <span className="font-semibold">.md</span> file here, or{" "}
                  <span className="font-semibold text-indigo-600 underline">
                    browse
                  </span>
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Markdown headings, bold/italic/underline marks, and lists are
                  converted automatically into formatted editor blocks.
                </p>
              </div>
            )}
          </div>

          {selectedFile && (
            <div>
              <label
                htmlFor="upload-doc-title"
                className="block text-xs font-semibold tracking-wide text-slate-700 uppercase"
              >
                Document Title
              </label>
              <input
                id="upload-doc-title"
                type="text"
                required
                maxLength={200}
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Imported Document Title"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={uploading}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              data-testid="confirm-upload-button"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
            >
              {uploading ? "Importing…" : "Import & Open Document"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
