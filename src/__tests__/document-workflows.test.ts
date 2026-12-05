import { unzipSync, strFromU8 } from "fflate";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";
import { assertSameOrigin, handleApiError } from "@/lib/api-helpers";
import {
  createSessionToken,
  verifyPassword,
  verifyPasswordTimingSafe,
  verifySessionToken,
} from "@/lib/auth";
import {
  formatCollaboratorCursorLabel,
  resolveCollaboratorTheme,
} from "@/lib/collab-colors";
import {
  buildExportFileName,
  generateDocumentExport,
  isValidExportFormat,
} from "@/lib/document-export";
import {
  countWordsAndChars,
  importedFileToTipTap,
  markdownToTipTap,
} from "@/lib/markdown-to-tiptap";
import {
  enforceRateLimit,
  RateLimitError,
  resetRateLimitsForTesting,
} from "@/lib/rate-limit";
import { DEMO_PASSWORD, SEEDED_USERS } from "@/lib/seed-data";
import { InMemoryDocumentStore } from "@/lib/store/memory-store";
import type { StoreError } from "@/lib/store/types";
import { extractHeadingsFromTipTap } from "@/lib/toc";
import type { TipTapNode } from "@/lib/types";
import {
  deriveTitleFromFileName,
  MAX_TIPTAP_DEPTH,
  MAX_UPLOAD_BYTES,
  validateDocumentTitle,
  validateTipTapContent,
  validateUploadFile,
} from "@/lib/validation";

