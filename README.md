# Ajaia Docs

A lightweight collaborative document editor inspired by Google Docs, built as a focused full-stack product slice with **Next.js (App Router)**, **TypeScript**, **TipTap**, **Supabase (Postgres + Storage)**, **Tailwind CSS**, and **Vitest**.

- **Live Deployment:** [https://ajaia-doc-editor-sepia.vercel.app](https://ajaia-doc-editor-sepia.vercel.app)
- **Walkthrough Video (Loom):** [https://www.loom.com/share/10210a058ea44e709c2750d3ea47c778](https://www.loom.com/share/10210a058ea44e709c2750d3ea47c778)
- **Architecture Note:** [`ARCHITECTURE.md`](./ARCHITECTURE.md)
- **AI Workflow Note:** [`AI_WORKFLOW.md`](./AI_WORKFLOW.md)
- **Submission Manifest:** [`SUBMISSION.md`](./SUBMISSION.md)
- **Walkthrough Video Link File:** [`VIDEO_LINK.txt`](./VIDEO_LINK.txt)

---

## Core Capabilities

1. **Document Creation & Rich-Text Editing**
   - Create blank documents, rename inline with validation, edit formatted content on a clean paper-width canvas, and reopen documents across reloads.
   - Supports **Headings (`H1`, `H2`, `H3`)**, **Bold**, **Italic**, **Underline**, **Bulleted Lists**, **Numbered Lists**, Undo/Redo, Clear Formatting, debounced auto-save, and explicit `Cmd/Ctrl + S` saving.
   - Content is stored as **structured TipTap JSON** (`jsonb` in Postgres) so formatting and block hierarchy survive reloads cleanly.

2. **File Upload Import (`.txt` & `.md` only)**
   - Upload a `.txt` or `.md` file (up to **2 MB**) via drag-and-drop or file picker to create a new editable document.
   - **Explicit file-type constraint:** Only `.txt` and `.md` UTF-8 text files are accepted. Other file extensions (`.pdf`, `.docx`, images, binaries) or files over 2 MB are rejected in both the UI and API with clear validation messages.
   - Raw uploaded files are archived in the private `document-uploads` Supabase Storage bucket, while `.md` headings, bold/italic/underline marks, and lists are parsed directly into structured TipTap blocks.
   - Ready-to-test sample files are included in [`samples/`](./samples/).

3. **Role-Aware Sharing & Ownership Distinction**
   - Document owners can grant or revoke access for other workspace users with **`Can edit`** or **`Can view`** permissions.
   - Clear UI distinction between **Owned by me** and **Shared with me** (`Shared · Edit` vs `Shared · View`) on both the workspace dashboard and editor header.
   - Enforced on both client and server: `View only` collaborators see a locked read-only canvas and receive `403 Forbidden` on write attempts; unshared users receive `403 Access Restricted`.

4. **Multi-Format Export & Download (`.pdf`, `.docx`, `.md`, `.txt`, `.html` & Print)**
   - Export any accessible document directly from the editor's **Export** menu (`GET /api/documents/[id]/export?format=pdf|docx|md|txt|html`) or 1-click **Download PDF** on workspace cards.
   - Includes a vector-typeset multi-page **PDF** generator (`pdf-lib`), OpenXML **Word (`.docx`)**, round-trippable **Markdown (`.md`)**, **Plain text (`.txt`)**, standalone styled **HTML (`.html`)**, and clean `@media print` support.

5. **Toggle-able 3-Pane Editor Workspace & Contextual Commenting**
   - **Left Panel:** Live **Table of contents** (`H1` / `H2` / `H3` outline with scroll tracking and jump-to-section).
   - **Right Panel:** Persistent **Comments** review threads with optional quoted editor text selections, `Open` / `All` filtering, resolve/reopen workflow, and role-enforced write access (`Owner` / `Editor` can post & resolve; `Viewer` has read-only access).
   - Both panels can be hidden or shown independently on desktop (and open as crisp slide-over drawers on mobile) for a spacious, distraction-free writing canvas.

6. **Document Version History & Non-Destructive Restore**
   - Automatic initial/autosave coalesced snapshots (3-minute window) plus explicit manual checkpoints (`Save` / `Cmd/Ctrl + S` or **Save checkpoint**).
   - Interactive 2-pane **Version history** modal (`History`) with read-only formatted snapshot preview and 1-click **Restore this version** (automatically preserving a pre-restore safety snapshot).

7. **Real-Time Collaboration Indicators**
   - Authenticated presence heartbeats (`POST`/`DELETE /api/documents/[id]/presence` with 35s TTL + `BroadcastChannel` cross-tab sync) surface active collaborators (`Editing` vs `Viewing`) in the editor header while clamping view-only users server-side so presence status cannot be spoofed.

---

## Seeded Reviewer Accounts

You can sign in with **1 click** on the landing screen (or switch accounts anytime from the top-right account switcher) or sign in via the Email + Password form:

| Name | Email | Password | Seeded State |
| :--- | :--- | :--- | :--- |
| **Alex Rivera** | `alex@ajaia-demo.dev` | `ajaia-demo-123` | Owns 2 docs (*Ajaia Q4 Product Launch Brief*, *Private Engineering Scratchpad*); shared on 2 docs |
| **Sam Chen** | `sam@ajaia-demo.dev` | `ajaia-demo-123` | Owns *Editor UX & Typography Spec*; has **Can edit** access on Alex's Launch Brief |
| **Priya Patel** | `priya@ajaia-demo.dev` | `ajaia-demo-123` | Owns *Architecture Review Checklist*; has **View only** access on Alex's Launch Brief |
| **Omar Farooq** | `omar@ajaia-demo.dev` | `ajaia-demo-123` | Starts with zero shared docs — ideal for testing new share grants & `403` access enforcement |

---

## Local Setup & Run Instructions

### Prerequisites
- **Node.js 20+** and **npm 10+**
- A free **Supabase** project (or use the zero-config local file mode below)

### Option A: Zero-Config Local Run (Fastest — No External Services Needed)

If you want to run and test the full app locally in 30 seconds without provisioning Supabase:

```bash
git clone https://github.com/imgul/ajaia-doc-editor.git
cd ajaia-doc-editor
npm install
DATA_BACKEND=local npm run dev
```

Open [http://localhost:3000](http://localhost:3000). When `DATA_BACKEND=local` is set, the server persists seeded users, documents, shares, and uploaded files under `.local-data/`.

### Option B: Full Supabase Free-Tier Setup (Production Architecture)

1. **Clone & install dependencies**
   ```bash
   git clone https://github.com/imgul/ajaia-doc-editor.git
   cd ajaia-doc-editor
   npm install
   ```

2. **Create a free Supabase project** at [https://supabase.com](https://supabase.com).

3. **Apply database schema & storage bucket**
   Open the **Supabase SQL Editor** for your project and run:
   - [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql) — creates `users`, `documents`, `document_shares`, indexes, `updated_at` trigger, RLS lockdown, and the `document-uploads` Storage bucket.
   - [`supabase/migrations/002_security_and_index_optimizations.sql`](./supabase/migrations/002_security_and_index_optimizations.sql) — adds composite indexes, normalized lowercase email invariants, and forced RLS.
   - [`supabase/seed.sql`](./supabase/seed.sql) — inserts the 4 seeded accounts, sample rich-text documents, and sharing grants.
   - [`supabase/migrations/003_comments_versions_and_presence.sql`](./supabase/migrations/003_comments_versions_and_presence.sql) — creates `document_comments`, `document_versions`, and `document_presence` with forced RLS and seeds sample comments & version history.
   - [`supabase/migrations/004_fk_indexes_and_constraints.sql`](./supabase/migrations/004_fk_indexes_and_constraints.sql) — adds foreign-key B-tree indexes on `document_comments(author_id)`, `document_versions(author_id)`, and `document_presence(user_id)`.
   - [`supabase/migrations/005_realtime_cursor_presence.sql`](./supabase/migrations/005_realtime_cursor_presence.sql) — adds per-device live cursor/selection offsets, pointer coordinates, and platform labels (`Mac`, `iPhone`, `Linux`, etc.) to `document_presence`.

4. **Configure environment variables**
   Copy `.env.example` to `.env.local` and fill in your Supabase credentials (`Project Settings -> API`):
   ```bash
   cp .env.example .env.local
   ```
   Required variables in `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   SESSION_SECRET=replace-with-any-32-char-random-secret
   ```

5. **Run the development server**
   ```bash
   npm run dev
   ```
   Visit [http://localhost:3000](http://localhost:3000).

---

## Automated Tests, Linting & Supply-Chain Audit

Run the Vitest suite (17 workflow & security tests covering document CRUD, structured JSON persistence, title/deep-tree payload validation, `owner`/`edit`/`view`/`none` sharing matrix, `.txt`/`.md` upload validation & Markdown conversion, `scrypt`/HMAC session security, sliding-window rate limiting, production error masking, multi-format export, comments, version history, and collaboration presence):

```bash
npm test
```

Run ESLint v9 + strict TypeScript static checking, supply-chain audit, and production build checks:

```bash
npm run lint
npm audit
npm run build
```

---

## Deploying to Vercel

1. Push the repository to GitHub and import it into [Vercel](https://vercel.com) (Hobby/Free tier).
2. Add the environment variables from `.env.example` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`) in **Vercel Project Settings -> Environment Variables**.
3. Deploy — Next.js App Router routes and static assets build automatically with zero paid add-ons.
