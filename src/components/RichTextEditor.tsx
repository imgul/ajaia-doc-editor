"use client";

import React, { useEffect, useState } from "react";
import { EditorContent, type Editor, useEditor, useEditorState } from "@tiptap/react";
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
      className={`pressable inline-flex h-8.5 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none ${
        active
          ? "bg-indigo-100 text-indigo-800 ring-1 ring-indigo-200"
          : "text-slate-700 hover:bg-slate-100"
      } disabled:cursor-not-allowed disabled:opacity-40`}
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
  const toolbarState = useEditorState({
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
      className="flex flex-wrap items-center gap-1"
    >
      <ToolbarButton
        title="Undo (Ctrl+Z)"
        disabled={!toolbarState.canUndo}
        onClick={() => editor?.chain().focus().undo().run()}
      >
        <Undo2 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        title="Redo (Ctrl+Y)"
        disabled={!toolbarState.canRedo}
        onClick={() => editor?.chain().focus().redo().run()}
      >
        <Redo2 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>

      <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

      <ToolbarButton
        title="Normal paragraph text"
        toggleable
        active={toolbarState.isParagraph}
        onClick={() => editor?.chain().focus().setParagraph().run()}
      >
        <Pilcrow className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Body</span>
      </ToolbarButton>
      <ToolbarButton
        title="Heading 1"
        toggleable
        active={toolbarState.isH1}
        onClick={() =>
          editor?.chain().focus().toggleHeading({ level: 1 }).run()
        }
      >
        <Heading1 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        title="Heading 2"
        toggleable
        active={toolbarState.isH2}
        onClick={() =>
          editor?.chain().focus().toggleHeading({ level: 2 }).run()
        }
      >
        <Heading2 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        title="Heading 3"
        toggleable
        active={toolbarState.isH3}
        onClick={() =>
          editor?.chain().focus().toggleHeading({ level: 3 }).run()
        }
      >
        <Heading3 className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>

      <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

      <ToolbarButton
        title="Bold (Ctrl+B)"
        toggleable
        active={toolbarState.isBold}
        onClick={() => editor?.chain().focus().toggleBold().run()}
      >
        <Bold className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        title="Italic (Ctrl+I)"
        toggleable
        active={toolbarState.isItalic}
        onClick={() => editor?.chain().focus().toggleItalic().run()}
      >
        <Italic className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
      <ToolbarButton
        title="Underline (Ctrl+U)"
        toggleable
        active={toolbarState.isUnderline}
        onClick={() => editor?.chain().focus().toggleUnderline().run()}
      >
        <UnderlineIcon className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>

      <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

      <ToolbarButton
        title="Bulleted list"
        toggleable
        active={toolbarState.isBulletList}
        onClick={() => editor?.chain().focus().toggleBulletList().run()}
      >
        <List className="h-4 w-4" aria-hidden="true" />
        <span className="hidden md:inline">Bullets</span>
      </ToolbarButton>
      <ToolbarButton
        title="Numbered list"
        toggleable
        active={toolbarState.isOrderedList}
        onClick={() => editor?.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="h-4 w-4" aria-hidden="true" />
        <span className="hidden md:inline">Numbered</span>
      </ToolbarButton>

      <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

      <ToolbarButton
        title="Clear formatting"
        onClick={() =>
          editor?.chain().focus().unsetAllMarks().clearNodes().run()
        }
      >
        <RemoveFormatting className="h-4 w-4" aria-hidden="true" />
      </ToolbarButton>
    </div>
  );
}

export function RichTextEditor({
  documentId,
  initialContent,
  editable,
  onChange,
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
          placeholder: "Start typing your document here…",
        }),
      ],
      content: initialContent,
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
    <div className="mx-auto max-w-4xl px-4 pb-16 sm:px-6">
      {/* Sticky Formatting Toolbar */}
      <div className="sticky top-[57px] z-20 mb-5 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-2xs backdrop-blur-xs">
        {editable ? (
          <FormattingToolbar editor={editor} />
        ) : (
          <div className="flex items-center gap-2 px-1 py-1 text-xs font-medium text-amber-800">
            <Eye className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              View-only mode — formatting and edits are disabled for your
              account on this document.
            </span>
          </div>
        )}
      </div>

      {/* Paper Document Sheet */}
      <div className="rounded-2xl border border-slate-200 bg-white px-7 py-9 sm:px-14 sm:py-12">
        <div className="tiptap-editor" data-testid="tiptap-editor-canvas">
          <EditorContent editor={editor} />
        </div>

        <div className="tabular-nums mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
          <span>
            {stats.words} {stats.words === 1 ? "word" : "words"} ·{" "}
            {stats.characters}{" "}
            {stats.characters === 1 ? "character" : "characters"}
            {stats.words > 0 ? ` · ~${readingMinutes} min read` : ""}
          </span>
          <span translate="no">Structured JSON · TipTap</span>
        </div>
      </div>
    </div>
  );
}
