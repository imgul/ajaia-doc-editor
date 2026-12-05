# Architecture & Product Prioritization Note

## 1. Product Goal & Prioritization Philosophy

The goal within a strict ~4-hour timebox was not to clone Google Docs' surface area, but to ship a **coherent, trustworthy collaborative document workflow** end to end: authoring structured rich text, importing text/Markdown files into editable documents, sharing across distinct accounts with enforced permissions, and persisting everything reliably on zero-cost infrastructure.

### Priority Order Executed
1. **Core authoring & persistence loop:** Create, rename, format, auto-save/manual-save, and reopen structured rich-text documents without losing formatting.
2. **Practical file import (`.txt` & `.md`):** Upload plain text or Markdown files into Supabase Storage and convert them into native editable document blocks.
3. **Working access-control & sharing model:** Explicit ownership vs. collaborator access (`Can edit` / `Can view`), visible UI badges, and 1-click reviewer account switching to make multi-user testing effortless.
4. **Verification & deployment:** Automated Vitest coverage on core workflows + live Vercel + Supabase deployment.

---

## 2. Deliberate Scope Cuts (and Why)

| Deprioritized Feature | Why We Cut It |
| :--- | :--- |
| **Character-level CRDT co-editing / live caret cursors (Yjs / WebSockets)** | Full ProseMirror CRDT state merge requires dedicated Yjs rooms and operational-transform cursor overlays beyond a focused MVP slice. Instead, we shipped lightweight authenticated **real-time collaboration indicators** (`Editing` vs `Viewing` presence heartbeats + `BroadcastChannel` sync) paired with **version history checkpoints** so collaborators have live awareness and safe rollback without CRDT complexity. |
| **Enterprise auth flows (OAuth, magic links, password reset emails)** | Requiring reviewers to verify real email addresses or create multiple inboxes adds friction when testing sharing. Seeded accounts with real `scrypt` password verification + 1-click account switching let reviewers test 4 distinct personas in seconds. |
| **Complex binary imports (`.docx`, `.pdf`, inline images)** | Reliable `.docx`/`.pdf` layout extraction is brittle and heavy. Restricting uploads explicitly to UTF-8 `.txt` and `.md` files (max 2 MB) delivers deterministic, lossless block conversion into TipTap JSON. |

### Shipped Stretch Enhancements
Once all core requirements were solid and verified, we layered in all five optional stretch capabilities cleanly:
1. **Role-based sharing permissions (`Can edit` vs. `Can view`):**
   - Owners choose `Can edit` or `Can view` when granting or updating collaborator access.
   - `Can view` collaborators get a read-only TipTap canvas with formatting controls hidden, and server `PATCH` / `DELETE` / `POST` mutation endpoints reject unauthorized writes with `403 Forbidden`.
2. **Export to PDF, Markdown, Word (`.docx`), Plain Text, and HTML:**
   - Authenticated server endpoint (`GET /api/documents/[id]/export?format=pdf|docx|md|txt|html`) plus an **Export** menu in the editor (which flushes unsaved edits before downloading) and 1-click **Download PDF** on workspace cards.
   - Uses `pdf-lib` for multi-page vector PDF typesetting and `fflate` for OpenXML `.docx` generation, alongside lossless `.md` round-tripping.
3. **Contextual Commenting (`Comments` right-hand side panel):**
   - Persistent `document_comments` threads supporting optional quoted editor text selections, `Open` / `All` thread filters, resolve/reopen toggles, and role-enforced permissions (`Owner`/`Editor` can post & resolve; `Viewer` has read-only access; comment author or document owner can delete).
4. **Document Version History & Non-Destructive Restore:**
   - Persistent `document_versions` snapshots with smart 3-minute autosave coalescing, explicit manual checkpoints (`Save` / `Cmd/Ctrl+S` or **Save checkpoint**), read-only formatted snapshot preview, and 1-click **Restore this version** (which saves a `"Before restore"` safety checkpoint first).
5. **Real-Time Collaboration Indicators & Responsive 3-Pane Workspace:**
   - Authenticated presence heartbeats (`document_presence` with 35s TTL + `BroadcastChannel` instant local-tab sync) showing active collaborators (`Editing` vs `Viewing`) in a monochrome header bar, paired with toggle-able **Table of contents** and **Comments** panels (desktop columns + `< lg` mobile drawers).

---

## 3. Stack & Infrastructure Choices

- **Next.js 16 (App Router) + React 19 + TypeScript:** Co-locates server-rendered pages and authenticated REST Route Handlers in a single deployable unit on Vercel's Free Hobby tier.
- **TipTap v3 (`@tiptap/react` + `@tiptap/starter-kit`):** Provides battle-tested ProseMirror schema validation for headings (`H1`–`H3`), bold, italic, underline, and bulleted/numbered lists so engineering time went into product flow rather than `contentEditable` edge cases.
- **Structured JSON (`jsonb`) over raw HTML:** Editor content is stored as TipTap ProseMirror JSON rather than HTML strings. This eliminates XSS sanitization pitfalls, preserves semantic block structure, and enables clean server-side plain-text snippet extraction and word/character counting.
- **Supabase Free Tier (Postgres + Storage) in `us-east-1`:** Co-located with Vercel's `iad1` serverless region for low-latency queries, zero reviewer cost, and native relational constraints (`CASCADE` deletes, `UNIQUE (document_id, shared_with_user_id)`).
- **Repository Adapter (`DocumentStore` interface):** `SupabaseDocumentStore` powers production, while `InMemoryDocumentStore` / `LocalFileDocumentStore` implement the exact same interface for fast deterministic Vitest runs and optional zero-config local evaluation (`DATA_BACKEND=local`).

---