describe("Ajaia Docs — Core Document, Upload, Auth & Sharing Workflows", () => {
  const alex = SEEDED_USERS[0]; // Product Lead
  const sam = SEEDED_USERS[1]; // Design Engineer
  const omar = SEEDED_USERS[3]; // Security Reviewer (starts without shares)

  describe("1. Document creation, rich-text persistence, and validation", () => {
    it("creates, renames, formats, and reopens a structured TipTap document intact", async () => {
      const store = new InMemoryDocumentStore();

      const created = await store.createDocument({
        ownerId: alex.id,
        title: "  Sprint Planning Notes  ",
      });

      expect(created.title).toBe("Sprint Planning Notes");
      expect(created.isOwner).toBe(true);
      expect(created.accessRole).toBe("owner");

      const richContent = {
        type: "doc" as const,
        content: [
          {
            type: "heading",
            attrs: { level: 1 },
            content: [{ type: "text", text: "Q1 Roadmap" }],
          },
          {
            type: "paragraph",
            content: [
              { type: "text", marks: [{ type: "bold" }], text: "Goal:" },
              { type: "text", text: " Ship a " },
              {
                type: "text",
                marks: [{ type: "italic" }, { type: "underline" }],
                text: "reliable collaborative editor",
              },
            ],
          },
          {
            type: "bulletList",
            content: [
              {
                type: "listItem",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "Structured JSON storage" }],
                  },
                ],
              },
            ],
          },
        ],
      };

      await store.updateDocument({
        actorUserId: alex.id,
        documentId: created.id,
        title: "Q1 Product Roadmap",
        content: richContent,
      });

      const reopened = await store.getDocumentForUser(created.id, alex.id);
      expect(reopened.title).toBe("Q1 Product Roadmap");
      expect(reopened.content).toEqual(richContent);
      expect(reopened.snippet).toContain("Q1 Roadmap");
    });

    it("rejects empty titles and malformed TipTap payloads with 400 validation errors", async () => {
      const store = new InMemoryDocumentStore();

      expect(validateDocumentTitle("    ").ok).toBe(false);

      await expect(
        store.createDocument({
          ownerId: alex.id,
          title: "   ",
        })
      ).rejects.toMatchObject({ status: 400 });

      const doc = await store.createDocument({
        ownerId: alex.id,
        title: "Valid Doc",
      });

      await expect(
        store.updateDocument({
          actorUserId: alex.id,
          documentId: doc.id,
          // @ts-expect-error intentionally testing invalid runtime payload
          content: { type: "invalid_root" },
        })
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  describe("2. Sharing model & role-based access control (Owner vs Editor vs Viewer)", () => {
    it("enforces visibility, edit vs view permissions, owner-only sharing, and revocation", async () => {
      const store = new InMemoryDocumentStore();

      const doc = await store.createDocument({
        ownerId: alex.id,
        title: "Confidential Design Doc",
      });

      // Unshared user (Omar) cannot view or list the document
      await expect(
        store.getDocumentForUser(doc.id, omar.id)
      ).rejects.toMatchObject({ status: 403 } satisfies Partial<StoreError>);

      const omarInitialList = await store.listDocumentsForUser(omar.id);
      expect(omarInitialList.some((d) => d.id === doc.id)).toBe(false);

      // Owner grants Omar "edit" access
      const shareGrant = await store.shareDocument({
        actorUserId: alex.id,
        documentId: doc.id,
        targetEmailOrUserId: omar.email,
        permission: "edit",
      });
      expect(shareGrant.permission).toBe("edit");
      expect(shareGrant.user.id).toBe(omar.id);

      // Omar sees the doc marked as Shared (isOwner: false, accessRole: "edit"), while Alex sees Owned
      const omarDocs = await store.listDocumentsForUser(omar.id);
      const sharedEntry = omarDocs.find((d) => d.id === doc.id);
      expect(sharedEntry).toBeDefined();
      expect(sharedEntry?.isOwner).toBe(false);
      expect(sharedEntry?.accessRole).toBe("edit");

      const alexDocs = await store.listDocumentsForUser(alex.id);
      const ownedEntry = alexDocs.find((d) => d.id === doc.id);
      expect(ownedEntry?.isOwner).toBe(true);
      expect(ownedEntry?.accessRole).toBe("owner");

      // Editor collaborator CAN edit content, but CANNOT reshare or delete
      const editedByOmar = await store.updateDocument({
        actorUserId: omar.id,
        documentId: doc.id,
        title: "Confidential Design Doc (Reviewed)",
      });
      expect(editedByOmar.title).toBe("Confidential Design Doc (Reviewed)");

      await expect(
        store.shareDocument({
          actorUserId: omar.id,
          documentId: doc.id,
          targetEmailOrUserId: sam.email,
          permission: "view",
        })
      ).rejects.toMatchObject({ status: 403 });

      await expect(store.deleteDocument(doc.id, omar.id)).rejects.toMatchObject({
        status: 403,
      });

      // Owner switches Omar to "view" permission -> Omar can read, cannot edit
      await store.shareDocument({
        actorUserId: alex.id,
        documentId: doc.id,
        targetEmailOrUserId: omar.email,
        permission: "view",
      });

      const viewOnlyDoc = await store.getDocumentForUser(doc.id, omar.id);
      expect(viewOnlyDoc.accessRole).toBe("view");

      await expect(
        store.updateDocument({
          actorUserId: omar.id,
          documentId: doc.id,
          title: "Unauthorized Edit Attempt",
        })
      ).rejects.toMatchObject({ status: 403 });

      // Owner revokes Omar's share -> Omar immediately loses read access
      await store.revokeShare({
        actorUserId: alex.id,
        documentId: doc.id,
        targetUserId: omar.id,
      });

      await expect(
        store.getDocumentForUser(doc.id, omar.id)
      ).rejects.toMatchObject({ status: 403 });
    });
  });

  describe("3. File upload validation & Markdown/Text import conversion", () => {
    it("accepts .txt and .md files within 2 MB and rejects unsupported or oversized files", () => {
      expect(
        validateUploadFile({ fileName: "meeting-notes.md", sizeBytes: 1024 })
      ).toEqual({
        ok: true,
        value: { extension: ".md", cleanFileName: "meeting-notes.md" },
      });

      expect(
        validateUploadFile({ fileName: "draft.TXT", sizeBytes: 512 })
      ).toEqual({
        ok: true,
        value: { extension: ".txt", cleanFileName: "draft.TXT" },
      });

      const badExt = validateUploadFile({
        fileName: "contract.pdf",
        sizeBytes: 2048,
      });
      expect(badExt.ok).toBe(false);
      if (!badExt.ok) {
        expect(badExt.error).toContain("Only .txt and .md files are supported");
      }

      const emptyCheck = validateUploadFile({
        fileName: "empty.md",
        sizeBytes: 0,
      });
      expect(emptyCheck.ok).toBe(false);

      const hugeCheck = validateUploadFile({
        fileName: "huge.txt",
        sizeBytes: MAX_UPLOAD_BYTES + 1,
      });
      expect(hugeCheck.ok).toBe(false);

      expect(deriveTitleFromFileName("2026_product-spec.md")).toBe(
        "2026 product spec"
      );
    });

    it("converts Markdown headings, bold/italic/underline marks, and lists into TipTap JSON", () => {
      const md = [
        "# Launch Plan",
        "",
        "Ship **core flows** with *deliberate* and __clear__ scope.",
        "",
        "- Rich text formatting",
        "- File upload import",
        "",
        "1. Verify tests",
        "2. Deploy to Vercel",
      ].join("\n");

      const doc = markdownToTipTap(md);
      expect(doc.type).toBe("doc");
      expect(doc.content[0]).toMatchObject({
        type: "heading",
        attrs: { level: 1 },
      });
      expect(doc.content[1].type).toBe("paragraph");
      expect(doc.content[2].type).toBe("bulletList");
      expect(doc.content[2].content).toHaveLength(2);
      expect(doc.content[3].type).toBe("orderedList");
      expect(doc.content[3].content).toHaveLength(2);

      const txtDoc = importedFileToTipTap("First paragraph\nline two\n\nSecond paragraph", ".txt");
      expect(txtDoc.content).toHaveLength(2);
      expect(countWordsAndChars(txtDoc).words).toBe(6);
    });
  });

  describe("4. Seeded authentication, constant-time checks & CSRF hardening", () => {
    it("verifies seeded scrypt passwords and rejects tampered or expired session tokens", () => {
      expect(verifyPassword(DEMO_PASSWORD, alex.passwordHash)).toBe(true);
      expect(verifyPassword("wrong-password", alex.passwordHash)).toBe(false);
      expect(verifyPassword("x".repeat(512), alex.passwordHash)).toBe(false);

      // Equalized timing wrapper rejects unknown users (null hash) even if password matches dummy
      expect(verifyPasswordTimingSafe(DEMO_PASSWORD, alex.passwordHash)).toBe(
        true
      );
      expect(verifyPasswordTimingSafe(DEMO_PASSWORD, null)).toBe(false);

      const now = 1_796_467_000_000;
      const validToken = createSessionToken(alex.id, now);
      expect(verifySessionToken(validToken, now + 5_000)).toBe(alex.id);

      // Tampered signature must fail
      expect(verifySessionToken(`${validToken}tampered`, now)).toBeNull();

      // Expired token (> 7 days later) must fail
      const eightDaysMs = 8 * 24 * 60 * 60 * 1000;
      expect(verifySessionToken(validToken, now + eightDaysMs)).toBeNull();
    });

    it("enforces exact email matching without wildcard matching and blocks cross-origin mutations", async () => {
      const store = new InMemoryDocumentStore();
      expect(await store.getUserByEmail("%@ajaia-demo.dev")).toBeNull();
      expect(await store.getUserByEmail("  ALEX@ajaia-demo.dev ")).not.toBeNull();

      // Same-origin request passes
      const sameOriginReq = new Request("https://ajaia-doc-editor-sepia.vercel.app/api/documents", {
        method: "POST",
        headers: {
          origin: "https://ajaia-doc-editor-sepia.vercel.app",
          host: "ajaia-doc-editor-sepia.vercel.app",
        },
      });
      expect(() => assertSameOrigin(sameOriginReq)).not.toThrow();

      // Cross-origin forged request is blocked with 403
      const forgedReq = new Request("https://ajaia-doc-editor-sepia.vercel.app/api/documents", {
        method: "POST",
        headers: {
          origin: "https://attacker.example",
          host: "ajaia-doc-editor-sepia.vercel.app",
        },
      });
      expect(() => assertSameOrigin(forgedReq)).toThrowError(
        /Cross-origin state mutation blocked/
      );
    });
  });

  describe("5. Live Table of Contents heading outline extraction", () => {
    it("extracts H1, H2, and H3 headings in document order while preserving DOM heading indices", () => {
      expect(extractHeadingsFromTipTap(null)).toEqual([]);

      const doc = {
        type: "doc" as const,
        content: [
          {
            type: "heading",
            attrs: { level: 1 },
            content: [{ type: "text", text: "Executive Overview" }],
          },
          {
            type: "paragraph",
            content: [{ type: "text", text: "Introductory paragraph." }],
          },
          {
            // Empty heading still renders a DOM <h2> element; index tracking must stay aligned
            type: "heading",
            attrs: { level: 2 },
            content: [{ type: "text", text: "   " }],
          },
          {
            type: "heading",
            attrs: { level: 2 },
            content: [
              { type: "text", text: "Core " },
              { type: "text", marks: [{ type: "bold" }], text: "Architecture" },
            ],
          },
          {
            type: "heading",
            attrs: { level: 3 },
            content: [{ type: "text", text: "Access Control Matrix" }],
          },
        ],
      };

      expect(extractHeadingsFromTipTap(doc)).toEqual([
        { index: 0, level: 1, text: "Executive Overview" },
        { index: 2, level: 2, text: "Core Architecture" },
        { index: 3, level: 3, text: "Access Control Matrix" },
      ]);
    });
  });

  describe("6. Multi-format document export (PDF, DOCX, Markdown, TXT, HTML)", () => {
    const sampleDoc = {
      type: "doc" as const,
      content: [
        {
          type: "heading",
          attrs: { level: 1 },
          content: [{ type: "text", text: "Export Specification" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Supports " },
            { type: "text", marks: [{ type: "bold" }], text: "PDF" },
            { type: "text", text: ", " },
            { type: "text", marks: [{ type: "italic" }], text: "Word" },
            { type: "text", text: ", and " },
            {
              type: "text",
              marks: [{ type: "underline" }],
              text: "Markdown",
            },
            { type: "text", text: " → ⌘S 🚀." },
          ],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Vector PDF typesetting" }],
                },
              ],
            },
          ],
        },
        {
          type: "orderedList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Authenticate request" }],
                },
              ],
            },
          ],
        },
      ],
    };

    const meta = {
      title: "Ajaia Export & Print Spec!",
      ownerName: "Alex Rivera",
      updatedAt: "2026-12-05T12:00:00.000Z",
    };

    it("generates valid vector PDF bytes with metadata and Unicode fallback safety", async () => {
      expect(isValidExportFormat("pdf")).toBe(true);
      expect(isValidExportFormat("exe")).toBe(false);
      expect(buildExportFileName(meta.title, "pdf")).toBe(
        "ajaia-export-print-spec.pdf"
      );

      const pdfExport = await generateDocumentExport("pdf", sampleDoc, meta);
      expect(pdfExport.mimeType).toBe("application/pdf");
      expect(pdfExport.fileName).toBe("ajaia-export-print-spec.pdf");

      const headerAscii = new TextDecoder().decode(pdfExport.bytes.slice(0, 5));
      expect(headerAscii).toBe("%PDF-");

      const parsedPdf = await PDFDocument.load(pdfExport.bytes);
      expect(parsedPdf.getPageCount()).toBeGreaterThanOrEqual(1);
      expect(parsedPdf.getTitle()).toBe("Ajaia Export & Print Spec!");
      expect(parsedPdf.getAuthor()).toBe("Alex Rivera");
    });

    it("generates valid DOCX, Markdown, Plain Text, and standalone HTML exports", async () => {
      // DOCX (OpenXML ZIP)
      const docxExport = await generateDocumentExport("docx", sampleDoc, meta);
      expect(docxExport.fileName).toBe("ajaia-export-print-spec.docx");
      expect(docxExport.bytes[0]).toBe(0x50); // 'P'
      expect(docxExport.bytes[1]).toBe(0x4b); // 'K'
      const unzipped = unzipSync(docxExport.bytes);
      expect(unzipped["word/document.xml"]).toBeDefined();
      const wordXml = strFromU8(unzipped["word/document.xml"]);
      expect(wordXml).toContain("Export Specification");
      expect(wordXml).toContain("<w:b/>");
      expect(wordXml).toContain('<w:u w:val="single"/>');

      // Markdown (.md) — round-trips back into TipTap cleanly
      const mdExport = await generateDocumentExport("md", sampleDoc, meta);
      const mdText = new TextDecoder().decode(mdExport.bytes);
      expect(mdText).toContain("# Ajaia Export & Print Spec!");
      expect(mdText).toContain("**PDF**");
      expect(mdText).toContain("*Word*");
      expect(mdText).toContain("__Markdown__");
      expect(mdText).toContain("- Vector PDF typesetting");
      expect(mdText).toContain("1. Authenticate request");
      expect(markdownToTipTap(mdText).content.length).toBeGreaterThanOrEqual(4);

      // Plain Text (.txt)
      const txtExport = await generateDocumentExport("txt", sampleDoc, meta);
      const txtString = new TextDecoder().decode(txtExport.bytes);
      expect(txtString).toContain("Ajaia Export & Print Spec!");
      expect(txtString).toContain("• Vector PDF typesetting");

      // HTML (.html)
      const htmlExport = await generateDocumentExport("html", sampleDoc, meta);
      const htmlString = new TextDecoder().decode(htmlExport.bytes);
      expect(htmlString).toContain("<!DOCTYPE html>");
      expect(htmlString).toContain("<strong>PDF</strong>");
      expect(htmlString).toContain("<u>Markdown</u>");
    });
  });

  describe("7. Contextual commenting & thread resolution RBAC", () => {
    const priya = SEEDED_USERS[2]; // Engineering Manager

    it("lets owners and editors post/resolve quoted comments while restricting viewers to read-only", async () => {
      const store = new InMemoryDocumentStore();
      const doc = await store.createDocument({
        ownerId: alex.id,
        title: "API Contract Proposal",
      });

      await store.shareDocument({
        actorUserId: alex.id,
        documentId: doc.id,
        targetEmailOrUserId: sam.email,
        permission: "edit",
      });
      await store.shareDocument({
        actorUserId: alex.id,
        documentId: doc.id,
        targetEmailOrUserId: priya.email,
        permission: "view",
      });

      // Unshared user (Omar) gets 403 on read & write
      await expect(store.listComments(doc.id, omar.id)).rejects.toMatchObject({
        status: 403,
      });
      await expect(
        store.createComment({
          actorUserId: omar.id,
          documentId: doc.id,
          body: "Should fail",
        })
      ).rejects.toMatchObject({ status: 403 });

      // Editor (Sam) posts a comment with quoted selection
      const samComment = await store.createComment({
        actorUserId: sam.id,
        documentId: doc.id,
        body: "Let's tighten error status codes here.",
        quotedText: "  error   status codes  ",
      });
      expect(samComment.quotedText).toBe("error status codes");
      expect(samComment.resolved).toBe(false);
      expect(samComment.author.id).toBe(sam.id);

      // Viewer (Priya) can read comments, but cannot post or resolve
      const priyaVisible = await store.listComments(doc.id, priya.id);
      expect(priyaVisible).toHaveLength(1);

      await expect(
        store.createComment({
          actorUserId: priya.id,
          documentId: doc.id,
          body: "Viewer comment attempt",
        })
      ).rejects.toMatchObject({ status: 403 });

      await expect(
        store.updateComment({
          actorUserId: priya.id,
          documentId: doc.id,
          commentId: samComment.id,
          resolved: true,
        })
      ).rejects.toMatchObject({ status: 403 });

      // Owner (Alex) resolves Sam's comment
      const resolved = await store.updateComment({
        actorUserId: alex.id,
        documentId: doc.id,
        commentId: samComment.id,
        resolved: true,
      });
      expect(resolved.resolved).toBe(true);

      // Non-author editor cannot delete Alex's comment, whereas document owner CAN delete any comment
      const alexComment = await store.createComment({
        actorUserId: alex.id,
        documentId: doc.id,
        body: "Addressed in v2.",
      });
      await expect(
        store.deleteComment({
          actorUserId: sam.id,
          documentId: doc.id,
          commentId: alexComment.id,
        })
      ).rejects.toMatchObject({ status: 403 });

      await store.deleteComment({
        actorUserId: alex.id,
        documentId: doc.id,
        commentId: samComment.id,
      });
      expect(await store.listComments(doc.id, alex.id)).toHaveLength(1);
    });
  });

  describe("8. Document version history, autosave coalescing & non-destructive restore", () => {
    const priya = SEEDED_USERS[2];

    it("coalesces rapid autosaves, records manual checkpoints, and restores previous versions safely", async () => {
      const store = new InMemoryDocumentStore();
      const doc = await store.createDocument({
        ownerId: alex.id,
        title: "Release Checklist v1",
        content: markdownToTipTap("# Release v1\n\nInitial baseline."),
      });

      await store.shareDocument({
        actorUserId: alex.id,
        documentId: doc.id,
        targetEmailOrUserId: priya.email,
        permission: "view",
      });

      const vInitial = await store.listVersions(doc.id, alex.id);
      expect(vInitial).toHaveLength(1);
      expect(vInitial[0].reason).toBe("Initial version");

      // Two rapid autosaves by Alex coalesce into a single "Autosave checkpoint" entry
      await store.updateDocument({
        actorUserId: alex.id,
        documentId: doc.id,
        title: "Release Checklist v2 (Draft A)",
        content: markdownToTipTap("# Release v2\n\nDraft A."),
        checkpointReason: "Autosave checkpoint",
      });
      await store.updateDocument({
        actorUserId: alex.id,
        documentId: doc.id,
        title: "Release Checklist v2 (Draft B)",
        content: markdownToTipTap("# Release v2\n\nDraft B."),
        checkpointReason: "Autosave checkpoint",
      });

      const afterAutosaves = await store.listVersions(doc.id, alex.id);
      expect(afterAutosaves).toHaveLength(2);
      expect(afterAutosaves[0].title).toBe("Release Checklist v2 (Draft B)");
      expect(afterAutosaves[0].reason).toBe("Autosave checkpoint");

      // Explicit manual save creates a distinct checkpoint
      await store.updateDocument({
        actorUserId: alex.id,
        documentId: doc.id,
        title: "Release Checklist v3 (Final)",
        content: markdownToTipTap("# Release v3\n\nApproved copy."),
        checkpointReason: "Manual save",
      });
      const afterManual = await store.listVersions(doc.id, alex.id);
      expect(afterManual).toHaveLength(3);
      expect(afterManual[0].reason).toBe("Manual save");

      // View-only collaborator can inspect versions, but cannot create checkpoints or restore
      expect(await store.listVersions(doc.id, priya.id)).toHaveLength(3);
      await expect(
        store.createVersionCheckpoint({
          actorUserId: priya.id,
          documentId: doc.id,
        })
      ).rejects.toMatchObject({ status: 403 });
      await expect(
        store.restoreDocumentVersion({
          actorUserId: priya.id,
          documentId: doc.id,
          versionId: vInitial[0].id,
        })
      ).rejects.toMatchObject({ status: 403 });

      // Owner restores back to v1 -> document title & content revert and a "Restored version" checkpoint is appended
      const restored = await store.restoreDocumentVersion({
        actorUserId: alex.id,
        documentId: doc.id,
        versionId: vInitial[0].id,
      });
      expect(restored.document.title).toBe("Release Checklist v1");
      expect(restored.versions[0].reason).toBe("Restored version");
      expect(restored.versions[0].title).toBe("Release Checklist v1");
    });
  });

  describe("9. Real-time collaboration presence heartbeats & role clamping", () => {
    const priya = SEEDED_USERS[2];

    it("tracks multi-tab collaborators, clamps view-only users to viewing, and cleans up departing tabs", async () => {
      const store = new InMemoryDocumentStore();
      const doc = await store.createDocument({
        ownerId: alex.id,
        title: "Live Collaboration Spec",
      });

      await store.shareDocument({
        actorUserId: alex.id,
        documentId: doc.id,
        targetEmailOrUserId: sam.email,
        permission: "edit",
      });
      await store.shareDocument({
        actorUserId: alex.id,
        documentId: doc.id,
        targetEmailOrUserId: priya.email,
        permission: "view",
      });

      // Unshared user cannot read or spoof presence
      await expect(
        store.upsertPresence({
          actorUserId: omar.id,
          documentId: doc.id,
          tabId: "tab-omar",
          status: "viewing",
        })
      ).rejects.toMatchObject({ status: 403 });

      // Alex opens 2 tabs (one viewing, one editing) -> aggregated as editing with tabCount 2
      await store.upsertPresence({
        actorUserId: alex.id,
        documentId: doc.id,
        tabId: "tab-alex-1",
        status: "viewing",
      });
      await store.upsertPresence({
        actorUserId: alex.id,
        documentId: doc.id,
        tabId: "tab-alex-2",
        status: "editing",
      });

      // Priya (view-only) attempts to report "editing" -> clamped server-side to "viewing"
      const list = await store.upsertPresence({
        actorUserId: priya.id,
        documentId: doc.id,
        tabId: "tab-priya-1",
        status: "editing",
      });

      expect(list).toHaveLength(2);
      const alexPresence = list.find((c) => c.user.id === alex.id);
      const priyaPresence = list.find((c) => c.user.id === priya.id);
      expect(alexPresence?.status).toBe("editing");
      expect(alexPresence?.tabCount).toBe(2);
      expect(priyaPresence?.status).toBe("viewing");
      expect(priyaPresence?.accessRole).toBe("view");

      // Closing Priya's tab removes her from active presence
      await store.removePresence({
        actorUserId: priya.id,
        documentId: doc.id,
        tabId: "tab-priya-1",
      });
      const remaining = await store.listPresence(doc.id, alex.id);
      expect(remaining).toHaveLength(1);
      expect(remaining[0].user.id).toBe(alex.id);
    });
  });

  describe("10. Security audit hardening: rate limiting, deep-tree guards & error masking", () => {
    it("enforces per-IP sliding-window rate limits and emits Retry-After on 429", async () => {
      resetRateLimitsForTesting();
      const makeReq = () =>
        new Request("https://ajaia-doc-editor-sepia.vercel.app/api/auth/login", {
          method: "POST",
          headers: { "x-forwarded-for": "203.0.113.42, 10.0.0.1" },
        });

      const baseNow = 1_700_000_000_000;
      enforceRateLimit(
        makeReq(),
        { bucket: "test:login", limit: 3, windowMs: 60_000 },
        baseNow
      );
      enforceRateLimit(
        makeReq(),
        { bucket: "test:login", limit: 3, windowMs: 60_000 },
        baseNow + 1_000
      );
      enforceRateLimit(
        makeReq(),
        { bucket: "test:login", limit: 3, windowMs: 60_000 },
        baseNow + 2_000
      );

      let thrown: unknown = null;
      try {
        enforceRateLimit(
          makeReq(),
          { bucket: "test:login", limit: 3, windowMs: 60_000 },
          baseNow + 3_000
        );
      } catch (err) {
        thrown = err;
      }

      expect(thrown).toBeInstanceOf(RateLimitError);
      const response = handleApiError(thrown);
      expect(response.status).toBe(429);
      expect(Number(response.headers.get("Retry-After"))).toBeGreaterThanOrEqual(55);

      // Once the sliding window advances past 60s, requests succeed again
      expect(() =>
        enforceRateLimit(
          makeReq(),
          { bucket: "test:login", limit: 3, windowMs: 60_000 },
          baseNow + 61_000
        )
      ).not.toThrow();

      resetRateLimitsForTesting();
    });

    it("rejects pathologically nested TipTap trees before recursive traversal", () => {
      let current: TipTapNode = { type: "text", text: "leaf" };
      for (let d = 0; d < MAX_TIPTAP_DEPTH + 4; d++) {
        current = { type: "blockquote", content: [current] };
      }

      const result = validateTipTapContent({
        type: "doc",
        content: [current],
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain("maximum nesting depth");
      }
    });

    it("masks unexpected 500 error details in production while preserving 4xx StoreErrors", async () => {
      const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      vi.stubEnv("NODE_ENV", "production");
      try {
        const internalErr = new Error(
          "FATAL: connection to postgres://secret-host:5432 refused"
        );
        const res = handleApiError(internalErr);
        expect(res.status).toBe(500);
        const payload = (await res.json()) as { error: string };
        expect(payload.error).toBe("An unexpected server error occurred.");
        expect(payload.error).not.toContain("postgres://");
      } finally {
        vi.unstubAllEnvs();
        consoleSpy.mockRestore();
      }
    });

    it("strips invalid XML 1.0 control characters cleanly during .docx export", async () => {
      const docWithControlChars = {
        type: "doc" as const,
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: `Clean text\u0000\u0007\u001f with tabs\tand safe output`,
              },
            ],
          },
        ],
      };

      const exported = await generateDocumentExport("docx", docWithControlChars, {
        title: "Sanitized Export",
      });
      const unzipped = unzipSync(exported.bytes);
      const xml = strFromU8(unzipped["word/document.xml"]);
      expect(xml).toContain("Clean text with tabs\tand safe output");
      expect(xml.includes("\u0000")).toBe(false);
      expect(xml.includes("\u0007")).toBe(false);
    });
  });

  describe("11. Real-time multi-device cursors, colored name labels & pointer coordinates", () => {
    const priya = SEEDED_USERS[2];

    it("tracks per-device cursor & pointer coordinates across MacBook, iPhone, and Linux sessions", async () => {
      const store = new InMemoryDocumentStore();
      const doc = await store.createDocument({
        ownerId: alex.id,
        title: "Multi-Device Cursor Sync Spec",
        content: markdownToTipTap("# Live Cursors\n\nTesting MacBook, iPhone, and Dell Linux."),
      });

      await store.shareDocument({
        actorUserId: alex.id,
        documentId: doc.id,
        targetEmailOrUserId: sam.email,
        permission: "edit",
      });
      await store.shareDocument({
        actorUserId: alex.id,
        documentId: doc.id,
        targetEmailOrUserId: priya.email,
        permission: "view",
      });

      // Device 1: Alex on MacBook selecting chars 5..17 + moving trackpad pointer
      await store.upsertPresence({
        actorUserId: alex.id,
        documentId: doc.id,
        tabId: "tab-macbook",
        status: "editing",
        deviceLabel: "Mac",
        cursorAnchor: 5,
        cursorHead: 17,
        pointerX: 0.42,
        pointerY: 0.28,
      });

      // Device 2: Alex ALSO open on iPhone at char 32
      await store.upsertPresence({
        actorUserId: alex.id,
        documentId: doc.id,
        tabId: "tab-iphone",
        status: "viewing",
        deviceLabel: "iPhone",
        cursorAnchor: 32,
        cursorHead: 32,
        pointerX: null,
        pointerY: null,
      });

      // Device 3: Priya (view-only) on Dell Linux laptop with out-of-bounds pointer clamped to [0, 1]
      const collaborators = await store.upsertPresence({
        actorUserId: priya.id,
        documentId: doc.id,
        tabId: "tab-linux",
        status: "editing", // must clamp to "viewing"
        deviceLabel: "Linux",
        cursorAnchor: 18,
        cursorHead: 25,
        pointerX: 1.4,
        pointerY: -0.2,
      });

      const alexEntry = collaborators.find((c) => c.user.id === alex.id);
      const priyaEntry = collaborators.find((c) => c.user.id === priya.id);

      expect(alexEntry?.tabCount).toBe(2);
      expect(alexEntry?.sessions).toHaveLength(2);
      const iphoneSession = alexEntry?.sessions?.find((s) => s.tabId === "tab-iphone");
      const macSession = alexEntry?.sessions?.find((s) => s.tabId === "tab-macbook");
      expect(iphoneSession?.deviceLabel).toBe("iPhone");
      expect(iphoneSession?.cursorHead).toBe(32);
      expect(macSession?.deviceLabel).toBe("Mac");
      expect(macSession?.cursorAnchor).toBe(5);
      expect(macSession?.cursorHead).toBe(17);
      expect(macSession?.pointerX).toBeCloseTo(0.42);

      expect(priyaEntry?.status).toBe("viewing");
      expect(priyaEntry?.sessions?.[0]?.status).toBe("viewing");
      expect(priyaEntry?.sessions?.[0]?.deviceLabel).toBe("Linux");
      expect(priyaEntry?.sessions?.[0]?.pointerX).toBe(1);
      expect(priyaEntry?.sessions?.[0]?.pointerY).toBe(0);
    });

    it("assigns distinct high-contrast cursor colors across both distinct users and same-user multi-device tabs", () => {
      const priya = SEEDED_USERS[2];
      const alexColor = resolveCollaboratorTheme({ userId: alex.id }).solid;
      const samColor = resolveCollaboratorTheme({ userId: sam.id }).solid;
      const priyaColor = resolveCollaboratorTheme({ userId: priya.id }).solid;

      expect(new Set([alexColor, samColor, priyaColor]).size).toBe(3);

      // Same user across 3 physical devices (MacBook, iPhone, Linux) gets 3 distinct colors
      const dev0 = resolveCollaboratorTheme({
        userId: alex.id,
        tabId: "tab-mac",
        duplicateUserSessionIndex: 0,
      }).solid;
      const dev1 = resolveCollaboratorTheme({
        userId: alex.id,
        tabId: "tab-iphone",
        duplicateUserSessionIndex: 1,
      }).solid;
      const dev2 = resolveCollaboratorTheme({
        userId: alex.id,
        tabId: "tab-linux",
        duplicateUserSessionIndex: 2,
      }).solid;
      expect(new Set([dev0, dev1, dev2]).size).toBe(3);

      expect(formatCollaboratorCursorLabel("Alex Rivera", "Mac")).toBe(
        "Alex Rivera · Mac"
      );
      expect(formatCollaboratorCursorLabel("Sam Chen", "iPhone")).toBe(
        "Sam Chen · iPhone"
      );
      expect(formatCollaboratorCursorLabel("Priya Patel", "Linux")).toBe(
        "Priya Patel · Linux"
      );
    });
  });
});
