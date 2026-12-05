<a id="readme-top"></a>

<div align="center">

<img src="./docs/assets/hero-banner.svg" alt="Ajaia Docs — Full-Stack Collaborative Document Workspace" width="100%" />

<br />

### A lightweight, full-stack collaborative rich-text workspace inspired by Google Docs

Built with **Next.js 16**, **React 19**, **TypeScript 5**, **TipTap v3**, **Supabase (Postgres + Storage + Realtime)**, **Tailwind CSS v4**, and **Vitest 5**.

<p align="center">
  <a href="https://ajaia-doc-editor-sepia.vercel.app">
    <img src="https://img.shields.io/badge/Live_Product-Vercel_Production-09090B?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Deployment" />
  </a>
  <a href="https://www.loom.com/share/10210a058ea44e709c2750d3ea47c778">
    <img src="https://img.shields.io/badge/Walkthrough_Video-Loom_(3–5_min)-625DF5?style=for-the-badge&logo=loom&logoColor=white" alt="Loom Walkthrough Video" />
  </a>
  <a href="https://drive.google.com/drive/folders/12I1ji-sAuTQgFupHSLk0NJS23SNvPduK?usp=sharing">
    <img src="https://img.shields.io/badge/Submission_Folder-Google_Drive-1A73E8?style=for-the-badge&logo=googledrive&logoColor=white" alt="Google Drive Submission Folder" />
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16.5-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16.5" />
  <img src="https://img.shields.io/badge/React-19.3-149ECA?style=flat-square&logo=react&logoColor=white" alt="React 19.3" />
  <img src="https://img.shields.io/badge/TypeScript-5.8_Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/TipTap-v3_ProseMirror-18181B?style=flat-square" alt="TipTap v3" />
  <img src="https://img.shields.io/badge/Supabase-Postgres_+_RLS_+_Realtime-3ECF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Tests-19%2F19_Passing-10B981?style=flat-square&logo=vitest&logoColor=white" alt="Vitest 19/19 Passing" />
  <img src="https://img.shields.io/badge/npm_audit-0_Vulnerabilities-059669?style=flat-square&logo=npm&logoColor=white" alt="0 Vulnerabilities" />
</p>

<p align="center">
  <a href="#deliverables"><strong>📦 Deliverables</strong></a> ·
  <a href="#product-tour"><strong>🖼️ Product Tour</strong></a> ·
  <a href="#features"><strong>✨ Features</strong></a> ·
  <a href="#architecture"><strong>🏗️ Architecture</strong></a> ·
  <a href="#demo-accounts"><strong>🔑 Demo Accounts</strong></a> ·
  <a href="#quick-start"><strong>🚀 Quick Start</strong></a> ·
  <a href="#api-reference"><strong>🔌 API Reference</strong></a> ·
  <a href="#quality-gates"><strong>🛡️ Quality Gates</strong></a>
</p>

</div>

---

<details open>
<summary><strong>🧭 Table of Contents</strong></summary>

