"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import {
  EditorContent,
  type Editor,
  useEditor,
  useEditorState,
} from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extension-placeholder";
import {
  Bold,
  Eye,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Pilcrow,
  Redo2,
  RemoveFormatting,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { countWordsAndChars } from "@/lib/markdown-to-tiptap";
import type { TipTapDoc } from "@/lib/types";
import {
  CollaborationCursorsExtension,
  type RemoteCollaboratorCursor,
  scrollToCollaborationCursor,
  updateCollaborationCursors,
} from "./CollaborationCursorsExtension";

interface RichTextEditorProps {
  documentId: string;
  initialContent: TipTapDoc;
  editable: boolean;
  onChange: (nextContent: TipTapDoc) => void;
  onSelectionQuoteChange?: (selectedText: string | null) => void;
  remoteCursors?: RemoteCollaboratorCursor[];
  onLocalCursorChange?: (pos: { anchor: number; head: number }) => void;
  onLocalPointerChange?: (
    coords: { xRatio: number; yRatio: number } | null
  ) => void;
  remoteContentSync?: { content: TipTapDoc; revision: number } | null;
  jumpToCursorSignal?: { tabId: string; head: number; seq: number } | null;
  spacious?: boolean;
}

interface ToolbarButtonProps {
  active?: boolean;
  toggleable?: boolean;
  disabled?: boolean;
  title: string;
  onClick: () => void;
  children: ReactNode;
}

function ToolbarButton({
  active = false,
  toggleable = false,
  disabled = false,
  title,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={toggleable ? active : undefined}
      disabled={disabled}
      onMouseDown={(e) => {
        // Keep focus & text selection inside the editor when clicking toolbar buttons
        e.preventDefault();
      }}
      onClick={onClick}
      className={`pressable inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-md px-1.5 text-xs font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none sm:px-2 ${
        active
          ? "bg-zinc-900 text-white"
          : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
      } disabled:cursor-not-allowed disabled:opacity-35`}
    >
      {children}
    </button>
  );
}

const DEFAULT_TOOLBAR_STATE = {
  canUndo: false,
  canRedo: false,
  isParagraph: false,
  isH1: false,
  isH2: false,
  isH3: false,
  isBold: false,
  isItalic: false,
  isUnderline: false,
  isBulletList: false,
  isOrderedList: false,
};

function FormattingToolbar({ editor }: { editor: Editor | null }) {
  const toolbarState =
    useEditorState({
      editor,
      selector: ({ editor: active }) => {
        if (!active) return DEFAULT_TOOLBAR_STATE;
        return {
          canUndo: active.can().undo(),
          canRedo: active.can().redo(),
          isParagraph: active.isActive("paragraph"),
          isH1: active.isActive("heading", { level: 1 }),
          isH2: active.isActive("heading", { level: 2 }),
          isH3: active.isActive("heading", { level: 3 }),
          isBold: active.isActive("bold"),
          isItalic: active.isActive("italic"),
          isUnderline: active.isActive("underline"),
          isBulletList: active.isActive("bulletList"),
          isOrderedList: active.isActive("orderedList"),
        };
      },
    }) ?? DEFAULT_TOOLBAR_STATE;

  return (
    <div
      role="toolbar"
      aria-label="Text formatting"
      className="no-scrollbar flex flex-nowrap items-center gap-0.5 overflow-x-auto sm:flex-wrap sm:overflow-visible"
    >
      <ToolbarButton
        title="Undo (Ctrl+Z)"
        disabled={!toolbarState.canUndo}
        onClick={() => editor?.chain().focus().undo().run()}
      >
        <Undo2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        title="Redo (Ctrl+Y)"
        disabled={!toolbarState.canRedo}
        onClick={() => editor?.chain().focus().redo().run()}
      >
        <Redo2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      </ToolbarButton>

      <span
        className="mx-1 h-4 w-px shrink-0 bg-zinc-200 sm:mx-1.5"
        aria-hidden="true"
      />

      <ToolbarButton
        title="Normal paragraph text"
        toggleable
        active={toolbarState.isParagraph}
        onClick={() => editor?.chain().focus().setParagraph().run()}
      >
        <Pilcrow className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        <span className="hidden md:inline">Body</span>
      </ToolbarButton>
      <ToolbarButton
        title="Heading 1"
        toggleable
        active={toolbarState.isH1}
        onClick={() =>
          editor?.chain().focus().toggleHeading({ level: 1 }).run()
        }
      >
        <Heading1 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        title="Heading 2"
        toggleable
        active={toolbarState.isH2}
        onClick={() =>
          editor?.chain().focus().toggleHeading({ level: 2 }).run()
        }
      >
        <Heading2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        title="Heading 3"
        toggleable
        active={toolbarState.isH3}
        onClick={() =>
          editor?.chain().focus().toggleHeading({ level: 3 }).run()
        }
      >
        <Heading3 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      </ToolbarButton>

      <span
        className="mx-1 h-4 w-px shrink-0 bg-zinc-200 sm:mx-1.5"
        aria-hidden="true"
      />

      <ToolbarButton
        title="Bold (Ctrl+B)"
        toggleable
        active={toolbarState.isBold}
        onClick={() => editor?.chain().focus().toggleBold().run()}
      >
        <Bold className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        title="Italic (Ctrl+I)"
        toggleable
        active={toolbarState.isItalic}
        onClick={() => editor?.chain().focus().toggleItalic().run()}
      >
        <Italic className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        title="Underline (Ctrl+U)"
        toggleable
        active={toolbarState.isUnderline}
        onClick={() => editor?.chain().focus().toggleUnderline().run()}
      >
        <UnderlineIcon
          className="h-4 w-4"
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </ToolbarButton>

      <span
        className="mx-1 h-4 w-px shrink-0 bg-zinc-200 sm:mx-1.5"
        aria-hidden="true"
      />

      <ToolbarButton
        title="Bulleted list"
        toggleable
        active={toolbarState.isBulletList}
        onClick={() => editor?.chain().focus().toggleBulletList().run()}
      >
        <List className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        <span className="hidden xl:inline">Bullets</span>
      </ToolbarButton>
      <ToolbarButton
        title="Numbered list"
        toggleable
        active={toolbarState.isOrderedList}
        onClick={() => editor?.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        <span className="hidden xl:inline">Numbered</span>
      </ToolbarButton>

      <span
        className="mx-1 h-4 w-px shrink-0 bg-zinc-200 sm:mx-1.5"
        aria-hidden="true"
      />

      <ToolbarButton
        title="Clear formatting"
        onClick={() =>
          editor?.chain().focus().unsetAllMarks().clearNodes().run()
        }
      >
        <RemoveFormatting
          className="h-4 w-4"
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </ToolbarButton>
    </div>
  );
}

function LivePointerOverlay({
  cursors,
}: {
  cursors: RemoteCollaboratorCursor[];
}) {
  const activePointers = cursors.filter((c) => c.pointer !== null);
  if (activePointers.length === 0) return null;

  return (
    <div
      data-testid="live-pointer-overlay"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-25 overflow-hidden rounded-xl"
    >
      {activePointers.map((cursor) => {
        if (!cursor.pointer) return null;
        const leftPct = Math.max(0, Math.min(98, cursor.pointer.xRatio * 100));
        const topPct = Math.max(0, Math.min(98, cursor.pointer.yRatio * 100));

        return (
          <div
            key={cursor.tabId}
            data-testid={`live-pointer-${cursor.tabId}`}
            className="collab-live-pointer"
            style={{
              left: `${leftPct}%`,
              top: `${topPct}%`,
            }}
          >
            <svg
              width="18"
              height="20"
              viewBox="0 0 18 20"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.22)]"
            >
              <path
                d="M2.2 1.8L15.8 9.2C16.6 9.6 16.4 10.8 15.5 11L9.6 12.2L6.8 17.5C6.4 18.3 5.2 18.1 5 17.2L1.5 2.7C1.3 1.9 1.6 1.5 2.2 1.8Z"
                fill={cursor.theme.solid}
                stroke="#ffffff"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </svg>
            <span
              className="ml-3 -mt-1.5 inline-flex items-center rounded-md px-1.5 py-0.5 text-[10.5px] leading-tight font-semibold whitespace-nowrap text-white shadow-[0_2px_6px_rgba(0,0,0,0.16)] ring-1 ring-white/80"
              style={{ backgroundColor: cursor.theme.solid }}
            >
              {cursor.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function RichTextEditor({
  documentId,
  initialContent,
  editable,
  onChange,
  onSelectionQuoteChange,
  remoteCursors = [],
  onLocalCursorChange,
  onLocalPointerChange,
  remoteContentSync = null,
  jumpToCursorSignal = null,
  spacious = false,
}: RichTextEditorProps) {
  const [stats, setStats] = useState(() => countWordsAndChars(initialContent));
  const paperSheetRef = useRef<HTMLDivElement | null>(null);
  const onLocalCursorChangeRef = useRef(onLocalCursorChange);
  const onSelectionQuoteChangeRef = useRef(onSelectionQuoteChange);
  const remoteCursorsRef = useRef(remoteCursors);
  const appliedRemoteRevisionRef = useRef(0);

  useEffect(() => {
    onLocalCursorChangeRef.current = onLocalCursorChange;
  }, [onLocalCursorChange]);

  useEffect(() => {
    onSelectionQuoteChangeRef.current = onSelectionQuoteChange;
  }, [onSelectionQuoteChange]);

  useEffect(() => {
    remoteCursorsRef.current = remoteCursors;
  }, [remoteCursors]);

  const editor = useEditor(
    {
      immediatelyRender: false,
      shouldRerenderOnTransaction: false,
      editable,
      extensions: [
        StarterKit.configure({
          heading: {
            levels: [1, 2, 3],
          },
        }),
        Placeholder.configure({
          placeholder: "Start writing…",
        }),
        CollaborationCursorsExtension,
      ],
      content: initialContent,
      onCreate: ({ editor: createdEditor }) => {
        const { anchor, head } = createdEditor.state.selection;
        onLocalCursorChangeRef.current?.({ anchor, head });
        if (remoteCursorsRef.current.length > 0) {
          updateCollaborationCursors(createdEditor, remoteCursorsRef.current);
        }
      },
      onFocus: ({ editor: activeEditor }) => {
        const { anchor, head } = activeEditor.state.selection;
        onLocalCursorChangeRef.current?.({ anchor, head });
      },
      onSelectionUpdate: ({ editor: activeEditor }) => {
        const { anchor, head, from, to } = activeEditor.state.selection;
        onLocalCursorChangeRef.current?.({ anchor, head });

        if (!onSelectionQuoteChangeRef.current || from === to) return;
        const text = activeEditor.state.doc
          .textBetween(from, to, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (text.length >= 2) {
          onSelectionQuoteChangeRef.current(text.slice(0, 280));
        }
      },
      onUpdate: ({ editor: activeEditor }) => {
        const { anchor, head } = activeEditor.state.selection;
        onLocalCursorChangeRef.current?.({ anchor, head });
        const nextJson = activeEditor.getJSON() as TipTapDoc;
        setStats(countWordsAndChars(nextJson));
        onChange(nextJson);
      },
    },
    [documentId]
  );

  useEffect(() => {
    if (editor && editor.isEditable !== editable) {
      editor.setEditable(editable);
    }
  }, [editor, editable]);

  // Push remote cursors into ProseMirror decorations without re-rendering EditorContent
  useEffect(() => {
    updateCollaborationCursors(editor, remoteCursors);
  }, [editor, remoteCursors]);

  // Apply live remote document updates smoothly in-place while preserving local selection
  useEffect(() => {
    if (
      !editor ||
      editor.isDestroyed ||
      !remoteContentSync ||
      remoteContentSync.revision <= appliedRemoteRevisionRef.current
    ) {
      return;
    }
    appliedRemoteRevisionRef.current = remoteContentSync.revision;

    const prevSelection = editor.state.selection;
    const wasFocused = editor.isFocused;
    editor.commands.setContent(remoteContentSync.content, { emitUpdate: false });

    if (wasFocused) {
      const maxPos = Math.max(1, editor.state.doc.content.size);
      const from = Math.max(1, Math.min(prevSelection.from, maxPos));
      const to = Math.max(1, Math.min(prevSelection.to, maxPos));
      try {
        editor.commands.setTextSelection({ from, to });
      } catch {
        // Ignore transient selection restoration bounds
      }
    }

    updateCollaborationCursors(editor, remoteCursorsRef.current);
    setStats(countWordsAndChars(remoteContentSync.content));
  }, [editor, remoteContentSync]);

  // Jump to a specific collaborator's cursor when clicked in CollaborationPresenceBar
  useEffect(() => {
    if (!jumpToCursorSignal) return;
    scrollToCollaborationCursor(
      editor,
      jumpToCursorSignal.tabId,
      jumpToCursorSignal.head
    );
  }, [editor, jumpToCursorSignal]);

  // Support DOM selection tracking for View-Only collaborators & iOS Safari touch selection
  useEffect(() => {
    if (!editor || typeof document === "undefined") return;

    function handleDomSelectionChange() {
      if (!editor || editor.isDestroyed || !editor.view) return;
      const domSel = window.getSelection();
      if (!domSel || !domSel.anchorNode || !domSel.focusNode) return;
      const rootDom = editor.view.dom;
      if (
        !rootDom.contains(domSel.anchorNode) ||
        !rootDom.contains(domSel.focusNode)
      ) {
        return;
      }

      try {
        const anchor = editor.view.posAtDOM(
          domSel.anchorNode,
          domSel.anchorOffset
        );
        const head = editor.view.posAtDOM(domSel.focusNode, domSel.focusOffset);
        onLocalCursorChangeRef.current?.({ anchor, head });
      } catch {
        // Ignore transient DOM selection boundary lookups
      }
    }

    document.addEventListener("selectionchange", handleDomSelectionChange);
    return () =>
      document.removeEventListener("selectionchange", handleDomSelectionChange);
  }, [editor]);

  const handlePaperPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!onLocalPointerChange || !paperSheetRef.current) return;
      const rect = paperSheetRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const xRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const yRatio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      onLocalPointerChange({ xRatio, yRatio });
    },
    [onLocalPointerChange]
  );

  const handlePaperPointerLeave = useCallback(() => {
    onLocalPointerChange?.(null);
  }, [onLocalPointerChange]);

  const handlePaperPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      // Allow view-only collaborators clicking/tapping a line to place their live cursor there too
      if (editable || !editor || editor.isDestroyed || !editor.view) return;
      const domSel = window.getSelection();
      if (domSel && !domSel.isCollapsed) return;
      const hit = editor.view.posAtCoords({ left: e.clientX, top: e.clientY });
      if (hit && typeof hit.pos === "number") {
        onLocalCursorChangeRef.current?.({ anchor: hit.pos, head: hit.pos });
      }
    },
    [editable, editor]
  );

  const readingMinutes = Math.max(1, Math.ceil(stats.words / 200));

  return (
    <div
      className={`mx-auto w-full pb-12 sm:pb-16 transition-[max-width] duration-200 ${
        spacious ? "max-w-4xl" : "max-w-3xl"
      }`}
    >
      {/* Sticky Minimalist Formatting Toolbar (accounts for 2-row mobile header vs 1-row md+ header) */}
      <div className="sticky top-[93px] z-20 mb-3 rounded-xl border border-zinc-200/80 bg-white/95 px-2 py-1.5 backdrop-blur-xs sm:mb-4 sm:px-2.5 md:top-[57px]">
        {editable ? (
          <FormattingToolbar editor={editor} />
        ) : (
          <div className="flex items-center gap-2 px-1.5 py-1 text-xs text-zinc-600">
            <Eye
              className="h-4 w-4 shrink-0 text-zinc-400"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>
              View-only access — formatting and edits are disabled
            </span>
          </div>
        )}
      </div>

      {/* Editorial Paper Sheet */}
      <div
        ref={paperSheetRef}
        onPointerMove={handlePaperPointerMove}
        onPointerLeave={handlePaperPointerLeave}
        onPointerUp={handlePaperPointerUp}
        className="relative rounded-xl border border-zinc-200/80 bg-white px-5 py-6 sm:px-12 sm:py-10 lg:px-14 lg:py-12"
      >
        <LivePointerOverlay cursors={remoteCursors} />

        <div className="tiptap-editor" data-testid="tiptap-editor-canvas">
          <EditorContent editor={editor} />
        </div>

        <div className="font-mono-meta tabular-nums mt-8 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3.5 text-[11px] text-zinc-400 sm:mt-12 sm:pt-4">
          <span className="truncate">
            {stats.words} {stats.words === 1 ? "word" : "words"} ·{" "}
            {stats.characters}{" "}
            {stats.characters === 1 ? "character" : "characters"}
            {stats.words > 0 ? ` · ~${readingMinutes} min read` : ""}
          </span>
          <div className="flex shrink-0 items-center gap-2.5">
            {remoteCursors.length > 0 ? (
              <span
                data-testid="live-cursors-count"
                className="inline-flex items-center gap-1.5 text-zinc-600"
              >
                <span className="flex items-center -space-x-1">
                  {remoteCursors.slice(0, 3).map((c) => (
                    <span
                      key={c.tabId}
                      className="h-2 w-2 rounded-full ring-1 ring-white"
                      style={{ backgroundColor: c.theme.solid }}
                    />
                  ))}
                </span>
                <span>
                  {remoteCursors.length}{" "}
                  {remoteCursors.length === 1 ? "live cursor" : "live cursors"}
                </span>
              </span>
            ) : null}
            <span translate="no" className="hidden sm:inline">
              TipTap JSON
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
