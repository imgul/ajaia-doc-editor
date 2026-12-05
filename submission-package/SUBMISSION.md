# Ajaia Assessment — Submission Manifest

- **Candidate:** Muhammad Gulzaib (`iigulzaib@gmail.com` · GitHub: [`imgul`](https://github.com/imgul))
- **Role:** AI-Native Full Stack Product Engineer — Ajaia LLC
- **Live Product URL:** [https://ajaia-doc-editor-sepia.vercel.app](https://ajaia-doc-editor-sepia.vercel.app)
- **Source Repository:** [https://github.com/imgul/ajaia-doc-editor](https://github.com/imgul/ajaia-doc-editor)
- **Google Drive Submission Folder:** [https://drive.google.com/drive/folders/12I1ji-sAuTQgFupHSLk0NJS23SNvPduK?usp=sharing](https://drive.google.com/drive/folders/12I1ji-sAuTQgFupHSLk0NJS23SNvPduK?usp=sharing)
- **Walkthrough Video (Loom):** [https://www.loom.com/share/10210a058ea44e709c2750d3ea47c778](https://www.loom.com/share/10210a058ea44e709c2750d3ea47c778)

---

## Included Deliverables

1. **Source Code** — Full Next.js 16 + TypeScript + TipTap v3 + Supabase (Postgres + Storage) + Vitest codebase (`https://github.com/imgul/ajaia-doc-editor` and zipped source archive in Google Drive).
2. **[`README.md`](./README.md)** — Local setup and run instructions (both 30-second zero-config `DATA_BACKEND=local` mode and full Supabase Free Tier setup), test commands, upload constraints, and Vercel deployment steps.
3. **[`ARCHITECTURE.md`](./ARCHITECTURE.md)** — Product prioritization rationale, deliberate scope cuts, data model, server-side security boundaries, stretch enhancements, and next 2–4 hour roadmap.
4. **[`AI_WORKFLOW.md`](./AI_WORKFLOW.md)** — Practical note detailing AI tools & skills used, where AI sped up delivery, what AI-generated patterns were modified/rejected and why, and how correctness was verified.
5. **[`SUBMISSION.md`](./SUBMISSION.md)** — Complete submission manifest, live URL, seeded test credentials, feature matrix, and scope notes.
6. **[`VIDEO_LINK.txt`](./VIDEO_LINK.txt)** — Walkthrough video URL text file.
7. **[`supabase/`](./supabase/)** — Reproducible schema & security migrations (`001_initial_schema.sql`, `002_security_and_index_optimizations.sql`, `003_comments_versions_and_presence.sql`, `004_fk_indexes_and_constraints.sql`, `005_realtime_cursor_presence.sql`) and reviewer seed script (`seed.sql`).
8. **[`samples/`](./samples/)** — Ready-to-upload `.md` and `.txt` sample files (`product-roadmap-sample.md`, `meeting-notes-sample.txt`).

---

## Live Review Credentials (Seeded Accounts)

Reviewers can enter any account in **1 click** from the landing page (and switch personas anytime via the top-right **Account Switcher**), or sign in via Email + Password:

- **Shared Review Password (all 4 accounts):** `ajaia-demo-123`
- **Account 1 (Owner):** `alex@ajaia-demo.dev` — *Alex Rivera* (owns *Ajaia Q4 Product Launch Brief* & *Private Engineering Scratchpad*; shared on 2 docs)
- **Account 2 (Editor Collaborator):** `sam@ajaia-demo.dev` — *Sam Chen* (has `Can edit` access on Alex's Launch Brief; owns *Editor UX & Typography Spec*)
- **Account 3 (Viewer Collaborator):** `priya@ajaia-demo.dev` — *Priya Patel* (has `View only` access on Alex's Launch Brief; owns *Architecture Review Checklist*)
- **Account 4 (Unshared Reviewer):** `omar@ajaia-demo.dev` — *Omar Farooq* (starts with 0 shared documents — ideal for testing new share grants and `403` access enforcement)

---

## Quick Local Run Instructions

```bash
git clone https://github.com/imgul/ajaia-doc-editor.git
cd ajaia-doc-editor
npm install

# Option A: Instant zero-config local persistence (no cloud keys needed)
DATA_BACKEND=local npm run dev

# Option B: Full Supabase Postgres + Storage (copy .env.example -> .env.local)
npm run dev

# Run automated test suite, typecheck, and production build
npm test
npm run lint
npm run build
```

---

## Suggested 3-Minute Reviewer Walkthrough

1. Open **[https://ajaia-doc-editor-sepia.vercel.app](https://ajaia-doc-editor-sepia.vercel.app)** and click **Alex Rivera** (`Enter`).
2. Observe the clear distinction between **Owned by me** and **Shared with me** (`Shared · Edit` vs `Shared · View`).
3. Open **Ajaia Q4 Product Launch Brief**:
   - Edit rich text (`H1`–`H3`, **Bold**, *Italic*, __Underline__, Bulleted & Numbered lists) and rename inline.
   - Use the left **Table of contents** side panel to jump across sections, select text in the editor to post/resolve contextual review notes in the right **Comments** panel, and toggle either panel to expand the writing canvas.
   - Inspect live collaborator presence in the header, open **History** to preview saved checkpoints or restore a prior version in 1 click, and refresh the browser to confirm structured TipTap JSON persistence.
4. Click **Export** in the header to download the document as **PDF (`.pdf`)**, **Word (`.docx`)**, **Markdown (`.md`)**, **Plain text (`.txt`)**, or **HTML (`.html`)**.
5. Click **Share** -> grant **Omar Farooq** `Can edit` or `Can view` access -> use the top-right **Account Switcher** to switch to **Priya Patel** (`View only` locked canvas, read-only comments & history) or **Omar Farooq** to verify permissions live.
6. Return to **Documents**, click **Import .txt / .md**, and upload a `.md` or `.txt` file (or try uploading an unsupported extension to verify validation feedback).

---

## Feature Status: Working, Incomplete, & Next 2–4 Hours

| Capability | Status | Notes |
| :--- | :--- | :--- |
| Create, rename, edit, save, & reopen documents | **Working** | Debounced auto-save + `Cmd/Ctrl+S` + inline rename validation |
| Rich-text formatting (`H1`–`H3`, B, I, U, bullet & numbered lists) | **Working** | Powered by TipTap v3, persisted as structured `jsonb` |
| Toggle-able Table of Contents left panel | **Working** | Live `H1`/`H2`/`H3` outline, active scroll tracking, click-to-jump |
| File upload workflow (`.txt` & `.md` -> editable doc) | **Working** | Archived in private Supabase Storage + parsed into TipTap blocks; non-`.txt`/`.md` and >2 MB rejected clearly |
| Sharing & Owned vs. Shared UI distinction | **Working** | Owner grants/updates/revokes access; clear Owned vs. Shared sections & tags |
| Stretch: Role-based sharing (`Can edit` vs `Can view`) | **Working** | Enforced across TipTap editor, comments, version restore, and server-side API routes (`403`) |
| Stretch: Export to PDF, DOCX, Markdown, TXT, & HTML | **Working** | Vector PDF (`pdf-lib`), OpenXML `.docx`, `.md`, `.txt`, `.html` + card PDF download |
| Stretch: Contextual commenting (`Comments` side panel) | **Working** | Persistent review threads with optional quoted selections, Open/All filter, resolve/reopen, and RBAC |
| Stretch: Document version history & restore | **Working** | Smart 3-minute autosave coalescing + manual checkpoints + 2-pane preview & non-destructive 1-click restore |
| Stretch: Real-time collaboration indicators | **Working** | Authenticated presence heartbeats (`Editing` vs `Viewing`) + `BroadcastChannel` sync + role clamping |
| Responsive mobile & desktop layout | **Working** | Two-tier mobile header, single-row formatting bar, and slide-over Outline/Comments drawers with zero horizontal overflow |
| Persistence across refreshes (Supabase Postgres + Storage) | **Working** | Live on free-tier Supabase (`us-east-1`) + Vercel (`iad1`) |
| Automated tests (Vitest) | **Working** | `npm test` — 13 multi-step workflow, security, outline, export, comments, versions, & presence specs passing |
| Character-level CRDT simultaneous cursors | **Intentionally Scoped Out** | Presence indicators & version history are live; Yjs CRDT character merging deferred to keep persistence lean |

### What I Would Build Next with Another 2–4 Hours
1. **Inline ProseMirror highlight marks for comments:** Visually highlight quoted text spans inside the document body and jump directly to the anchored block when clicking a comment card.
2. **Optimistic concurrency check:** Send `updated_at` / revision version on `PATCH` to detect simultaneous collaborator edits cleanly rather than last-write-wins.
3. **Side-by-side visual diff in Version History:** Render inline word/block diffs between checkpoints prior to restoring.
4. **Playwright E2E browser suite:** Add headless browser specs covering formatting toolbar, panel toggles, comments, version restore, and export downloads across desktop and mobile viewports.
