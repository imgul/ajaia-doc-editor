import type { TipTapDoc, TipTapNode } from "./types";

export interface TocHeadingItem {
  /** 0-based index among H1–H3 headings in document order */
  index: number;
  level: 1 | 2 | 3;
  text: string;
}

function collectNodeText(node: TipTapNode): string {
  let out = "";
  if (typeof node.text === "string") {
    out += node.text;
  }
  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      out += collectNodeText(child);
    }
  }
  return out;
}

/**
 * Extracts H1, H2, and H3 headings in document order from a structured TipTap JSON document.
 * Empty headings are skipped so the outline stays clean while typing.
 */
export function extractHeadingsFromTipTap(
  doc: TipTapDoc | null | undefined
): TocHeadingItem[] {
  if (!doc || !Array.isArray(doc.content)) return [];

  const items: TocHeadingItem[] = [];
  let headingDomIndex = 0;

  function walk(nodes: TipTapNode[]) {
    for (const node of nodes) {
      if (node.type === "heading") {
        const rawLevel = Number(node.attrs?.level ?? 1);
        if (rawLevel === 1 || rawLevel === 2 || rawLevel === 3) {
          const currentIndex = headingDomIndex;
          headingDomIndex += 1;
          const cleanText = collectNodeText(node).replace(/\s+/g, " ").trim();
          if (cleanText.length > 0) {
            items.push({
              index: currentIndex,
              level: rawLevel,
              text: cleanText,
            });
          }
        }
      } else if (Array.isArray(node.content)) {
        walk(node.content);
      }
    }
  }

  walk(doc.content);
  return items;
}
