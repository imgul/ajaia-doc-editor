"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlignLeft,
  ChevronDown,
  Download,
  FileCode2,
  FileDown,
  FileText,
  Globe,
  Loader2,
  Printer,
} from "lucide-react";
import {
  buildExportFileName,
  type ExportFormat,
} from "@/lib/document-export";

export async function triggerAuthenticatedExportDownload(
  documentId: string,
  format: ExportFormat,
  fallbackTitle: string
): Promise<void> {
  const res = await fetch(
    `/api/documents/${encodeURIComponent(documentId)}/export?format=${encodeURIComponent(format)}`,
    {
      method: "GET",
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errPayload = (await res.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(
      errPayload.error ?? `Failed to export document as .${format}.`
    );
  }

  const blob = await res.blob();
  const contentDisposition = res.headers.get("content-disposition") ?? "";
  const fileNameMatch = /filename="([^"]+)"/.exec(contentDisposition);
  const fileName =
    fileNameMatch?.[1] ?? buildExportFileName(fallbackTitle, format);

  const blobUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = fileName;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 1000);
  }
}

interface ExportMenuProps {
  documentId: string;
  documentTitle: string;
  onBeforeExport?: () => Promise<void>;
  onExportError?: (message: string) => void;
  testId?: string;
}

interface ExportMenuItem {
  format: ExportFormat;
  label: string;
  description: string;
  extBadge: string;
  icon: React.ComponentType<{
    className?: string;
    strokeWidth?: number;
    "aria-hidden"?: boolean | "true" | "false";
  }>;
}

const EXPORT_ITEMS: ExportMenuItem[] = [
  {
    format: "pdf",
    label: "PDF document",
    description: "Typeset printable layout",
    extBadge: ".pdf",
    icon: FileDown,
  },
  {
    format: "docx",
    label: "Word document",
    description: "Microsoft Word & Google Docs",
    extBadge: ".docx",
    icon: FileText,
  },
  {
    format: "md",
    label: "Markdown",
    description: "Headings, lists & inline marks",
    extBadge: ".md",
    icon: FileCode2,
  },
  {
    format: "txt",
    label: "Plain text",
    description: "Unformatted clean text",
    extBadge: ".txt",
    icon: AlignLeft,
  },
  {
    format: "html",
    label: "HTML web page",
    description: "Self-contained styled page",
    extBadge: ".html",
    icon: Globe,
  },
];

export function ExportMenu({
  documentId,
  documentTitle,
  onBeforeExport,
  onExportError,
  testId = "export-menu-button",
}: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(
    null
  );
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleSelectFormat = async (format: ExportFormat) => {
    if (exportingFormat) return;
    setExportingFormat(format);
    setOpen(false);

    try {
      if (onBeforeExport) {
        await onBeforeExport();
      }
      await triggerAuthenticatedExportDownload(
        documentId,
        format,
        documentTitle
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to download exported file. Check your connection and retry.";
      onExportError?.(message);
    } finally {
      setExportingFormat(null);
    }
  };

  const handlePrint = async () => {
    setOpen(false);
    if (onBeforeExport) {
      await onBeforeExport().catch(() => undefined);
    }
    window.print();
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        disabled={exportingFormat !== null}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Export or download document"
        title="Export or download document"
        data-testid={testId}
        className="pressable inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none disabled:opacity-60"
      >
        {exportingFormat ? (
          <Loader2
            className="h-3.5 w-3.5 animate-spin text-zinc-600"
            strokeWidth={1.5}
            aria-hidden="true"
          />
        ) : (
          <Download
            className="h-3.5 w-3.5 text-zinc-600"
            strokeWidth={1.5}
            aria-hidden="true"
          />
        )}
        <span className="hidden sm:inline">
          {exportingFormat ? `Exporting .${exportingFormat}…` : "Export"}
        </span>
        <ChevronDown
          className="h-3.5 w-3.5 text-zinc-400"
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Export document formats"
          data-testid="export-menu-popover"
          className="animate-popover-in absolute right-0 z-50 mt-2 w-64 max-w-[calc(100vw-1.5rem)] overscroll-contain rounded-xl border border-zinc-200/90 bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.06)]"
        >
          <p className="px-2.5 pt-1.5 pb-1 text-xs text-zinc-500">
            Download as
          </p>

          <div className="space-y-0.5">
            {EXPORT_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.format}
                  type="button"
                  role="menuitem"
                  onClick={() => void handleSelectFormat(item.format)}
                  data-testid={`export-option-${item.format}`}
                  className="pressable flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className="h-4 w-4 shrink-0 text-zinc-500"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-zinc-900">
                        {item.label}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-meta shrink-0 rounded border border-zinc-200/80 bg-[#fafafa] px-1.5 py-0.5 text-[10px] text-zinc-500">
                    {item.extBadge}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-1 border-t border-zinc-100 pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => void handlePrint()}
              data-testid="export-option-print"
              className="pressable flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
            >
              <div className="flex items-center gap-2.5">
                <Printer
                  className="h-4 w-4 shrink-0 text-zinc-500"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span className="text-[13px] font-medium text-zinc-700">
                  Print…
                </span>
              </div>
              <span className="font-mono-meta text-[10px] text-zinc-400">
                ⌘P
              </span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
