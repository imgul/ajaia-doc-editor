"use client";

import React, { useEffect, useState } from "react";
import {
  ListTree,
  MessageSquare,
  PanelLeftClose,
  PanelRightClose,
} from "lucide-react";
import type { TocHeadingItem } from "@/lib/toc";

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

interface CommentsComingSoonPanelProps {
  onHide: () => void;
}

export function CommentsComingSoonPanel({
  onHide,
}: CommentsComingSoonPanelProps) {
  return (
    <aside
      aria-label="Comments"
      data-testid="comments-side-panel"
      className="flex h-full flex-col rounded-xl border border-zinc-200/80 bg-white p-4"
    >
      <div className="flex items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2">
          <MessageSquare
            className="h-4 w-4 text-zinc-500"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <h2 className="text-xs font-medium text-zinc-900">Comments</h2>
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

      <div className="flex flex-1 flex-col items-center justify-center px-3 py-12 text-center">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200/80 bg-[#fafafa] text-zinc-500">
          <MessageSquare
            className="h-4 w-4"
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </span>
        <p
          data-testid="comments-coming-soon"
          className="mt-3 text-sm font-medium text-zinc-900"
        >
          Coming soon
        </p>
        <p className="mt-1 max-w-[200px] text-xs leading-relaxed text-zinc-500">
          Contextual review threads for shared documents will appear here.
        </p>
      </div>
    </aside>
  );
}
