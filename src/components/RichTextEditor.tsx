"use client";

import React, { useEffect } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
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
  disabled?: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarButton({
  active = false,
  disabled = false,
  title,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onMouseDown={(e) => {
        // Keep focus & text selection inside the editor when clicking toolbar buttons
        e.preventDefault();
      }}
      onClick={onClick}
      className={`inline-flex h-8.5 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold transition ${
        active
          ? "bg-indigo-100 text-indigo-800 ring-1 ring-indigo-200"
          : "text-slate-700 hover:bg-slate-100"
      } disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {children}
    </button>
  );
}

export function RichTextEditor({
  documentId,
  initialContent,
  editable,
  onChange,
}: RichTextEditorProps) {
  const editor = useEditor(
    {
      immediatelyRender: false,
      shouldRerenderOnTransaction: true,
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
        onChange(activeEditor.getJSON() as TipTapDoc);
      },
    },
    [documentId]
  );

  useEffect(() => {
    if (editor && editor.isEditable !== editable) {
      editor.setEditable(editable);
    }
  }, [editor, editable]);

  const currentJson = (editor?.getJSON() as TipTapDoc | undefined) ?? initialContent;
  const stats = countWordsAndChars(currentJson);

  return (
    <div className="mx-auto max-w-4xl px-4 pb-16 sm:px-6">
      {/* Sticky Formatting Toolbar */}
      <div className="sticky top-[57px] z-20 mb-5 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-xs backdrop-blur-xs">
        {editable ? (
          <div
            role="toolbar"
            aria-label="Text formatting"
            className="flex flex-wrap items-center gap-1"
          >
            <ToolbarButton
              title="Undo (Ctrl+Z)"
              disabled={!editor?.can().undo()}
              onClick={() => editor?.chain().focus().undo().run()}
            >
              <Undo2 className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              title="Redo (Ctrl+Y)"
              disabled={!editor?.can().redo()}
              onClick={() => editor?.chain().focus().redo().run()}
            >
              <Redo2 className="h-4 w-4" />
            </ToolbarButton>

            <span className="mx-1 h-5 w-px bg-slate-200" />

            <ToolbarButton
              title="Normal paragraph text"
              active={editor?.isActive("paragraph") ?? false}
              onClick={() => editor?.chain().focus().setParagraph().run()}
            >
              <Pilcrow className="h-4 w-4" />
              <span className="hidden sm:inline">Body</span>
            </ToolbarButton>
            <ToolbarButton
              title="Heading 1"
              active={editor?.isActive("heading", { level: 1 }) ?? false}
              onClick={() =>
                editor?.chain().focus().toggleHeading({ level: 1 }).run()
              }
            >
              <Heading1 className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              title="Heading 2"
              active={editor?.isActive("heading", { level: 2 }) ?? false}
              onClick={() =>
                editor?.chain().focus().toggleHeading({ level: 2 }).run()
              }
            >
              <Heading2 className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              title="Heading 3"
              active={editor?.isActive("heading", { level: 3 }) ?? false}
              onClick={() =>
                editor?.chain().focus().toggleHeading({ level: 3 }).run()
              }
            >
              <Heading3 className="h-4 w-4" />
            </ToolbarButton>

            <span className="mx-1 h-5 w-px bg-slate-200" />

            <ToolbarButton
              title="Bold (Ctrl+B)"
              active={editor?.isActive("bold") ?? false}
              onClick={() => editor?.chain().focus().toggleBold().run()}
            >
              <Bold className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              title="Italic (Ctrl+I)"
              active={editor?.isActive("italic") ?? false}
              onClick={() => editor?.chain().focus().toggleItalic().run()}
            >
              <Italic className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              title="Underline (Ctrl+U)"
              active={editor?.isActive("underline") ?? false}
              onClick={() => editor?.chain().focus().toggleUnderline().run()}
            >
              <UnderlineIcon className="h-4 w-4" />
            </ToolbarButton>

            <span className="mx-1 h-5 w-px bg-slate-200" />

            <ToolbarButton
              title="Bulleted list"
              active={editor?.isActive("bulletList") ?? false}
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
            >
              <List className="h-4 w-4" />
              <span className="hidden md:inline">Bullets</span>
            </ToolbarButton>
            <ToolbarButton
              title="Numbered list"
              active={editor?.isActive("orderedList") ?? false}
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            >
              <ListOrdered className="h-4 w-4" />
              <span className="hidden md:inline">Numbered</span>
            </ToolbarButton>

            <span className="mx-1 h-5 w-px bg-slate-200" />

            <ToolbarButton
              title="Clear formatting"
              onClick={() =>
                editor?.chain().focus().unsetAllMarks().clearNodes().run()
              }
            >
              <RemoveFormatting className="h-4 w-4" />
            </ToolbarButton>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-1 py-1 text-xs font-medium text-amber-800">
            <Eye className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              View-only mode — formatting and edits are disabled for your
              account on this document.
            </span>
          </div>
        )}
      </div>

      {/* Paper Document Sheet */}
      <div className="rounded-2xl border border-slate-200/90 bg-white px-7 py-9 shadow-sm sm:px-14 sm:py-12">
        <div className="tiptap-editor" data-testid="tiptap-editor-canvas">
          <EditorContent editor={editor} />
        </div>

        <div className="mt-10 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-400">
          <span>
            {stats.words} {stats.words === 1 ? "word" : "words"} ·{" "}
            {stats.characters}{" "}
            {stats.characters === 1 ? "character" : "characters"}
          </span>
          <span>Structured JSON · TipTap</span>
        </div>
      </div>
    </div>
  );
}