1. [Assessment Deliverables & Submission Package](#deliverables)
2. [Visual Product Tour](#product-tour)
3. [Core Product Capabilities](#features)
4. [System Architecture & Data Model](#architecture)
5. [Repository Structure](#repo-structure)
6. [Seeded Reviewer Accounts & 60-Second Verification](#demo-accounts)
7. [Quick Start & Local Setup](#quick-start)
   - [Option A — Zero-Config Local Mode (30 Seconds)](#option-a-local)
   - [Option B — Full Supabase Cloud Setup](#option-b-supabase)
8. [REST API Reference](#api-reference)
9. [Security, Testing & Quality Gates](#quality-gates)
10. [Deploying to Vercel](#deployment)
11. [Troubleshooting & FAQ](#faq)

</details>

---

<a id="deliverables"></a>

## 📦 Assessment Deliverables & Submission Package

All required assessment artifacts are hosted live **and** stored directly inside this repository (both at the repository root and bundled in [`submission-package/`](./submission-package/) for single-folder archival):

| Artifact | Status | Location / Link | Purpose |
| :--- | :---: | :--- | :--- |
| **🌐 Live Deployed App** | ![Ready](https://img.shields.io/badge/Status-LIVE-10B981?style=flat-square) | [ajaia-doc-editor-sepia.vercel.app](https://ajaia-doc-editor-sepia.vercel.app) | Production Next.js 16 + Supabase workspace |
| **🎬 Walkthrough Video** | ![Recorded](https://img.shields.io/badge/Loom-Public-625DF5?style=flat-square) | [loom.com/share/10210a058ea44e709c2750d3ea47c778](https://www.loom.com/share/10210a058ea44e709c2750d3ea47c778) | 3–5 min product, architecture & trade-off demo |
| **📁 Google Drive Folder** | ![Shared](https://img.shields.io/badge/Access-Shared-1A73E8?style=flat-square) | [Google Drive Submission Folder](https://drive.google.com/drive/folders/12I1ji-sAuTQgFupHSLk0NJS23SNvPduK?usp=sharing) | Archival submission bundle for reviewers |
| **🗂️ In-Repo Bundle** | ![Tracked](https://img.shields.io/badge/Repo-Tracked-18181B?style=flat-square) | [`submission-package/`](./submission-package/) | Ready-to-upload Drive package + clean source `.zip` |
| **📋 Submission Manifest** | ![Docs](https://img.shields.io/badge/Doc-Markdown-52525B?style=flat-square) | [`SUBMISSION.md`](./SUBMISSION.md) | Reviewer checklist, links & test accounts |
| **🏛️ Architecture Note** | ![Docs](https://img.shields.io/badge/Doc-Markdown-52525B?style=flat-square) | [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Scope decisions, data model & next 2–4h roadmap |
| **🤖 AI Workflow Note** | ![Docs](https://img.shields.io/badge/Doc-Markdown-52525B?style=flat-square) | [`AI_WORKFLOW.md`](./AI_WORKFLOW.md) | AI tools/skills used, rejected assumptions & verification |
| **🔗 Video Link Manifest** | ![Docs](https://img.shields.io/badge/Doc-Plain_Text-52525B?style=flat-square) | [`VIDEO_LINK.txt`](./VIDEO_LINK.txt) | Standalone URL file for Loom, Live App & Drive |

<div align="right"><a href="#readme-top">↑ Back to top</a></div>

---

<a id="product-tour"></a>

## 🖼️ Visual Product Tour

### 1. 3-Pane Collaborative Editor with Real-Time Multi-Device Colored Cursors
> Monochrome distraction-free toolbar paired with **live colored collaborator carets, selection highlights, floating pointer overlays, and device badges (`Mac`, `iPhone`, `Linux`)**, alongside toggle-able **Document Outline** and **Contextual Comments** drawers.

<p align="center">
  <img src="./docs/assets/editor-preview.svg" alt="3-Pane Collaborative Rich-Text Editor with Live Multi-Device Cursors, Outline, and Comments" width="100%" />
</p>

### 2. Workspace Dashboard, `.txt`/`.md` Upload & Role-Based Sharing
> Clear distinction between **Owned by me** and **Shared with me (`Shared · Edit` / `Shared · View`)**, strict UTF-8 `.txt`/`.md` upload validation, granular RBAC modal, version history restore, and 5 export targets.

<p align="center">
  <img src="./docs/assets/workspace-and-sharing.svg" alt="Workspace Dashboard, File Upload Validation, Role-Based Access Control, and Export Formats" width="100%" />
</p>

<div align="right"><a href="#readme-top">↑ Back to top</a></div>

---

<a id="features"></a>

## ✨ Core Product Capabilities

| Capability | Category | Highlights |
| :--- | :---: | :--- |
| **📝 Structured Rich-Text Editor** | ![Core](https://img.shields.io/badge/Core-18181B?style=flat-square) | Headings (`H1`–`H3`), **Bold**, *Italic*, <u>Underline</u>, Bullet & Numbered Lists, Undo/Redo, Clear Formatting, inline title rename, debounced auto-save, and `Cmd/Ctrl + S` manual checkpoints. Stored as structured **TipTap JSON (`jsonb`)**. |
| **📤 `.txt` & `.md` Upload Import** | ![Validated](https://img.shields.io/badge/Validated-059669?style=flat-square) | Drag-and-drop or file picker import up to **2 MB**. Enforces strict UTF-8 `.txt`/`.md` validation in both client & API (rejects `.pdf`, `.docx`, binaries, or oversized payloads), archives raw uploads in private Storage, and parses Markdown into structured TipTap blocks. |
| **🔐 Role-Based Sharing (RBAC)** | ![Security](https://img.shields.io/badge/RBAC-2563EB?style=flat-square) | Owners grant/revoke **`Can edit`** or **`Can view`** access. Distinct `Owner`, `Shared · Edit`, and `Shared · View` badges; `View only` locks the editor canvas and enforces server-side `403 Forbidden` on write attempts. |
| **⚡ Live Multi-Device Cursors** | ![Realtime](https://img.shields.io/badge/Realtime-9333EA?style=flat-square) | Sub-50ms Supabase WebSocket broadcast + `BroadcastChannel` + 35s HTTP heartbeat fallback. Renders remote carets, text selection highlights, floating mouse pointers, and colored user/device badges (`Mac`, `iPhone`, `Linux`) across desktop and mobile Safari. |
| **💬 Contextual Comments & TOC** | ![Workflow](https://img.shields.io/badge/Workflow-0D9488?style=flat-square) | Collapsible left **Table of Contents** (`H1`–`H3` scroll spy & jump-to-heading) and right **Comments** thread drawer with quoted editor text selections, `Open`/`All` filter, and resolve/reopen workflow. |
| **🕒 Version History & Restore** | ![Safety](https://img.shields.io/badge/History-D97706?style=flat-square) | 3-minute coalesced autosave snapshots + manual checkpoints (`Save` / `Cmd/Ctrl + S`). Two-pane **History** preview modal with non-destructive 1-click **Restore** (automatically saves a pre-restore backup checkpoint). |
| **📥 5-Format Document Export** | ![Export](https://img.shields.io/badge/5_Formats-4F46E5?style=flat-square) | Server-generated vector **PDF** (`pdf-lib`), OpenXML **Word (`.docx`)** (`fflate`), round-trippable **Markdown (`.md`)**, **Plain Text (`.txt`)**, standalone **HTML (`.html`)**, and `@media print` stylesheet support. |

<div align="right"><a href="#readme-top">↑ Back to top</a></div>

---

<a id="architecture"></a>

## 🏗️ System Architecture & Data Model

<p align="center">
  <img src="./docs/assets/architecture-diagram.svg" alt="Ajaia Docs Full-Stack System Architecture Diagram" width="100%" />
</p>

### Database Schema (`Supabase Postgres 17` — Forced RLS on All 6 Tables)

| Table / Bucket | Primary Key / Indexes | Role in System |
| :--- | :--- | :--- |
| `users` | `id (uuid)`, `lower(email)` unique index | Workspace accounts with `scrypt` salted password hashes |
| `documents` | `id (uuid)`, `(owner_id, updated_at desc)` | Structured `jsonb` TipTap AST, title, source metadata & timestamps |
| `document_shares` | `(document_id, user_id)` unique, `user_id` | Collaborator permissions (`edit` \| `view`) managed by document owner |
| `document_comments` | `id (uuid)`, `(document_id, created_at)`, `author_id` | Anchored review threads, quoted text excerpts & resolved state |
| `document_versions` | `id (uuid)`, `(document_id, created_at desc)`, `author_id` | Immutable `jsonb` document snapshots for preview & non-destructive restore |
| `document_presence` | `(document_id, user_id, client_id)`, `last_seen_at` | Multi-device presence TTL, ProseMirror selection offsets & device platform |
| `document-uploads` | Private Supabase Storage bucket | Raw archived `.txt` and `.md` source files |

> 📖 For deep-dive trade-offs, security posture, and what we would build in the next 2–4 hours, see **[`ARCHITECTURE.md`](./ARCHITECTURE.md)**.

<div align="right"><a href="#readme-top">↑ Back to top</a></div>

---

<a id="repo-structure"></a>

## 📂 Repository Structure

```text
ajaia-doc-editor/
├── docs/assets/                        # Self-hosted vector SVG banners, UI previews & architecture diagrams
│   ├── hero-banner.svg                 # README hero header banner
│   ├── editor-preview.svg              # 3-pane editor + live colored collaborator cursors preview
│   ├── workspace-and-sharing.svg       # Dashboard, .txt/.md upload & RBAC sharing preview
│   └── architecture-diagram.svg        # End-to-end Next.js 16 + Supabase Realtime & RLS diagram
├── submission-package/                 # Ready-to-upload assessment package mirrored in Git
│   ├── ajaia-doc-editor-source.zip     # Clean runnable source archive (no node_modules/.next/secrets)
│   ├── SUBMISSION.md                   # Complete submission manifest & reviewer guide
│   ├── VIDEO_LINK.txt                  # Public Loom walkthrough video URL + live deployment links
│   ├── README.md                       # Setup, architecture & verification documentation
│   ├── ARCHITECTURE.md                 # Prioritization, schema & security trade-off write-up
│   └── AI_WORKFLOW.md                  # AI workflow, skills & verification engineering notes
├── samples/                            # Sample UTF-8 files for testing .md and .txt import
│   ├── product-roadmap-sample.md       # Structured Markdown sample (H1–H3, bold/italic, lists)
│   └── meeting-notes-sample.txt        # Plain-text notes sample
├── supabase/
│   ├── migrations/                     # Ordered idempotent SQL migrations (001 through 005)
│   └── seed.sql                        # 4 demo accounts, sample documents & permission grants
├── src/
│   ├── app/                            # Next.js 16 App Router pages & REST API route handlers
│   │   ├── api/auth/                   # login, logout, me (HMAC-SHA256 HttpOnly cookie auth)
│   │   ├── api/documents/              # list/create, .txt/.md upload, [id] CRUD, shares, export,
│   │   │                               # comments, versions/restore & multi-device presence
│   │   └── documents/[id]/             # Authenticated collaborative document editor route
│   ├── components/                     # Monochrome UI components, TipTap editor & ProseMirror cursors
│   ├── lib/                            # Auth, RBAC, validation, exporters, realtime cursor hook & stores
│   └── __tests__/                      # 19 Vitest end-to-end workflow, RBAC & security tests
├── ARCHITECTURE.md                     # Architectural & prioritization write-up
├── AI_WORKFLOW.md                      # AI-assisted engineering workflow note
├── SUBMISSION.md                       # Root assessment submission manifest
├── VIDEO_LINK.txt                      # Root walkthrough video link file
└── README.md                           # You are here
```

<div align="right"><a href="#readme-top">↑ Back to top</a></div>

---

<a id="demo-accounts"></a>

## 🔑 Seeded Reviewer Accounts & 60-Second Verification

Sign in with **1 click** from the landing page (or switch users anytime via the top-right account switcher), or use the Email + Password form:

| Reviewer Persona | Email | Password | Pre-Seeded Access State |
| :--- | :--- | :--- | :--- |
| **Alex Rivera** *(Primary Owner)* | `alex@ajaia-demo.dev` | `ajaia-demo-123` | Owns *Ajaia Q4 Product Launch Brief* & *Private Engineering Scratchpad*; shared on 2 docs |
| **Sam Chen** *(Editor Collaborator)* | `sam@ajaia-demo.dev` | `ajaia-demo-123` | Owns *Editor UX & Typography Spec*; has **`Can edit`** access on Alex's Launch Brief |
| **Priya Patel** *(Viewer Collaborator)* | `priya@ajaia-demo.dev` | `ajaia-demo-123` | Owns *Architecture Review Checklist*; has **`View only`** access on Alex's Launch Brief |
| **Omar Farooq** *(Unshared User)* | `omar@ajaia-demo.dev` | `ajaia-demo-123` | Starts with zero shared docs — ideal for testing new share grants & `403` access enforcement |

<details>
<summary><strong>⚡ Click to expand: 60-Second Reviewer Walkthrough Checklist</strong></summary>

1. **Rich-Text Persistence:** Sign in as **Alex Rivera**, open *Ajaia Q4 Product Launch Brief*, format text (`H1`–`H3`, Bold, Italic, Underline, Lists), press `Cmd/Ctrl + S`, and reload to verify structured JSON persistence.
2. **Real-Time Multi-Device Cursors:** Open the same document in a second browser window (or on your phone) signed in as **Sam Chen** — move the cursor or highlight text to watch **colored collaborator carets, selection highlights, and device labels (`Mac`, `iPhone`, `Linux`)** update live.
3. **Role Enforcement (`Can edit` vs `Can view` vs `403`):** Switch to **Priya Patel** to confirm the locked `View only` banner, then switch to **Omar Farooq** and visit the same document URL directly to verify the `403 Access Restricted` state.
4. **`.txt` / `.md` Import Validation:** Click **Upload `.txt`/`.md`** on the dashboard and drop [`samples/product-roadmap-sample.md`](./samples/product-roadmap-sample.md) to create a formatted document; try uploading any unsupported extension (e.g., `.pdf` or `.png`) to verify clean rejection.
5. **Comments, Version Restore & Export:** Highlight text to post a **Comment**, open **History** to preview and restore an earlier checkpoint, and click **Export ▾** to download **PDF**, **Word (`.docx`)**, **Markdown**, **TXT**, or **HTML**.

</details>

<div align="right"><a href="#readme-top">↑ Back to top</a></div>

---

<a id="quick-start"></a>

## 🚀 Quick Start & Local Setup

### Prerequisites
- **Node.js `20+`** and **npm `10+`**
- *(Optional)* A free [Supabase](https://supabase.com) project if running against cloud Postgres + Storage + Realtime

<a id="option-a-local"></a>

### Option A: Zero-Config Local Mode (Fastest — 30 Seconds, No External Services)

Run the entire workspace locally with seeded accounts, documents, shares, comments, version history, and file uploads persisted automatically under `.local-data/`:

```bash
git clone https://github.com/imgul/ajaia-doc-editor.git
cd ajaia-doc-editor
npm install
DATA_BACKEND=local npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** in your browser.

---

<a id="option-b-supabase"></a>

### Option B: Full Supabase Free-Tier Setup (Production Architecture)

1. **Clone & install dependencies**
   ```bash
   git clone https://github.com/imgul/ajaia-doc-editor.git
   cd ajaia-doc-editor
   npm install
   ```

2. **Create a free Supabase project** at [supabase.com](https://supabase.com) and run the SQL files in order in the **Supabase SQL Editor**:

   | Step | SQL File | What It Provisions |
   | :---: | :--- | :--- |
   | `1` | [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql) | `users`, `documents`, `document_shares`, triggers, RLS & `document-uploads` bucket |
   | `2` | [`supabase/migrations/002_security_and_index_optimizations.sql`](./supabase/migrations/002_security_and_index_optimizations.sql) | Composite indexes, lowercase email invariants & forced RLS |
   | `3` | [`supabase/seed.sql`](./supabase/seed.sql) | 4 seeded reviewer accounts, rich-text documents & sharing grants |
   | `4` | [`supabase/migrations/003_comments_versions_and_presence.sql`](./supabase/migrations/003_comments_versions_and_presence.sql) | `document_comments`, `document_versions` & `document_presence` + seed history |
   | `5` | [`supabase/migrations/004_fk_indexes_and_constraints.sql`](./supabase/migrations/004_fk_indexes_and_constraints.sql) | Foreign-key B-tree indexes on author/user columns |
   | `6` | [`supabase/migrations/005_realtime_cursor_presence.sql`](./supabase/migrations/005_realtime_cursor_presence.sql) | Multi-device `client_id`, selection offsets, pointer coords & device labels |

3. **Configure `.env.local`**
   ```bash
   cp .env.example .env.local
   ```

   | Variable | Scope | Description |
   | :--- | :---: | :--- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Client + Server | Supabase project URL (`https://<project-ref>.supabase.co`) |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client + Server | Public anon key (enables low-latency WebSocket cursor broadcast) |
   | `SUPABASE_SERVICE_ROLE_KEY` | Server Only | Service-role key used exclusively inside server-side API routes |
   | `SESSION_SECRET` | Server Only | 32+ character secret used to sign `HttpOnly` HMAC-SHA256 session cookies |

4. **Start the development server**
   ```bash
   npm run dev
   ```
   Open **[http://localhost:3000](http://localhost:3000)**.

<div align="right"><a href="#readme-top">↑ Back to top</a></div>

---

<a id="api-reference"></a>

## 🔌 REST API Reference

Every endpoint authenticates the caller via the signed `HttpOnly` session cookie, enforces sliding-window rate limits, and validates document-level RBAC on the server:

| Endpoint | Methods | Access Requirement | Description |
| :--- | :---: | :---: | :--- |
| `/api/auth/login` | `POST` | Public *(Rate-limited)* | Authenticates email/password or 1-click demo persona; issues `HttpOnly` cookie |
| `/api/auth/logout` | `POST` | Authenticated / Public | Clears the active session cookie |
| `/api/auth/me` | `GET` | Authenticated | Returns active user profile + available demo personas |
| `/api/documents` | `GET`, `POST` | Authenticated | Lists owned & shared documents (`GET`) or creates a blank document (`POST`) |
| `/api/documents/upload` | `POST` | Authenticated | Validates & imports UTF-8 `.txt` or `.md` file (`≤ 2 MB`) into structured TipTap AST |
| `/api/documents/[id]` | `GET`, `PATCH`, `DELETE` | `View+` / `Edit+` / `Owner` | Reads document, auto-saves/checkpoints content (`Edit+`), or deletes (`Owner`) |
| `/api/documents/[id]/shares` | `GET`, `POST`, `DELETE` | `Owner` *(Write)* | Lists collaborators or grants/updates/revokes `edit` and `view` permissions |
| `/api/documents/[id]/export` | `GET` | `View+` | Generates downloadable `pdf`, `docx`, `md`, `txt`, or `html` file |
| `/api/documents/[id]/comments` | `GET`, `POST` | `View+` / `Edit+` | Lists document comments (`View+`) or posts an anchored comment (`Edit+`) |
| `/api/documents/[id]/comments/[commentId]` | `PATCH`, `DELETE` | `Edit+` / Author / `Owner` | Resolves/reopens a comment thread or deletes a comment |
| `/api/documents/[id]/versions` | `GET`, `POST` | `View+` / `Edit+` | Lists snapshots (`View+`) or creates an explicit manual checkpoint (`Edit+`) |
| `/api/documents/[id]/versions/[versionId]/restore` | `POST` | `Edit+` | Non-destructively restores a historical snapshot (auto-saves pre-restore state) |
| `/api/documents/[id]/presence` | `GET`, `POST`, `DELETE` | `View+` | Syncs multi-device collaborator presence, cursor offsets & device badges |

<div align="right"><a href="#readme-top">↑ Back to top</a></div>

---

<a id="quality-gates"></a>

## 🛡️ Security, Testing & Quality Gates

| Gate | Command | Status | Coverage Summary |
| :--- | :--- | :---: | :--- |
| **Workflow & Security Suite** | `npm test` | ![19 Passed](https://img.shields.io/badge/19_Passed-10B981?style=flat-square) | Document CRUD, JSON AST validation, `owner`/`edit`/`view`/`none` RBAC matrix, `.txt`/`.md` import & rejection, HMAC tampering, rate limiting, error masking, exports, comments, version restore & multi-device cursors |
| **Lint + Strict Typecheck** | `npm run lint` | ![Clean](https://img.shields.io/badge/0_Errors-10B981?style=flat-square) | ESLint v10 + `tsc --noEmit` strict mode across `src/` |
| **Combined CI Check** | `npm run check` | ![Passing](https://img.shields.io/badge/Passing-10B981?style=flat-square) | Runs `eslint`, `tsc --noEmit`, and `vitest run` sequentially |
| **Supply-Chain Audit** | `npm audit` | ![0 Vulns](https://img.shields.io/badge/0_Vulnerabilities-10B981?style=flat-square) | Zero known high/moderate/low dependency vulnerabilities |
| **Production Build** | `npm run build` | ![Ready](https://img.shields.io/badge/Next.js_16.5-10B981?style=flat-square) | Turbopack production bundle & route compilation verification |

```bash
# Run all lint, strict TypeScript, and Vitest checks in one command:
npm run check

# Run supply-chain security audit & production build:
npm audit && npm run build
```

<div align="right"><a href="#readme-top">↑ Back to top</a></div>

---

<a id="deployment"></a>

## ☁️ Deploying to Vercel

1. Push the repository to GitHub and import it into **[Vercel](https://vercel.com)** (Hobby / Free tier).
2. Add the 4 environment variables from [`.env.example`](./.env.example) (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`) under **Project Settings → Environment Variables**.
3. Trigger **Deploy** — Next.js 16 App Router API routes, static assets, and Supabase Realtime collaboration work out-of-the-box with zero paid add-ons.

---

<a id="faq"></a>

## ❓ Troubleshooting & FAQ

<details>
<summary><strong>Why are `.pdf`, `.docx`, or image uploads rejected in the Upload modal?</strong></summary>

By product specification, file import intentionally accepts **UTF-8 `.txt` and `.md` files up to 2 MB** only so imported documents cleanly convert into editable rich-text blocks without lossy OCR or binary parsing. You can **export** any document *out* to `.pdf`, `.docx`, `.md`, `.txt`, or `.html` from the editor's **Export ▾** menu.

</details>

<details>
<summary><strong>Can I test real-time cursors locally without configuring Supabase?</strong></summary>

Yes! In `DATA_BACKEND=local` mode, open the same document in two browser windows (or two profiles) on `http://localhost:3000` — `BroadcastChannel` (same browser) and the `/api/documents/[id]/presence` polling transport automatically sync active collaborators, carets, and device badges. On production (`Vercel + Supabase`), WebSocket Broadcast (`doc-cursors:<id>`) delivers sub-50ms cross-device updates across MacBook, iPhone, and Linux.

</details>

---

<div align="center">
  <sub>Designed &amp; engineered by <strong>Muhammad Gulzaib</strong> (<a href="https://github.com/imgul">@imgul</a>) for the Ajaia Full Stack Product Engineer Assessment.</sub><br />
  <a href="#readme-top"><strong>↑ Back to top</strong></a>
</div>
