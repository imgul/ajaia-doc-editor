import { Extension, type Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { CollaboratorColorTheme } from "@/lib/collab-colors";
import type { PresenceStatus } from "@/lib/types";

export interface RemoteCollaboratorCursor {
  tabId: string;
  userId: string;
  userName: string;
  label: string;
  deviceLabel: string;
  status: PresenceStatus;
  theme: CollaboratorColorTheme;
  anchor: number;
  head: number;
  pointer: {
    xRatio: number;
    yRatio: number;
    updatedAt: number;
  } | null;
  updatedAt: number;
}

interface CursorPluginState {
  cursors: RemoteCollaboratorCursor[];
  decorations: DecorationSet;
}

export const COLLAB_CURSORS_PLUGIN_KEY = new PluginKey<CursorPluginState>(
  "ajaiaCollaborationCursors"
);

function clampDocPosition(doc: ProseMirrorNode, rawPos: number): number {
  const maxPos = Math.max(0, doc.content.size);
  if (maxPos === 0) return 0;
  if (!Number.isFinite(rawPos)) return Math.min(1, maxPos);
  return Math.max(1, Math.min(Math.floor(rawPos), maxPos));
}

function buildCursorDecorations(
  doc: ProseMirrorNode,
  cursors: RemoteCollaboratorCursor[]
): DecorationSet {
  if (!cursors.length || doc.content.size === 0) {
    return DecorationSet.empty;
  }

  const decorations: Decoration[] = [];
  // Track nearby caret positions so multiple cursors on the same character stack cleanly
  const occupiedHeads: number[] = [];

  for (const cursor of cursors) {
    const anchor = clampDocPosition(doc, cursor.anchor);
    const head = clampDocPosition(doc, cursor.head);

    if (anchor !== head) {
      const from = Math.min(anchor, head);
      const to = Math.max(anchor, head);
      if (to > from) {
        decorations.push(
          Decoration.inline(from, to, {
            class: "collab-selection-range",
            style: `background-color: ${cursor.theme.selectionBg}; border-bottom: 1.5px solid ${cursor.theme.selectionBorder};`,
            "data-collab-selection-user": cursor.userId,
          })
        );
      }
    }

    const stackLevel = occupiedHeads.filter(
      (existingHead) => Math.abs(existingHead - head) <= 2
    ).length;
    occupiedHeads.push(head);

    const side = head >= anchor ? 1 : -1;
    decorations.push(
      Decoration.widget(
        head,
        () => {
          const caretWrapper = document.createElement("span");
          caretWrapper.className = "collab-cursor-caret";
          caretWrapper.setAttribute("data-collab-cursor-tab", cursor.tabId);
          caretWrapper.setAttribute("data-collab-cursor-user", cursor.userId);
          caretWrapper.setAttribute("aria-hidden", "true");
          caretWrapper.contentEditable = "false";
          caretWrapper.style.borderLeftColor = cursor.theme.solid;

          const headDot = document.createElement("span");
          headDot.className = "collab-cursor-dot";
          headDot.style.backgroundColor = cursor.theme.solid;
          caretWrapper.appendChild(headDot);

          const nameFlag = document.createElement("span");
          nameFlag.className = "collab-cursor-flag";
          nameFlag.style.backgroundColor = cursor.theme.solid;
          if (stackLevel > 0) {
            nameFlag.style.transform = `translateY(${-stackLevel * 20}px)`;
          }
          nameFlag.textContent = cursor.label;
          caretWrapper.appendChild(nameFlag);

          return caretWrapper;
        },
        {
          key: `collab-caret-${cursor.tabId}-${head}-${stackLevel}-${cursor.label}-${cursor.theme.solid}`,
          side,
          ignoreSelection: true,
        }
      )
    );
  }

  return DecorationSet.create(doc, decorations);
}

export const CollaborationCursorsExtension = Extension.create({
  name: "collaborationCursors",

  addProseMirrorPlugins() {
    return [
      new Plugin<CursorPluginState>({
        key: COLLAB_CURSORS_PLUGIN_KEY,
        state: {
          init: (_, state) => ({
            cursors: [],
            decorations: buildCursorDecorations(state.doc, []),
          }),
          apply: (tr, prev, _oldState, newState) => {
            const nextCursors = tr.getMeta(COLLAB_CURSORS_PLUGIN_KEY) as
              | RemoteCollaboratorCursor[]
              | undefined;

            if (Array.isArray(nextCursors)) {
              return {
                cursors: nextCursors,
                decorations: buildCursorDecorations(newState.doc, nextCursors),
              };
            }

            if (tr.docChanged && prev.cursors.length > 0) {
              const remapped = prev.cursors.map((c) => ({
                ...c,
                anchor: tr.mapping.map(clampDocPosition(tr.docs[0] ?? newState.doc, c.anchor)),
                head: tr.mapping.map(clampDocPosition(tr.docs[0] ?? newState.doc, c.head)),
              }));
              return {
                cursors: remapped,
                decorations: buildCursorDecorations(newState.doc, remapped),
              };
            }

            return prev;
          },
        },
        props: {
          decorations(state) {
            return COLLAB_CURSORS_PLUGIN_KEY.getState(state)?.decorations ?? null;
          },
        },
      }),
    ];
  },
});

export function updateCollaborationCursors(
  editor: Editor | null,
  cursors: RemoteCollaboratorCursor[]
): void {
  if (!editor || editor.isDestroyed || !editor.view) return;
  const tr = editor.state.tr
    .setMeta(COLLAB_CURSORS_PLUGIN_KEY, cursors)
    .setMeta("addToHistory", false);
  editor.view.dispatch(tr);
}

export function scrollToCollaborationCursor(
  editor: Editor | null,
  tabId: string,
  fallbackHead?: number | null
): void {
  if (typeof document !== "undefined") {
    const escaped =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(tabId)
        : tabId.replace(/["\\]/g, "");
    const el = document.querySelector<HTMLElement>(
      `[data-collab-cursor-tab="${escaped}"]`
    );
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
  }

  if (editor && !editor.isDestroyed && typeof fallbackHead === "number") {
    const safePos = clampDocPosition(editor.state.doc, fallbackHead);
    try {
      const coords = editor.view.coordsAtPos(safePos);
      window.scrollTo({
        top: Math.max(0, window.scrollY + coords.top - window.innerHeight * 0.35),
        behavior: "smooth",
      });
    } catch {
      // Ignore out-of-view coordinate errors
    }
  }
}
