"use client";

import React, { useEffect, useState } from "react";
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

interface RichTextEditorProps {
  documentId: string;
  initialContent: TipTapDoc;
  editable: boolean;
  onChange: (nextContent: TipTapDoc) => void;
  onSelectionQuoteChange?: (selectedText: string | null) => void;
  spacious?: boolean;
}

interface ToolbarButtonProps {
  active?: boolean;
  toggleable?: boolean;
  disabled?: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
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

export function RichTextEditor({
  documentId,
  initialContent,
  editable,
  onChange,
  onSelectionQuoteChange,
  spacious = false,
}: RichTextEditorProps) {
  const [stats, setStats] = useState(() => countWordsAndChars(initialContent));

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
      ],
      content: initialContent,
      onSelectionUpdate: ({ editor: activeEditor }) => {
        if (!onSelectionQuoteChange) return;
        const { from, to } = activeEditor.state.selection;
        if (from === to) return;
        const text = activeEditor.state.doc
          .textBetween(from, to, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (text.length >= 2) {
          onSelectionQuoteChange(text.slice(0, 280));
        }
      },
      onUpdate: ({ editor: activeEditor }) => {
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
      <div className="rounded-xl border border-zinc-200/80 bg-white px-5 py-6 sm:px-12 sm:py-10 lg:px-14 lg:py-12">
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
          <span translate="no" className="hidden shrink-0 sm:inline">
            TipTap JSON
          </span>
        </div>
      </div>
    </div>
  );
}