## 4. Data Model

Defined in [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql), [`002_security_and_index_optimizations.sql`](./supabase/migrations/002_security_and_index_optimizations.sql), and [`003_comments_versions_and_presence.sql`](./supabase/migrations/003_comments_versions_and_presence.sql):

- **`public.users`**
  - `id (uuid PK)`, `email (text unique, lowercase invariant)`, `name (text)`, `role_title (text)`, `avatar_color (text)`, `password_hash (text, scrypt)`, `created_at (timestamptz)`
- **`public.documents`**
  - `id (uuid PK)`, `title (text, 1..200 chars)`, `content (jsonb, TipTap doc)`, `owner_id (uuid FK -> users.id ON DELETE CASCADE)`, `source_file_name (text nullable)`, `source_file_path (text nullable)`, `created_at`, `updated_at`
- **`public.document_shares`**
  - `id (uuid PK)`, `document_id (uuid FK -> documents.id ON DELETE CASCADE)`, `shared_with_user_id (uuid FK -> users.id ON DELETE CASCADE)`, `permission ('view' | 'edit')`, `created_at`
  - `UNIQUE (document_id, shared_with_user_id)` enables idempotent permission updates (`upsert`).
- **`public.document_comments`**
  - `id (uuid PK)`, `document_id (uuid FK -> documents.id ON DELETE CASCADE)`, `author_id (uuid FK -> users.id ON DELETE CASCADE)`, `body (text, 1..2000 chars)`, `quoted_text (text nullable, <=280 chars)`, `resolved (boolean)`, `created_at`, `updated_at`
- **`public.document_versions`**
  - `id (uuid PK)`, `document_id (uuid FK -> documents.id ON DELETE CASCADE)`, `author_id (uuid FK -> users.id ON DELETE CASCADE)`, `title (text)`, `content (jsonb)`, `snippet (text)`, `word_count (int)`, `reason (text)`, `created_at`
- **`public.document_presence`**
  - Composite PK `(document_id, user_id, tab_id)` with `status ('viewing' | 'editing')` and `last_seen_at (timestamptz)` (35s server TTL).
- **Supabase Storage (`document-uploads` bucket)**
  - Private bucket (2 MB cap) archiving raw uploaded `.txt` and `.md` files under `<owner_id>/<timestamp>-<filename>`, cleaned up automatically when the parent document is deleted.

---

## 5. Security & Access Control Model

Because authentication uses seeded accounts rather than Supabase GoTrue JWTs in the browser, **exposing direct client-side Supabase `anon` queries would allow anyone in DevTools to bypass sharing rules.** Instead:
1. **Row Level Security (RLS)** is enabled on `users`, `documents`, and `document_shares` with no permissive `anon` policies, locking down public PostgREST access completely.
2. Sessions use **HMAC-SHA256 signed `HttpOnly` cookies** (`ajaia_session`).
3. Every Next.js Route Handler authenticates the session cookie on the server and runs centralized access checks (`src/lib/access.ts`) before executing queries with the server-only `SUPABASE_SERVICE_ROLE_KEY`:
   - `none` -> `403 Forbidden` on read/write/share/delete
   - `view` -> read allowed; `403 Forbidden` on update/share/delete
   - `edit` -> read + title/content update allowed; `403 Forbidden` on share/delete
   - `owner` -> full CRUD + share grant/update/revoke

---

## 6. What Is Complete vs. Next 2–4 Hours

### Working End-to-End Today
- Create, rename, rich-text format (`H1`–`H3`, bold, italic, underline, bullet & numbered lists), auto-save, `Cmd/Ctrl+S` save, delete, and reopen documents across browser refreshes.
- Toggle-able 3-pane editor layout (and responsive mobile slide-over drawers) with a live **Table of contents** outline on the left and persistent **Comments** review threads (optional quoted selections + resolve/reopen) on the right.
- **Document version history** (`History`) with automatic 3-minute autosave coalescing, manual checkpoints, read-only snapshot preview, and non-destructive 1-click **Restore this version**.
- **Real-time collaboration indicators** showing active `Editing` / `Viewing` collaborators across sessions and tabs with server-enforced role clamping.
- Upload `.txt` and `.md` files (with extension, size, empty-file, and binary null-byte validation) -> archive in Supabase Storage -> convert into structured editable TipTap documents.
- Export any accessible document as **PDF (`.pdf`)**, **Word (`.docx`)**, **Markdown (`.md`)**, **Plain text (`.txt`)**, or **HTML (`.html`)**, plus clean `@media print` support.
- Share documents with `Can edit` or `Can view` permissions, update permissions, revoke access, and view clear Owned vs. Shared distinctions across 4 seeded personas.

### Incomplete / Scoped-Out Surface
- **Character-level CRDT simultaneous co-editing & inline ProseMirror highlight ranges:** Multi-user presence (`Editing` / `Viewing`) and version restore are live, while character-by-character Yjs CRDT merging and inline ProseMirror mark decorations remain intentionally scoped out to keep persistence simple and deterministic.

### What I Would Build Next with Another 2–4 Hours
1. **Inline ProseMirror range marks for comments:** Highlight quoted passages directly inside the editor canvas and scroll to the anchored paragraph on click.
2. **Optimistic concurrency / conflict detection:** Include `updated_at` (or an integer `version` column) on `PATCH /api/documents/[id]` so two editors saving simultaneously get a clean merge/diff prompt instead of last-write-wins overwrite.
3. **Side-by-side visual diff in Version History:** Highlight block-level additions/deletions when comparing any two checkpoints before restoring.
4. **Playwright browser E2E suite:** Complement the 13 Vitest domain/store/export/collab specs with headless browser tests across desktop and 375px mobile viewports.
