import type { TipTapDoc, TipTapMark, TipTapNode } from "./types";

export function createEmptyTipTapDoc(): TipTapDoc {
  return {
    type: "doc",
    content: [{ type: "paragraph" }],
  };
}

/**
 * Parses inline Markdown formatting (**bold**, __underline__, *italic*)
 * into TipTap text nodes with marks.
 */
export function parseInlineMarkdown(line: string): TipTapNode[] {
  if (!line) return [];

  const nodes: TipTapNode[] = [];
  const tokenRegex = /(\*\*(.+?)\*\*|__(.+?)__|\*([^*]+?)\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushText = (text: string, marks?: TipTapMark[]) => {
    if (!text) return;
    if (marks && marks.length > 0) {
      nodes.push({ type: "text", text, marks });
    } else {
      nodes.push({ type: "text", text });
    }
  };

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      pushText(line.slice(lastIndex, match.index));
    }

    if (match[2] !== undefined) {
      pushText(match[2], [{ type: "bold" }]);
    } else if (match[3] !== undefined) {
      pushText(match[3], [{ type: "underline" }]);
    } else if (match[4] !== undefined) {
      pushText(match[4], [{ type: "italic" }]);
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < line.length) {
    pushText(line.slice(lastIndex));
  }

  return nodes;
}

/**
 * Converts plain text (.txt) into a clean TipTap JSON document,
 * preserving paragraph breaks and intra-paragraph line breaks.
 */
export function plainTextToTipTap(rawText: string): TipTapDoc {
  const normalized = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!normalized) {
    return createEmptyTipTapDoc();
  }

  const blocks = normalized.split(/\n{2,}/);
  const content: TipTapNode[] = blocks.map((block) => {
    const lines = block.split("\n");
    const inlineNodes: TipTapNode[] = [];

    lines.forEach((line, idx) => {
      if (line.length > 0) {
        inlineNodes.push({ type: "text", text: line });
      }
      if (idx < lines.length - 1) {
        inlineNodes.push({ type: "hardBreak" });
      }
    });

    return inlineNodes.length > 0
      ? { type: "paragraph", content: inlineNodes }
      : { type: "paragraph" };
  });

  return {
    type: "doc",
    content: content.length > 0 ? content : [{ type: "paragraph" }],
  };
}

/**
 * Converts Markdown (.md) into structured TipTap JSON nodes:
 * H1-H3 headings, bulleted lists, numbered lists, and inline marks.
 */
export function markdownToTipTap(rawMarkdown: string): TipTapDoc {
  const normalized = rawMarkdown.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!normalized) {
    return createEmptyTipTapDoc();
  }

  const lines = normalized.split("\n");
  const content: TipTapNode[] = [];

  let bulletItems: TipTapNode[] = [];
  let orderedItems: TipTapNode[] = [];
  let paragraphLines: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    const joined = paragraphLines.join(" ").trim();
    paragraphLines = [];
    if (!joined) return;
    const inline = parseInlineMarkdown(joined);
    content.push(inline.length > 0 ? { type: "paragraph", content: inline } : { type: "paragraph" });
  };

  const flushBullets = () => {
    if (bulletItems.length === 0) return;
    content.push({ type: "bulletList", content: bulletItems });
    bulletItems = [];
  };

  const flushOrdered = () => {
    if (orderedItems.length === 0) return;
    content.push({ type: "orderedList", content: orderedItems });
    orderedItems = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushParagraph();
      flushBullets();
      flushOrdered();
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      flushParagraph();
      flushBullets();
      flushOrdered();
      const level = Math.min(3, headingMatch[1].length);
      const inline = parseInlineMarkdown(headingMatch[2].trim());
      content.push({
        type: "heading",
        attrs: { level },
        content: inline.length > 0 ? inline : [{ type: "text", text: headingMatch[2].trim() }],
      });
      continue;
    }

    const bulletMatch = /^[-*+]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      flushParagraph();
      flushOrdered();
      const inline = parseInlineMarkdown(bulletMatch[1].trim());
      bulletItems.push({
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: inline.length > 0 ? inline : [{ type: "text", text: bulletMatch[1].trim() }],
          },
        ],
      });
      continue;
    }

    const orderedMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (orderedMatch) {
      flushParagraph();
      flushBullets();
      const inline = parseInlineMarkdown(orderedMatch[1].trim());
      orderedItems.push({
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: inline.length > 0 ? inline : [{ type: "text", text: orderedMatch[1].trim() }],
          },
        ],
      });
      continue;
    }

    flushBullets();
    flushOrdered();
    paragraphLines.push(trimmed);
  }

  flushParagraph();
  flushBullets();
  flushOrdered();

  return {
    type: "doc",
    content: content.length > 0 ? content : [{ type: "paragraph" }],
  };
}

export function importedFileToTipTap(text: string, extension: ".txt" | ".md"): TipTapDoc {
  return extension === ".md" ? markdownToTipTap(text) : plainTextToTipTap(text);
}

export function extractPlainText(doc: TipTapDoc | null | undefined): string {
  if (!doc || !Array.isArray(doc.content)) return "";

  const parts: string[] = [];
  const walk = (nodes: TipTapNode[]) => {
    for (const node of nodes) {
      if (typeof node.text === "string") {
        parts.push(node.text);
      } else if (node.type === "hardBreak") {
        parts.push(" ");
      }
      if (Array.isArray(node.content)) {
        walk(node.content);
        if (
          node.type === "paragraph" ||
          node.type === "heading" ||
          node.type === "listItem"
        ) {
          parts.push(" ");
        }
      }
    }
  };

  walk(doc.content);
  return parts.join("").replace(/\s+/g, " ").trim();
}

export function extractPlainTextSnippet(
  doc: TipTapDoc | null | undefined,
  maxLength = 140
): string {
  const full = extractPlainText(doc);
  if (!full) return "Empty document";
  if (full.length <= maxLength) return full;
  return `${full.slice(0, maxLength - 1).trimEnd()}…`;
}

export function countWordsAndChars(doc: TipTapDoc | null | undefined): {
  words: number;
  characters: number;
} {
  const full = extractPlainText(doc);
  if (!full) return { words: 0, characters: 0 };
  const words = full.split(/\s+/).filter(Boolean).length;
  return { words, characters: full.length };
}
