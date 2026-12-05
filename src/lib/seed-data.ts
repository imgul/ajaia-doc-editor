import type { SharePermission, TipTapDoc, UserRecord } from "./types";

export const DEMO_PASSWORD = "ajaia-demo-123";

export const SEEDED_USERS: UserRecord[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    email: "alex@ajaia-demo.dev",
    name: "Alex Rivera",
    roleTitle: "Product Lead",
    avatarColor: "#4f46e5",
    passwordHash:
      "scrypt$salt_alex_01$1f9d1e568b992153c42ed3de4908267f1b0c6e81de80601b9773584da5b1b7ff",
    createdAt: "2026-12-01T09:00:00.000Z",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    email: "sam@ajaia-demo.dev",
    name: "Sam Chen",
    roleTitle: "Design Engineer",
    avatarColor: "#0d9488",
    passwordHash:
      "scrypt$salt_sam_02$df569cb53b38dd736849b3b246508fc87097b36fa4f480b2cbe394ce15c13d82",
    createdAt: "2026-12-01T09:05:00.000Z",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    email: "priya@ajaia-demo.dev",
    name: "Priya Patel",
    roleTitle: "Staff Engineer",
    avatarColor: "#d97706",
    passwordHash:
      "scrypt$salt_priya_03$37f7a293a32d076a12ceda1bcf0a76096f95964e7e45fd5192f977ad95f55569",
    createdAt: "2026-12-01T09:10:00.000Z",
  },
  {
    id: "44444444-4444-4444-8444-444444444444",
    email: "omar@ajaia-demo.dev",
    name: "Omar Farooq",
    roleTitle: "Security Reviewer",
    avatarColor: "#e11d48",
    passwordHash:
      "scrypt$salt_omar_04$b36ed354c290a67e6c8c45613021bbc679bc8ccb828f3239b32334969880de76",
    createdAt: "2026-12-01T09:15:00.000Z",
  },
];

