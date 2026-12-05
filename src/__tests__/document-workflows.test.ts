import { describe, expect, it } from "vitest";
import { assertSameOrigin } from "@/lib/api-helpers";
import {
  createSessionToken,
  verifyPassword,
  verifyPasswordTimingSafe,
  verifySessionToken,
} from "@/lib/auth";
import {
  countWordsAndChars,
  importedFileToTipTap,
  markdownToTipTap,
} from "@/lib/markdown-to-tiptap";
import { DEMO_PASSWORD, SEEDED_USERS } from "@/lib/seed-data";
import { InMemoryDocumentStore } from "@/lib/store/memory-store";
import { StoreError } from "@/lib/store/types";
import { extractHeadingsFromTipTap } from "@/lib/toc";
import {
  deriveTitleFromFileName,
  MAX_UPLOAD_BYTES,
  validateDocumentTitle,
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
});
