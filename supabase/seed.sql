-- Seeded accounts and sample collaborative documents for Ajaia Docs review
-- Demo password for all seeded accounts: ajaia-demo-123

INSERT INTO public.users (id, email, name, role_title, avatar_color, password_hash)
VALUES
  (
    '11111111-1111-4111-8111-111111111111',
    'alex@ajaia-demo.dev',
    'Alex Rivera',
    'Product Lead',
    '#4f46e5',
    'scrypt$salt_alex_01$1f9d1e568b992153c42ed3de4908267f1b0c6e81de80601b9773584da5b1b7ff'
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'sam@ajaia-demo.dev',
    'Sam Chen',
    'Design Engineer',
    '#0d9488',
    'scrypt$salt_sam_02$df569cb53b38dd736849b3b246508fc87097b36fa4f480b2cbe394ce15c13d82'
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    'priya@ajaia-demo.dev',
    'Priya Patel',
    'Staff Engineer',
    '#d97706',
    'scrypt$salt_priya_03$37f7a293a32d076a12ceda1bcf0a76096f95964e7e45fd5192f977ad95f55569'
  ),
  (
    '44444444-4444-4444-8444-444444444444',
    'omar@ajaia-demo.dev',
    'Omar Farooq',
    'Security Reviewer',
    '#e11d48',
    'scrypt$salt_omar_04$b36ed354c290a67e6c8c45613021bbc679bc8ccb828f3239b32334969880de76'
  )
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  name = EXCLUDED.name,
  role_title = EXCLUDED.role_title,
  avatar_color = EXCLUDED.avatar_color,
  password_hash = EXCLUDED.password_hash;