export interface SeedDocumentRecord {
  id: string;
  title: string;
  content: TipTapDoc;
  ownerId: string;
  sourceFileName: string | null;
  sourceFilePath: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SeedShareRecord {
  id: string;
  documentId: string;
  sharedWithUserId: string;
  permission: SharePermission;
  createdAt: string;
}

export interface SeedCommentRecord {
  id: string;
  documentId: string;
  authorId: string;
  body: string;
  quotedText: string | null;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SeedVersionRecord {
  id: string;
  documentId: string;
  authorId: string;
  title: string;
  content: TipTapDoc;
  snippet: string;
  wordCount: number;
  reason: string;
  createdAt: string;
}

export const SEEDED_DOCUMENTS: SeedDocumentRecord[] = [
  {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    title: "Ajaia Q4 Product Launch Brief",
    ownerId: "11111111-1111-4111-8111-111111111111",
    sourceFileName: null,
    sourceFilePath: null,
    createdAt: "2026-12-05T08:30:00.000Z",
    updatedAt: "2026-12-05T10:15:00.000Z",
    content: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 1 },
          content: [{ type: "text", text: "Ajaia Q4 Product Launch Brief" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "This collaborative brief outlines our " },
            { type: "text", marks: [{ type: "bold" }], text: "focused MVP release" },
            {
              type: "text",
              text: " for the lightweight document workspace. Switch between seeded accounts in the header to test ",
            },
            { type: "text", marks: [{ type: "italic" }], text: "Owner" },
            { type: "text", text: ", " },
            { type: "text", marks: [{ type: "underline" }], text: "Editor" },
            { type: "text", text: ", and " },
            { type: "text", marks: [{ type: "italic" }], text: "Viewer" },
            { type: "text", text: " permissions." },
          ],
        },
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Core Capabilities Shipped" }],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    { type: "text", marks: [{ type: "bold" }], text: "Rich-text editing:" },
                    {
                      type: "text",
                      text: " Headings, bold, italic, underline, bulleted lists, and numbered lists persisted as structured TipTap JSON.",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    { type: "text", marks: [{ type: "bold" }], text: "File import (.txt & .md):" },
                    {
                      type: "text",
                      text: " Upload plain text or Markdown files to create a formatted editable document backed by Supabase Storage.",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    { type: "text", marks: [{ type: "bold" }], text: "Explicit sharing:" },
                    {
                      type: "text",
                      text: " Owners grant or revoke collaborator access with clear Owned vs. Shared badges.",
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Review Walkthrough Steps" }],
        },
        {
          type: "orderedList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Edit this document as Alex Rivera (Owner) or Sam Chen (Can edit) and refresh to verify persistence.",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Switch to Priya Patel (View only) to verify read-only protection in both UI and API.",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Import a .md or .txt file from the dashboard to spin up a new editable document.",
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
    title: "Private Engineering Scratchpad",
    ownerId: "11111111-1111-4111-8111-111111111111",
    sourceFileName: null,
    sourceFilePath: null,
    createdAt: "2026-12-04T12:00:00.000Z",
    updatedAt: "2026-12-05T07:30:00.000Z",
    content: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Private Scratchpad (Owned by Alex)" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "This document is owned exclusively by " },
            { type: "text", marks: [{ type: "bold" }], text: "Alex Rivera" },
            {
              type: "text",
              text: " and has not been shared with any other user yet. Use the Share button to grant Sam, Priya, or Omar access.",
            },
          ],
        },
      ],
    },
  },
  {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
    title: "Editor UX & Typography Spec",
    ownerId: "22222222-2222-4222-8222-222222222222",
    sourceFileName: "ux-typography-spec.md",
    sourceFilePath: null,
    createdAt: "2026-12-05T05:00:00.000Z",
    updatedAt: "2026-12-05T09:45:00.000Z",
    content: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 1 },
          content: [{ type: "text", text: "Editor UX & Typography Specification" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Authored by " },
            { type: "text", marks: [{ type: "bold" }], text: "Sam Chen" },
            {
              type: "text",
              text: " and shared with Alex Rivera with full edit permissions. Notice how this appears under ",
            },
            { type: "text", marks: [{ type: "underline" }], text: "Shared with me" },
            { type: "text", text: " when signed in as Alex, and under " },
            { type: "text", marks: [{ type: "underline" }], text: "Owned by me" },
            { type: "text", text: " when signed in as Sam." },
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
                  content: [
                    {
                      type: "text",
                      text: "Paper-centered reading width (760px) for comfortable long-form editing",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Debounced auto-save paired with explicit Cmd/Ctrl+S save confirmation",
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  {
    id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
    title: "Architecture Review Checklist",
    ownerId: "33333333-3333-4333-8333-333333333333",
    sourceFileName: null,
    sourceFilePath: null,
    createdAt: "2026-12-05T02:00:00.000Z",
    updatedAt: "2026-12-05T08:00:00.000Z",
    content: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 1 },
          content: [{ type: "text", text: "Architecture Review Checklist" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Owned by " },
            { type: "text", marks: [{ type: "bold" }], text: "Priya Patel" },
            { type: "text", text: " and shared with Alex Rivera as " },
            { type: "text", marks: [{ type: "italic" }], text: "View only" },
            { type: "text", text: "." },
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
                  content: [
                    {
                      type: "text",
                      text: "Structured JSON persistence preserves formatting across reloads",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Server-side access control enforces owner, editor, and viewer boundaries",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Uploaded .txt and .md files validate size and extension before import",
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  },
];

export const SEEDED_SHARES: SeedShareRecord[] = [
  {
    id: "dddddddd-dddd-4ddd-8ddd-ddddddddddd1",
    documentId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    sharedWithUserId: "22222222-2222-4222-8222-222222222222",
    permission: "edit",
    createdAt: "2026-12-05T08:40:00.000Z",
  },
  {
    id: "dddddddd-dddd-4ddd-8ddd-ddddddddddd2",
    documentId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    sharedWithUserId: "33333333-3333-4333-8333-333333333333",
    permission: "view",
    createdAt: "2026-12-05T08:45:00.000Z",
  },
  {
    id: "dddddddd-dddd-4ddd-8ddd-ddddddddddd3",
    documentId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
    sharedWithUserId: "11111111-1111-4111-8111-111111111111",
    permission: "edit",
    createdAt: "2026-12-05T06:00:00.000Z",
  },
  {
    id: "dddddddd-dddd-4ddd-8ddd-ddddddddddd4",
    documentId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
    sharedWithUserId: "11111111-1111-4111-8111-111111111111",
    permission: "view",
    createdAt: "2026-12-05T03:00:00.000Z",
  },
];

export const SEEDED_COMMENTS: SeedCommentRecord[] = [
  {
    id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1",
    documentId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    authorId: "22222222-2222-4222-8222-222222222222",
    body: "Refined the typography scale and monochrome icon strokes across desktop and mobile. Ready for stakeholder walkthrough.",
    quotedText: "focused MVP release",
    resolved: false,
    createdAt: "2026-12-05T09:45:00.000Z",
    updatedAt: "2026-12-05T09:45:00.000Z",
  },
  {
    id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2",
    documentId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    authorId: "11111111-1111-4111-8111-111111111111",
    body: "Confirmed view-only collaborators receive 403 on write attempts while retaining read and PDF export access.",
    quotedText: "Explicit sharing",
    resolved: true,
    createdAt: "2026-12-05T09:20:00.000Z",
    updatedAt: "2026-12-05T09:35:00.000Z",
  },
];

export const SEEDED_VERSIONS: SeedVersionRecord[] = [
  {
    id: "ffffffff-ffff-4fff-8fff-fffffffffff1",
    documentId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    authorId: "11111111-1111-4111-8111-111111111111",
    title: "Ajaia Q4 Product Launch Brief (Initial Outline)",
    content: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 1 },
          content: [{ type: "text", text: "Ajaia Q4 Product Launch Brief" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Initial launch outline covering core rich-text authoring, Markdown/text file imports, and explicit collaborator sharing.",
            },
          ],
        },
      ],
    },
    snippet:
      "Ajaia Q4 Product Launch Brief Initial launch outline covering core rich-text authoring, Markdown/text file imports, and explicit collaborator sharing.",
    wordCount: 21,
    reason: "Initial version",
    createdAt: "2026-12-05T08:30:00.000Z",
  },
  {
    id: "ffffffff-ffff-4fff-8fff-fffffffffff2",
    documentId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    authorId: "11111111-1111-4111-8111-111111111111",
    title: SEEDED_DOCUMENTS[0].title,
    content: SEEDED_DOCUMENTS[0].content,
    snippet:
      "Ajaia Q4 Product Launch Brief This collaborative brief outlines our focused MVP release for the lightweight document workspace...",
    wordCount: 137,
    reason: "Manual save",
    createdAt: "2026-12-05T10:15:00.000Z",
  },
  {
    id: "ffffffff-ffff-4fff-8fff-fffffffffff3",
    documentId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
    authorId: "22222222-2222-4222-8222-222222222222",
    title: SEEDED_DOCUMENTS[1].title,
    content: SEEDED_DOCUMENTS[1].content,
    snippet: "Design System Notes Shared by Sam Chen with Alex Rivera as an Editor.",
    wordCount: 44,
    reason: "Imported from file",
    createdAt: SEEDED_DOCUMENTS[1].createdAt,
  },
  {
    id: "ffffffff-ffff-4fff-8fff-fffffffffff4",
    documentId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
    authorId: "33333333-3333-4333-8333-333333333333",
    title: SEEDED_DOCUMENTS[2].title,
    content: SEEDED_DOCUMENTS[2].content,
    snippet: "Architecture Review Checklist Owned by Priya Patel and shared with Alex Rivera as View only.",
    wordCount: 45,
    reason: "Initial version",
    createdAt: SEEDED_DOCUMENTS[2].createdAt,
  },
];
