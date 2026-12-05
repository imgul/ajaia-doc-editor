import { strToU8, zipSync } from "fflate";
import { PDFDocument, type PDFFont, StandardFonts, rgb } from "pdf-lib";
import type { TipTapDoc, TipTapNode } from "./types";

export const EXPORT_FORMATS = ["pdf", "docx", "md", "txt", "html"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export interface ExportDocumentMetadata {
  title: string;
  ownerName?: string;
  updatedAt?: string;
}

export interface ExportGeneratedFile {
  bytes: Uint8Array;
  mimeType: string;
  extension: ExportFormat;
  fileName: string;
}

interface InlineRun {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  hardBreak?: boolean;
}

type NormalizedBlock =
  | { kind: "heading"; level: 1 | 2 | 3; runs: InlineRun[] }
  | { kind: "paragraph"; runs: InlineRun[] }
  | { kind: "bulletItem"; runs: InlineRun[] }
  | { kind: "orderedItem"; index: number; runs: InlineRun[] }
  | { kind: "blockquote"; runs: InlineRun[] }
  | { kind: "hr" };

export function isValidExportFormat(
  value: string | null | undefined
): value is ExportFormat {
  return (
    typeof value === "string" &&
    (EXPORT_FORMATS as readonly string[]).includes(value)
  );
}

/**
 * Produces a clean, filesystem-safe ASCII filename slug with an RFC 5987 UTF-8 header value.
 */
export function buildExportFileName(
  title: string,
  extension: ExportFormat
): string {
  const cleaned = title
    .trim()
    .toLowerCase()
    .replace(/['’"]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  const stem = cleaned || "untitled-document";
  return `${stem}.${extension}`;
}

export function buildContentDispositionHeader(fileName: string): string {
  const safeAscii = fileName.replace(/[^a-zA-Z0-9._-]/g, "-");
  return `attachment; filename="${safeAscii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

function collectInlineRuns(nodes: TipTapNode[] | undefined): InlineRun[] {
  if (!Array.isArray(nodes)) return [];
  const runs: InlineRun[] = [];

  for (const node of nodes) {
    if (node.type === "hardBreak") {
      runs.push({
        text: "\n",
        bold: false,
        italic: false,
        underline: false,
        hardBreak: true,
      });
      continue;
    }

    if (typeof node.text === "string" && node.text.length > 0) {
      const marks = Array.isArray(node.marks) ? node.marks : [];
      runs.push({
        text: node.text,
        bold: marks.some((m) => m.type === "bold"),
        italic: marks.some((m) => m.type === "italic"),
        underline: marks.some((m) => m.type === "underline"),
      });
      continue;
    }

    if (Array.isArray(node.content)) {
      runs.push(...collectInlineRuns(node.content));
    }
  }

  return runs;
}

function normalizeTipTapBlocks(
  doc: TipTapDoc | null | undefined
): NormalizedBlock[] {
  if (!doc || !Array.isArray(doc.content)) return [];
  const blocks: NormalizedBlock[] = [];

  const visitBlock = (node: TipTapNode) => {
    switch (node.type) {
      case "heading": {
        const rawLevel = Number(node.attrs?.level ?? 1);
        const level: 1 | 2 | 3 =
          rawLevel === 2 ? 2 : rawLevel === 3 ? 3 : 1;
        blocks.push({
          kind: "heading",
          level,
          runs: collectInlineRuns(node.content),
        });
        break;
      }

      case "paragraph": {
        blocks.push({
          kind: "paragraph",
          runs: collectInlineRuns(node.content),
        });
        break;
      }

      case "bulletList": {
        for (const item of node.content ?? []) {
          if (item.type !== "listItem") continue;
          const itemRuns: InlineRun[] = [];
          (item.content ?? []).forEach((child, idx) => {
            if (idx > 0) {
              itemRuns.push({
                text: "\n",
                bold: false,
                italic: false,
                underline: false,
                hardBreak: true,
              });
            }
            itemRuns.push(...collectInlineRuns(child.content ?? [child]));
          });
          blocks.push({ kind: "bulletItem", runs: itemRuns });
        }
        break;
      }

      case "orderedList": {
        const startAttr = Number(node.attrs?.start ?? 1);
        let currentIndex = Number.isFinite(startAttr) && startAttr > 0 ? startAttr : 1;
        for (const item of node.content ?? []) {
          if (item.type !== "listItem") continue;
          const itemRuns: InlineRun[] = [];
          (item.content ?? []).forEach((child, idx) => {
            if (idx > 0) {
              itemRuns.push({
                text: "\n",
                bold: false,
                italic: false,
                underline: false,
                hardBreak: true,
              });
            }
            itemRuns.push(...collectInlineRuns(child.content ?? [child]));
          });
          blocks.push({
            kind: "orderedItem",
            index: currentIndex,
            runs: itemRuns,
          });
          currentIndex += 1;
        }
        break;
      }

      case "blockquote": {
        const quoteRuns: InlineRun[] = [];
        (node.content ?? []).forEach((child, idx) => {
          if (idx > 0) {
            quoteRuns.push({
              text: "\n",
              bold: false,
              italic: false,
              underline: false,
              hardBreak: true,
            });
          }
          quoteRuns.push(...collectInlineRuns(child.content ?? [child]));
        });
        blocks.push({ kind: "blockquote", runs: quoteRuns });
        break;
      }

      case "horizontalRule": {
        blocks.push({ kind: "hr" });
        break;
      }

      default: {
        if (Array.isArray(node.content)) {
          for (const child of node.content) {
            visitBlock(child);
          }
        }
        break;
      }
    }
  };

  for (const node of doc.content) {
    visitBlock(node);
  }

  return blocks;
}

function runsToPlainString(runs: InlineRun[]): string {
  return runs.map((r) => (r.hardBreak ? "\n" : r.text)).join("");
}

function formatIsoDateShort(iso?: string): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

/* ============================================================================
 * 1. Markdown (.md) Exporter
 * ========================================================================== */

function serializeRunsToMarkdown(runs: InlineRun[]): string {
  return runs
    .map((run) => {
      if (run.hardBreak) return "  \n";
      const raw = run.text;
      if (!raw.trim()) return raw;

      // Preserve leading/trailing whitespace outside formatting delimiters
      const leading = /^\s*/.exec(raw)?.[0] ?? "";
      const trailing = /\s*$/.exec(raw)?.[0] ?? "";
      let core = raw.slice(leading.length, raw.length - trailing.length);

      if (run.underline) core = `__${core}__`;
      if (run.italic) core = `*${core}*`;
      if (run.bold) core = `**${core}**`;

      return `${leading}${core}${trailing}`;
    })
    .join("");
}

export function exportTipTapToMarkdown(
  doc: TipTapDoc | null | undefined,
  meta: ExportDocumentMetadata
): string {
  const blocks = normalizeTipTapBlocks(doc);
  const lines: string[] = [];
  const cleanTitle = meta.title.trim() || "Untitled Document";

  const firstHeadingText =
    blocks[0]?.kind === "heading" && blocks[0].level === 1
      ? runsToPlainString(blocks[0].runs).trim()
      : null;

  if (
    !firstHeadingText ||
    firstHeadingText.toLowerCase() !== cleanTitle.toLowerCase()
  ) {
    lines.push(`# ${cleanTitle}`, "");
  }

  blocks.forEach((block, i) => {
    const prev = i > 0 ? blocks[i - 1] : null;

    switch (block.kind) {
      case "heading": {
        if (lines.length > 0 && lines[lines.length - 1] !== "") lines.push("");
        const hashes = "#".repeat(block.level);
        const text = runsToPlainString(block.runs).replace(/\s+/g, " ").trim();
        if (text) {
          lines.push(`${hashes} ${text}`, "");
        }
        break;
      }

      case "paragraph": {
        if (
          prev &&
          (prev.kind === "bulletItem" || prev.kind === "orderedItem") &&
          lines[lines.length - 1] !== ""
        ) {
          lines.push("");
        }
        const text = serializeRunsToMarkdown(block.runs).trim();
        lines.push(text, "");
        break;
      }

      case "bulletItem": {
        const text = serializeRunsToMarkdown(block.runs)
          .replace(/\n/g, " ")
          .trim();
        lines.push(`- ${text}`);
        break;
      }

      case "orderedItem": {
        const text = serializeRunsToMarkdown(block.runs)
          .replace(/\n/g, " ")
          .trim();
        lines.push(`${block.index}. ${text}`);
        break;
      }

      case "blockquote": {
        if (lines.length > 0 && lines[lines.length - 1] !== "") lines.push("");
        const text = serializeRunsToMarkdown(block.runs)
          .split("\n")
          .map((l) => `> ${l.trim()}`)
          .join("\n");
        lines.push(text, "");
        break;
      }

      case "hr": {
        if (lines.length > 0 && lines[lines.length - 1] !== "") lines.push("");
        lines.push("---", "");
        break;
      }
    }
  });

  return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

/* ============================================================================
 * 2. Plain Text (.txt) Exporter
 * ========================================================================== */

export function exportTipTapToPlainText(
  doc: TipTapDoc | null | undefined,
  meta: ExportDocumentMetadata
): string {
  const blocks = normalizeTipTapBlocks(doc);
  const cleanTitle = meta.title.trim() || "Untitled Document";
  const divider = "=".repeat(Math.min(72, Math.max(16, cleanTitle.length)));
  const sections: string[] = [`${cleanTitle}\n${divider}`];

  const listAccumulator: string[] = [];
  const flushList = () => {
    if (listAccumulator.length > 0) {
      sections.push(listAccumulator.join("\n"));
      listAccumulator.length = 0;
    }
  };

  for (const block of blocks) {
    if (block.kind === "bulletItem") {
      const text = runsToPlainString(block.runs).replace(/\s*\n\s*/g, " ").trim();
      listAccumulator.push(`  • ${text}`);
      continue;
    }

    if (block.kind === "orderedItem") {
      const text = runsToPlainString(block.runs).replace(/\s*\n\s*/g, " ").trim();
      listAccumulator.push(`  ${block.index}. ${text}`);
      continue;
    }

    flushList();

    switch (block.kind) {
      case "heading": {
        const text = runsToPlainString(block.runs).replace(/\s+/g, " ").trim();
        if (text) {
          sections.push(
            block.level === 1
              ? `${text}\n${"-".repeat(Math.min(60, text.length))}`
              : text
          );
        }
        break;
      }

      case "paragraph": {
        const text = runsToPlainString(block.runs).trim();
        if (text) sections.push(text);
        break;
      }

      case "blockquote": {
        const text = runsToPlainString(block.runs)
          .split("\n")
          .map((line) => `  | ${line.trim()}`)
          .join("\n");
        if (text.trim()) sections.push(text);
        break;
      }

      case "hr": {
        sections.push("-".repeat(40));
        break;
      }
    }
  }

  flushList();
  return `${sections.join("\n\n").trim()}\n`;
}

/* ============================================================================
 * 3. Standalone Styled HTML (.html) Exporter
 * ========================================================================== */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function runsToHtml(runs: InlineRun[]): string {
  return runs
    .map((run) => {
      if (run.hardBreak) return "<br />";
      let html = escapeHtml(run.text);
      if (!html) return "";
      if (run.underline) html = `<u>${html}</u>`;
      if (run.italic) html = `<em>${html}</em>`;
      if (run.bold) html = `<strong>${html}</strong>`;
      return html;
    })
    .join("");
}

export function exportTipTapToHtml(
  doc: TipTapDoc | null | undefined,
  meta: ExportDocumentMetadata
): string {
  const blocks = normalizeTipTapBlocks(doc);
  const cleanTitle = meta.title.trim() || "Untitled Document";
  const dateLabel = formatIsoDateShort(meta.updatedAt);
  const metaParts = ["Ajaia Docs", meta.ownerName, dateLabel].filter(Boolean);

  const bodyParts: string[] = [];
  let activeListTag: "ul" | "ol" | null = null;

  const closeActiveList = () => {
    if (activeListTag) {
      bodyParts.push(`</${activeListTag}>`);
      activeListTag = null;
    }
  };

  for (const block of blocks) {
    if (block.kind === "bulletItem") {
      if (activeListTag !== "ul") {
        closeActiveList();
        bodyParts.push("<ul>");
        activeListTag = "ul";
      }
      bodyParts.push(`  <li>${runsToHtml(block.runs)}</li>`);
      continue;
    }

    if (block.kind === "orderedItem") {
      if (activeListTag !== "ol") {
        closeActiveList();
        bodyParts.push("<ol>");
        activeListTag = "ol";
      }
      bodyParts.push(`  <li>${runsToHtml(block.runs)}</li>`);
      continue;
    }

    closeActiveList();

    switch (block.kind) {
      case "heading": {
        const tag = `h${block.level}`;
        bodyParts.push(`<${tag}>${runsToHtml(block.runs)}</${tag}>`);
        break;
      }
      case "paragraph": {
        const inner = runsToHtml(block.runs);
        bodyParts.push(`<p>${inner || "&nbsp;"}</p>`);
        break;
      }
      case "blockquote": {
        bodyParts.push(`<blockquote>${runsToHtml(block.runs)}</blockquote>`);
        break;
      }
      case "hr": {
        bodyParts.push("<hr />");
        break;
      }
    }
  }
  closeActiveList();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(cleanTitle)}</title>
  <style>
    :root { color-scheme: light; }
    body {
      margin: 0;
      padding: 3.5rem 1.5rem;
      background: #fafafa;
      color: #171717;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      line-height: 1.7;
      -webkit-font-smoothing: antialiased;
    }
    main {
      max-width: 46rem;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e4e4e7;
      border-radius: 12px;
      padding: 3rem 3.5rem;
    }
    header {
      border-bottom: 1px solid #e4e4e7;
      padding-bottom: 1.25rem;
      margin-bottom: 2rem;
    }
    header .doc-title {
      margin: 0;
      font-size: 2rem;
      font-weight: 600;
      letter-spacing: -0.025em;
      line-height: 1.2;
    }
    header .doc-meta {
      margin: 0.5rem 0 0;
      font-size: 0.8125rem;
      color: #737373;
    }
    h1 { font-size: 1.625rem; font-weight: 600; letter-spacing: -0.022em; margin: 2rem 0 0.75rem; line-height: 1.25; }
    h2 { font-size: 1.3125rem; font-weight: 600; letter-spacing: -0.018em; margin: 1.75rem 0 0.5rem; line-height: 1.32; }
    h3 { font-size: 1.09375rem; font-weight: 600; letter-spacing: -0.012em; margin: 1.4rem 0 0.4rem; line-height: 1.4; }
    p { margin: 0 0 0.9rem; color: #262626; }
    ul, ol { margin: 0 0 1rem; padding-left: 1.5rem; color: #262626; }
    li { margin: 0.25rem 0; }
    u { text-underline-offset: 3px; }
    blockquote {
      margin: 1rem 0;
      padding-left: 1rem;
      border-left: 2px solid #d4d4d8;
      color: #525252;
    }
    hr { border: 0; border-top: 1px solid #e4e4e7; margin: 1.75rem 0; }
    @media print {
      body { background: #fff; padding: 0; }
      main { border: 0; padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <main>
    <header>
      <h1 class="doc-title">${escapeHtml(cleanTitle)}</h1>
      <p class="doc-meta">${escapeHtml(metaParts.join(" · "))}</p>
    </header>
    ${bodyParts.join("\n    ")}
  </main>
</body>
</html>
`;
}

/* ============================================================================
 * 4. OpenXML Word (.docx) Exporter
 * ========================================================================== */

function stripInvalidXmlChars(value: string): string {
  let clean = "";
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    const isAllowedControl = code === 0x09 || code === 0x0a || code === 0x0d;
    const isPrintableBmp =
      (code >= 0x20 && code <= 0xd7ff) || (code >= 0xe000 && code <= 0xfffd);
    const isSurrogate = code >= 0xd800 && code <= 0xdfff;
    if (isAllowedControl || isPrintableBmp || isSurrogate) {
      clean += value[i];
    }
  }
  return clean;
}

function escapeXml(value: string): string {
  // Strip invalid XML 1.0 control/non-character code units (except \t, \n, \r)
  return stripInvalidXmlChars(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function runsToWordXml(runs: InlineRun[]): string {
  if (runs.length === 0) return "";
  return runs
    .map((run) => {
      if (run.hardBreak) {
        return "<w:r><w:br/></w:r>";
      }
      const rPrParts: string[] = [];
      if (run.bold) rPrParts.push("<w:b/>");
      if (run.italic) rPrParts.push("<w:i/>");
      if (run.underline) rPrParts.push('<w:u w:val="single"/>');
      const rPr = rPrParts.length > 0 ? `<w:rPr>${rPrParts.join("")}</w:rPr>` : "";
      return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(run.text)}</w:t></w:r>`;
    })
    .join("");
}

export function exportTipTapToDocxBytes(
  doc: TipTapDoc | null | undefined,
  meta: ExportDocumentMetadata
): Uint8Array {
  const blocks = normalizeTipTapBlocks(doc);
  const cleanTitle = meta.title.trim() || "Untitled Document";
  const dateLabel = formatIsoDateShort(meta.updatedAt);
  const subtitle = ["Ajaia Docs", meta.ownerName, dateLabel]
    .filter(Boolean)
    .join(" · ");

  const paragraphsXml: string[] = [
    `<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t xml:space="preserve">${escapeXml(cleanTitle)}</w:t></w:r></w:p>`,
    `<w:p><w:pPr><w:pStyle w:val="Subtitle"/></w:pPr><w:r><w:t xml:space="preserve">${escapeXml(subtitle)}</w:t></w:r></w:p>`,
  ];

  for (const block of blocks) {
    switch (block.kind) {
      case "heading": {
        const styleId = `Heading${block.level}`;
        paragraphsXml.push(
          `<w:p><w:pPr><w:pStyle w:val="${styleId}"/></w:pPr>${runsToWordXml(block.runs)}</w:p>`
        );
        break;
      }

      case "paragraph": {
        paragraphsXml.push(`<w:p>${runsToWordXml(block.runs)}</w:p>`);
        break;
      }

      case "bulletItem": {
        paragraphsXml.push(
          `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>${runsToWordXml(block.runs)}</w:p>`
        );
        break;
      }

      case "orderedItem": {
        paragraphsXml.push(
          `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr>${runsToWordXml(block.runs)}</w:p>`
        );
        break;
      }

      case "blockquote": {
        paragraphsXml.push(
          `<w:p><w:pPr><w:pStyle w:val="Quote"/></w:pPr>${runsToWordXml(block.runs)}</w:p>`
        );
        break;
      }

      case "hr": {
        paragraphsXml.push(
          `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="E4E4E7"/></w:pBdr></w:pPr></w:p>`
        );
        break;
      }
    }
  }

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:color w:val="171717"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="140" w:line="300" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/>
    <w:pPr><w:spacing w:before="0" w:after="80"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="171717"/><w:sz w:val="44"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Subtitle">
    <w:name w:val="Subtitle"/>
    <w:pPr>
      <w:pBdr><w:bottom w:val="single" w:sz="6" w:space="8" w:color="E4E4E7"/></w:pBdr>
      <w:spacing w:after="280"/>
    </w:pPr>
    <w:rPr><w:color w:val="737373"/><w:sz w:val="18"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:pPr><w:keepNext/><w:spacing w:before="280" w:after="100"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="171717"/><w:sz w:val="32"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:pPr><w:keepNext/><w:spacing w:before="220" w:after="80"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="171717"/><w:sz w:val="26"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:pPr><w:keepNext/><w:spacing w:before="180" w:after="60"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="171717"/><w:sz w:val="23"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="ListParagraph">
    <w:name w:val="List Paragraph"/>
    <w:pPr><w:ind w:left="540" w:hanging="280"/><w:spacing w:after="80"/></w:pPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Quote">
    <w:name w:val="Quote"/>
    <w:pPr>
      <w:pBdr><w:left w:val="single" w:sz="12" w:space="10" w:color="D4D4D8"/></w:pBdr>
      <w:ind w:left="360"/>
      <w:spacing w:before="120" w:after="160"/>
    </w:pPr>
    <w:rPr><w:i/><w:color w:val="525252"/></w:rPr>
  </w:style>
</w:styles>`;

  const numberingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="0">
    <w:lvl w:ilvl="0">
      <w:start w:val="1"/>
      <w:numFmt w:val="bullet"/>
      <w:lvlText w:val="•"/>
      <w:lvlJc w:val="left"/>
    </w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0">
      <w:start w:val="1"/>
      <w:numFmt w:val="decimal"/>
      <w:lvlText w:val="%1."/>
      <w:lvlJc w:val="left"/>
    </w:lvl>
  </w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
  <w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphsXml.join("\n    ")}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  return zipSync({
    "[Content_Types].xml": strToU8(contentTypesXml),
    "_rels/.rels": strToU8(rootRelsXml),
    "word/_rels/document.xml.rels": strToU8(docRelsXml),
    "word/styles.xml": strToU8(stylesXml),
    "word/numbering.xml": strToU8(numberingXml),
    "word/document.xml": strToU8(documentXml),
  });
}

/* ============================================================================
 * 5. Vector Typeset PDF (.pdf) Exporter
 * ========================================================================== */

const UNICODE_ASCII_FALLBACKS: Record<string, string> = {
  "\u00A0": " ",
  "→": "->",
  "←": "<-",
  "↔": "<->",
  "⇒": "=>",
  "≥": ">=",
  "≤": "<=",
  "≠": "!=",
  "≈": "~=",
  "✓": "[x]",
  "✔": "[x]",
  "✗": "[ ]",
  "✘": "[ ]",
  "⌘": "Cmd+",
  "⌥": "Alt+",
  "⇧": "Shift+",
};

function sanitizeTextForPdfFont(input: string, font: PDFFont): string {
  if (!input) return "";
  let mapped = "";
  for (const ch of input) {
    const replacement = UNICODE_ASCII_FALLBACKS[ch];
    const candidate = replacement !== undefined ? replacement : ch;
    try {
      font.encodeText(candidate);
      mapped += candidate;
    } catch {
      // Fallback for unencodable emoji/CJK characters in Standard 14 WinAnsi fonts
      mapped += "?";
    }
  }
  return mapped;
}

interface PdfStyledSegment {
  text: string;
  font: PDFFont;
  underline: boolean;
  width: number;
}

interface PdfFontPack {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
}

function selectPdfFont(
  pack: PdfFontPack,
  bold: boolean,
  italic: boolean
): PDFFont {
  if (bold && italic) return pack.boldItalic;
  if (bold) return pack.bold;
  if (italic) return pack.italic;
  return pack.regular;
}

function wrapRunsIntoLines(
  runs: InlineRun[],
  fontPack: PdfFontPack,
  fontSize: number,
  maxWidth: number,
  forceBold = false,
  forceItalic = false
): PdfStyledSegment[][] {
  const lines: PdfStyledSegment[][] = [[]];

  const pushWrappedToken = (
    rawToken: string,
    font: PDFFont,
    underline: boolean
  ) => {
    const safeToken = sanitizeTextForPdfFont(rawToken, font);
    if (!safeToken) return;

    const currentLine = lines[lines.length - 1];
    const currentLineWidth = currentLine.reduce((sum, s) => sum + s.width, 0);
    const isWhitespace = /^\s+$/.test(safeToken);

    // Drop leading whitespace at the start of a wrapped line
    if (isWhitespace && currentLine.length === 0) {
      return;
    }

    const tokenWidth = font.widthOfTextAtSize(safeToken, fontSize);

    if (currentLineWidth + tokenWidth <= maxWidth) {
      currentLine.push({
        text: safeToken,
        font,
        underline,
        width: tokenWidth,
      });
      return;
    }

    // Start a new line if the current line already has content
    if (currentLine.length > 0) {
      lines.push([]);
      if (isWhitespace) return;
    }

    // If single token fits on a fresh line, place it directly
    if (tokenWidth <= maxWidth) {
      lines[lines.length - 1].push({
        text: safeToken,
        font,
        underline,
        width: tokenWidth,
      });
      return;
    }

    // Break an extra-long unbroken token (e.g., long URL) across lines character-by-character
    let chunk = "";
    let chunkWidth = 0;
    for (const ch of safeToken) {
      const chWidth = font.widthOfTextAtSize(ch, fontSize);
      if (chunkWidth + chWidth > maxWidth && chunk.length > 0) {
        lines[lines.length - 1].push({
          text: chunk,
          font,
          underline,
          width: chunkWidth,
        });
        lines.push([]);
        chunk = ch;
        chunkWidth = chWidth;
      } else {
        chunk += ch;
        chunkWidth += chWidth;
      }
    }
    if (chunk.length > 0) {
      lines[lines.length - 1].push({
        text: chunk,
        font,
        underline,
        width: chunkWidth,
      });
    }
  };

  for (const run of runs) {
    if (run.hardBreak) {
      lines.push([]);
      continue;
    }

    const font = selectPdfFont(
      fontPack,
      forceBold || run.bold,
      forceItalic || run.italic
    );

    const parts = run.text.split("\n");
    parts.forEach((part, partIdx) => {
      if (partIdx > 0) {
        lines.push([]);
      }
      const tokens = part.match(/(\S+|\s+)/g) ?? [];
      for (const tok of tokens) {
        pushWrappedToken(tok, font, run.underline);
      }
    });
  }

  // Trim trailing whitespace segment on each line
  for (const line of lines) {
    while (line.length > 0 && /^\s+$/.test(line[line.length - 1].text)) {
      line.pop();
    }
  }

  return lines;
}

export async function exportTipTapToPdfBytes(
  doc: TipTapDoc | null | undefined,
  meta: ExportDocumentMetadata
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const cleanTitle = meta.title.trim() || "Untitled Document";

  pdfDoc.setTitle(cleanTitle);
  if (meta.ownerName) {
    pdfDoc.setAuthor(meta.ownerName);
  }
  pdfDoc.setCreator("Ajaia Docs");
  pdfDoc.setProducer("Ajaia Docs Export Engine");

  const [regular, bold, italic, boldItalic] = await Promise.all([
    pdfDoc.embedFont(StandardFonts.Helvetica),
    pdfDoc.embedFont(StandardFonts.HelveticaBold),
    pdfDoc.embedFont(StandardFonts.HelveticaOblique),
    pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique),
  ]);
  const fontPack: PdfFontPack = { regular, bold, italic, boldItalic };

  const PAGE_WIDTH = 612; // US Letter 8.5in
  const PAGE_HEIGHT = 792; // US Letter 11in
  const MARGIN_X = 56;
  const TOP_Y = PAGE_HEIGHT - 58;
  const BOTTOM_Y = 58;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

  const COLOR_INK = rgb(0.09, 0.09, 0.09); // #171717
  const COLOR_BODY = rgb(0.15, 0.15, 0.16); // #262626
  const COLOR_MUTED = rgb(0.45, 0.45, 0.47); // #737373
  const COLOR_RULE = rgb(0.89, 0.89, 0.91); // #e4e4e7
  const COLOR_QUOTE_BAR = rgb(0.82, 0.82, 0.85); // #d4d4d8

  let currentPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursorY = TOP_Y;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < BOTTOM_Y) {
      currentPage = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      cursorY = TOP_Y;
    }
  };

  const drawWrappedLines = (
    lines: PdfStyledSegment[][],
    options: {
      x: number;
      fontSize: number;
      lineHeight: number;
      color: ReturnType<typeof rgb>;
      quoteBarX?: number;
    }
  ) => {
    for (const line of lines) {
      ensureSpace(options.lineHeight);
      const baselineY = cursorY - options.fontSize;

      if (options.quoteBarX !== undefined) {
        currentPage.drawLine({
          start: { x: options.quoteBarX, y: cursorY + 2 },
          end: { x: options.quoteBarX, y: cursorY - options.lineHeight + 3 },
          thickness: 2,
          color: COLOR_QUOTE_BAR,
        });
      }

      let cursorX = options.x;
      for (const seg of line) {
        currentPage.drawText(seg.text, {
          x: cursorX,
          y: baselineY,
          size: options.fontSize,
          font: seg.font,
          color: options.color,
        });

        if (seg.underline && seg.text.trim().length > 0) {
          currentPage.drawLine({
            start: { x: cursorX, y: baselineY - 1.8 },
            end: { x: cursorX + seg.width, y: baselineY - 1.8 },
            thickness: 0.65,
            color: options.color,
          });
        }

        cursorX += seg.width;
      }

      cursorY -= options.lineHeight;
    }
  };

  // Document Title Header Block on Page 1
  const titleLines = wrapRunsIntoLines(
    [{ text: cleanTitle, bold: true, italic: false, underline: false }],
    fontPack,
    21,
    CONTENT_WIDTH,
    true,
    false
  );
  drawWrappedLines(titleLines, {
    x: MARGIN_X,
    fontSize: 21,
    lineHeight: 27,
    color: COLOR_INK,
  });

  const dateLabel = formatIsoDateShort(meta.updatedAt);
  const subtitleText = ["Ajaia Docs", meta.ownerName, dateLabel]
    .filter(Boolean)
    .join("  ·  ");
  const safeSubtitle = sanitizeTextForPdfFont(subtitleText, regular);

  cursorY -= 4;
  ensureSpace(22);
  currentPage.drawText(safeSubtitle, {
    x: MARGIN_X,
    y: cursorY - 9,
    size: 9,
    font: regular,
    color: COLOR_MUTED,
  });
  cursorY -= 18;

  currentPage.drawLine({
    start: { x: MARGIN_X, y: cursorY },
    end: { x: PAGE_WIDTH - MARGIN_X, y: cursorY },
    thickness: 0.6,
    color: COLOR_RULE,
  });
  cursorY -= 18;

  // Render Normalized Document Blocks
  const blocks = normalizeTipTapBlocks(doc);

  blocks.forEach((block, index) => {
    // Skip duplicate leading H1 if identical to document title
    if (
      index === 0 &&
      block.kind === "heading" &&
      block.level === 1 &&
      runsToPlainString(block.runs).trim().toLowerCase() ===
        cleanTitle.toLowerCase()
    ) {
      return;
    }

    switch (block.kind) {
      case "heading": {
        const fontSize =
          block.level === 1 ? 16 : block.level === 2 ? 13.5 : 11.5;
        const lineHeight =
          block.level === 1 ? 22 : block.level === 2 ? 19 : 16.5;
        const spaceBefore = block.level === 1 ? 14 : 10;

        if (cursorY < TOP_Y - 10) {
          cursorY -= spaceBefore;
        }
        // Widow/orphan protection: keep heading attached to following prose
        ensureSpace(lineHeight + 28);

        const lines = wrapRunsIntoLines(
          block.runs,
          fontPack,
          fontSize,
          CONTENT_WIDTH,
          true,
          false
        );
        drawWrappedLines(lines, {
          x: MARGIN_X,
          fontSize,
          lineHeight,
          color: COLOR_INK,
        });
        cursorY -= 4;
        break;
      }

      case "paragraph": {
        if (block.runs.length === 0) {
          cursorY -= 10;
          break;
        }
        const lines = wrapRunsIntoLines(
          block.runs,
          fontPack,
          10.5,
          CONTENT_WIDTH
        );
        drawWrappedLines(lines, {
          x: MARGIN_X,
          fontSize: 10.5,
          lineHeight: 16.5,
          color: COLOR_BODY,
        });
        cursorY -= 7;
        break;
      }

      case "bulletItem": {
        const indent = 16;
        const lines = wrapRunsIntoLines(
          block.runs,
          fontPack,
          10.5,
          CONTENT_WIDTH - indent
        );
        ensureSpace(16.5);
        const bulletChar = sanitizeTextForPdfFont("•", bold);
        currentPage.drawText(bulletChar, {
          x: MARGIN_X + 4,
          y: cursorY - 10.5,
          size: 10.5,
          font: bold,
          color: COLOR_INK,
        });
        drawWrappedLines(lines, {
          x: MARGIN_X + indent,
          fontSize: 10.5,
          lineHeight: 16.2,
          color: COLOR_BODY,
        });
        cursorY -= 3;
        break;
      }

      case "orderedItem": {
        const indent = 20;
        const lines = wrapRunsIntoLines(
          block.runs,
          fontPack,
          10.5,
          CONTENT_WIDTH - indent
        );
        ensureSpace(16.5);
        const marker = `${block.index}.`;
        currentPage.drawText(marker, {
          x: MARGIN_X + 2,
          y: cursorY - 10.5,
          size: 10,
          font: regular,
          color: COLOR_MUTED,
        });
        drawWrappedLines(lines, {
          x: MARGIN_X + indent,
          fontSize: 10.5,
          lineHeight: 16.2,
          color: COLOR_BODY,
        });
        cursorY -= 3;
        break;
      }

      case "blockquote": {
        const indent = 14;
        const lines = wrapRunsIntoLines(
          block.runs,
          fontPack,
          10.5,
          CONTENT_WIDTH - indent,
          false,
          true
        );
        drawWrappedLines(lines, {
          x: MARGIN_X + indent,
          fontSize: 10.5,
          lineHeight: 16.2,
          color: COLOR_MUTED,
          quoteBarX: MARGIN_X + 3,
        });
        cursorY -= 7;
        break;
      }

      case "hr": {
        ensureSpace(18);
        cursorY -= 6;
        currentPage.drawLine({
          start: { x: MARGIN_X, y: cursorY },
          end: { x: PAGE_WIDTH - MARGIN_X, y: cursorY },
          thickness: 0.6,
          color: COLOR_RULE,
        });
        cursorY -= 12;
        break;
      }
    }
  });

  // Add subtle editorial page numbers across all pages
  const pages = pdfDoc.getPages();
  const totalPages = pages.length;
  const footerTitle = sanitizeTextForPdfFont(
    cleanTitle.length > 56 ? `${cleanTitle.slice(0, 55).trimEnd()}...` : cleanTitle,
    regular
  );

  pages.forEach((page, idx) => {
    const pageLabel = `Page ${idx + 1} of ${totalPages}`;
    const labelWidth = regular.widthOfTextAtSize(pageLabel, 8.5);
    const footerY = 32;

    page.drawText(footerTitle, {
      x: MARGIN_X,
      y: footerY,
      size: 8.5,
      font: regular,
      color: COLOR_MUTED,
    });

    page.drawText(pageLabel, {
      x: PAGE_WIDTH - MARGIN_X - labelWidth,
      y: footerY,
      size: 8.5,
      font: regular,
      color: COLOR_MUTED,
    });
  });

  return pdfDoc.save();
}

/* ============================================================================
 * Unified Dispatcher
 * ========================================================================== */

export async function generateDocumentExport(
  format: ExportFormat,
  doc: TipTapDoc | null | undefined,
  meta: ExportDocumentMetadata
): Promise<ExportGeneratedFile> {
  const fileName = buildExportFileName(meta.title, format);

  switch (format) {
    case "pdf": {
      const bytes = await exportTipTapToPdfBytes(doc, meta);
      return {
        bytes,
        mimeType: "application/pdf",
        extension: "pdf",
        fileName,
      };
    }

    case "docx": {
      const bytes = exportTipTapToDocxBytes(doc, meta);
      return {
        bytes,
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        extension: "docx",
        fileName,
      };
    }

    case "md": {
      const md = exportTipTapToMarkdown(doc, meta);
      return {
        bytes: new TextEncoder().encode(md),
        mimeType: "text/markdown; charset=utf-8",
        extension: "md",
        fileName,
      };
    }

    case "txt": {
      const txt = exportTipTapToPlainText(doc, meta);
      return {
        bytes: new TextEncoder().encode(txt),
        mimeType: "text/plain; charset=utf-8",
        extension: "txt",
        fileName,
      };
    }

    case "html": {
      const html = exportTipTapToHtml(doc, meta);
      return {
        bytes: new TextEncoder().encode(html),
        mimeType: "text/html; charset=utf-8",
        extension: "html",
        fileName,
      };
    }
  }
}