-- Seeded sample documents demonstrating rich formatting + ownership vs shared access
INSERT INTO public.documents (id, title, content, owner_id, source_file_name, created_at, updated_at)
VALUES
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    'Ajaia Q4 Product Launch Brief',
    '{
      "type": "doc",
      "content": [
        {
          "type": "heading",
          "attrs": { "level": 1 },
          "content": [{ "type": "text", "text": "Ajaia Q4 Product Launch Brief" }]
        },
        {
          "type": "paragraph",
          "content": [
            { "type": "text", "text": "This collaborative brief outlines our " },
            { "type": "text", "marks": [{ "type": "bold" }], "text": "focused MVP release" },
            { "type": "text", "text": " for the lightweight document workspace. Switch between seeded accounts in the header to test " },
            { "type": "text", "marks": [{ "type": "italic" }], "text": "Owner" },
            { "type": "text", "text": ", " },
            { "type": "text", "marks": [{ "type": "underline" }], "text": "Editor" },
            { "type": "text", "text": ", and " },
            { "type": "text", "marks": [{ "type": "italic" }], "text": "Viewer" },
            { "type": "text", "text": " permissions." }
          ]
        },
        {
          "type": "heading",
          "attrs": { "level": 2 },
          "content": [{ "type": "text", "text": "Core Capabilities Shipped" }]
        },
        {
          "type": "bulletList",
          "content": [
            {
              "type": "listItem",
              "content": [{ "type": "paragraph", "content": [{ "type": "text", "marks": [{ "type": "bold" }], "text": "Rich-text editing:" }, { "type": "text", "text": " Headings, bold, italic, underline, bulleted lists, and numbered lists persisted as structured TipTap JSON." }] }]
            },
            {
              "type": "listItem",
              "content": [{ "type": "paragraph", "content": [{ "type": "text", "marks": [{ "type": "bold" }], "text": "File import (.txt & .md):" }, { "type": "text", "text": " Upload plain text or Markdown files to create a formatted editable document backed by Supabase Storage." }] }]
            },
            {
              "type": "listItem",
              "content": [{ "type": "paragraph", "content": [{ "type": "text", "marks": [{ "type": "bold" }], "text": "Explicit sharing:" }, { "type": "text", "text": " Owners grant or revoke collaborator access with clear Owned vs. Shared badges." }] }]
            }
          ]
        },
        {
          "type": "heading",
          "attrs": { "level": 2 },
          "content": [{ "type": "text", "text": "Review Walkthrough Steps" }]
        },
        {
          "type": "orderedList",
          "content": [
            {
              "type": "listItem",
              "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Edit this document as Alex Rivera (Owner) or Sam Chen (Can edit) and refresh to verify persistence." }] }]
            },
            {
              "type": "listItem",
              "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Switch to Priya Patel (View only) to verify read-only protection in both UI and API." }] }]
            },
            {
              "type": "listItem",
              "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Import a .md or .txt file from the dashboard to spin up a new editable document." }] }]
            }
          ]
        }
      ]
    }'::jsonb,
    '11111111-1111-4111-8111-111111111111',
    NULL,
    now() - interval '2 hours',
    now() - interval '15 minutes'
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
    'Private Engineering Scratchpad',
    '{
      "type": "doc",
      "content": [
        {
          "type": "heading",
          "attrs": { "level": 2 },
          "content": [{ "type": "text", "text": "Private Scratchpad (Owned by Alex)" }]
        },
        {
          "type": "paragraph",
          "content": [
            { "type": "text", "text": "This document is owned exclusively by " },
            { "type": "text", "marks": [{ "type": "bold" }], "text": "Alex Rivera" },
            { "type": "text", "text": " and has not been shared with any other user yet. Use the Share button to grant Sam, Priya, or Omar access." }
          ]
        }
      ]
    }'::jsonb,
    '11111111-1111-4111-8111-111111111111',
    NULL,
    now() - interval '1 day',
    now() - interval '3 hours'
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
    'Editor UX & Typography Spec',
    '{
      "type": "doc",
      "content": [
        {
          "type": "heading",
          "attrs": { "level": 1 },
          "content": [{ "type": "text", "text": "Editor UX & Typography Specification" }]
        },
        {
          "type": "paragraph",
          "content": [
            { "type": "text", "text": "Authored by " },
            { "type": "text", "marks": [{ "type": "bold" }], "text": "Sam Chen" },
            { "type": "text", "text": " and shared with Alex Rivera with full edit permissions. Notice how this appears under " },
            { "type": "text", "marks": [{ "type": "underline" }], "text": "Shared with me" },
            { "type": "text", "text": " when signed in as Alex, and under " },
            { "type": "text", "marks": [{ "type": "underline" }], "text": "Owned by me" },
            { "type": "text", "text": " when signed in as Sam." }
          ]
        },
        {
          "type": "bulletList",
          "content": [
            {
              "type": "listItem",
              "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Paper-centered reading width (760px) for comfortable long-form editing" }] }]
            },
            {
              "type": "listItem",
              "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Debounced auto-save paired with explicit Cmd/Ctrl+S save confirmation" }] }]
            }
          ]
        }
      ]
    }'::jsonb,
    '22222222-2222-4222-8222-222222222222',
    'ux-typography-spec.md',
    now() - interval '5 hours',
    now() - interval '45 minutes'
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    'Architecture Review Checklist',
    '{
      "type": "doc",
      "content": [
        {
          "type": "heading",
          "attrs": { "level": 1 },
          "content": [{ "type": "text", "text": "Architecture Review Checklist" }]
        },
        {
          "type": "paragraph",
          "content": [
            { "type": "text", "text": "Owned by " },
            { "type": "text", "marks": [{ "type": "bold" }], "text": "Priya Patel" },
            { "type": "text", "text": " and shared with Alex Rivera as " },
            { "type": "text", "marks": [{ "type": "italic" }], "text": "View only" },
            { "type": "text", "text": "." }
          ]
        },
        {
          "type": "orderedList",
          "content": [
            {
              "type": "listItem",
              "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Structured JSON persistence preserves formatting across reloads" }] }]
            },
            {
              "type": "listItem",
              "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Server-side access control enforces owner, editor, and viewer boundaries" }] }]
            },
            {
              "type": "listItem",
              "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Uploaded .txt and .md files validate size and extension before import" }] }]
            }
          ]
        }
      ]
    }'::jsonb,
    '33333333-3333-4333-8333-333333333333',
    NULL,
    now() - interval '8 hours',
    now() - interval '2 hours'
  )
ON CONFLICT (id) DO NOTHING;

-- Seeded sharing relationships
INSERT INTO public.document_shares (document_id, shared_with_user_id, permission)
VALUES
  -- Alex shares Launch Brief with Sam (edit) and Priya (view)
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '22222222-2222-4222-8222-222222222222', 'edit'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '33333333-3333-4333-8333-333333333333', 'view'),
  -- Sam shares UX Spec with Alex (edit)
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', '11111111-1111-4111-8111-111111111111', 'edit'),
  -- Priya shares Architecture Checklist with Alex (view)
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', '11111111-1111-4111-8111-111111111111', 'view')
ON CONFLICT (document_id, shared_with_user_id) DO UPDATE SET
  permission = EXCLUDED.permission;
