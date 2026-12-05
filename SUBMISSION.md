# Ajaia Assessment — Submission Manifest

- **Candidate:** Gul Zaib (`imgul`)
- **Role:** Full Stack Product Engineer — Ajaia.ai (Ajaia LLC)
- **Live Product URL:** [https://ajaia-doc-editor-sepia.vercel.app](https://ajaia-doc-editor-sepia.vercel.app)
- **Source Repository:** [https://github.com/imgul/ajaia-doc-editor](https://github.com/imgul/ajaia-doc-editor)

---

## Included Deliverables

1. **Source Code** — Full Next.js + TypeScript + TipTap + Supabase + Vitest codebase (in repository and `ajaia-doc-editor-source.zip` in the Google Drive folder).
2. **[`README.md`](./README.md)** — Local setup and run instructions (both 30-second zero-config mode and full Supabase Free Tier setup), test commands, upload constraints, and Vercel deployment steps.
3. **[`ARCHITECTURE.md`](./ARCHITECTURE.md)** — Product prioritization rationale, deliberate scope cuts, data model, server-side security boundaries, single optional stretch, and next 2–4 hour roadmap.
4. **[`AI_WORKFLOW.md`](./AI_WORKFLOW.md)** — Practical note detailing AI tools used, where AI sped up delivery, what AI-generated patterns were modified/rejected and why, and how correctness was verified.
5. **[`SUBMISSION.md`](./SUBMISSION.md)** — This manifest of included materials, test credentials, and feature status.
6. **[`VIDEO_LINK.txt`](./VIDEO_LINK.txt)** — Link to the 3–5 minute walkthrough video.
7. **[`supabase/`](./supabase/)** — Reproducible schema migration (`001_initial_schema.sql`) and reviewer seed script (`seed.sql`).
8. **[`samples/`](./samples/)** — Sample `.md` and `.txt` files for immediate upload testing.

---

## Live Review Credentials (Seeded Accounts)

Reviewers can enter any account in **1 click** from the landing page (and switch personas anytime via the top-right **Account Switcher**), or sign in with email and password:

- **Shared Review Password (all accounts):** `ajaia-demo-123`
- **Account 1 (Owner):** `alex@ajaia-demo.dev` — *Alex Rivera* (owns *Ajaia Q4 Product Launch Brief* & *Private Engineering Scratchpad*)
- **Account 2 (Editor Collaborator):** `sam@ajaia-demo.dev` — *Sam Chen* (has `Can edit` access on Alex's Launch Brief; owns *Editor UX & Typography Spec*)
- **Account 3 (Viewer Collaborator):** `priya@ajaia-demo.dev` — *Priya Patel* (has `View only` access on Alex's Launch Brief; owns *Architecture Review Checklist*)
- **Account 4 (Unshared Reviewer):** `omar@ajaia-demo.dev` — *Omar Farooq* (starts with no shared documents — ideal for testing new share grants and `403` access enforcement)

---

## Suggested 3-Minute Reviewer Walkthrough

1. Open **[https://ajaia-doc-editor-sepia.vercel.app](https://ajaia-doc-editor-sepia.vercel.app)** and click **Alex Rivera** (`Enter`).
2. Observe the clear distinction between **Owned by Me** (2 docs) and **Shared with Me** (2 docs).
3. Open **Ajaia Q4 Product Launch Brief**, edit text, apply **Headings / Bold / Italic / Underline / Lists**, rename if desired, and refresh the browser to confirm structured JSON persistence.
4. Click **Share** -> grant **Omar Farooq** `Can edit` or `Can view` access -> use the top-right **Account Switcher** to switch to **Priya Patel** (`View only` locked canvas) or **Omar Farooq** to verify permissions live.
5. Return to the workspace, click **Import File (.txt or .md)**, and upload a `.md` or `.txt` file (or try uploading a `.pdf` to verify validation feedback).

---

## Feature Completion Summary

| Capability | Status | Notes |
| :--- | :--- | :--- |
| Create, rename, edit, save, & reopen documents | **Complete** | Debounced auto-save + `Cmd/Ctrl+S` + inline rename validation |
| Rich-text formatting (`H1`–`H3`, B, I, U, bullet & numbered lists) | **Complete** | Powered by TipTap v3, persisted as structured `jsonb` |
| File upload workflow (`.txt` & `.md` -> editable doc) | **Complete** | Raw file archived in Supabase Storage + converted to structured TipTap blocks; non-`.txt`/`.md` and >2 MB rejected clearly |
| Sharing & Owned vs. Shared UI distinction | **Complete** | Owner grants/updates/revokes access; clear Owned vs. Shared sections & badges |
| Stretch: Role-based sharing permissions (`Can edit` vs `Can view`) | **Complete** | Enforced in TipTap UI state and server-side API routes (`403`) |
| Persistence across refreshes (Supabase Postgres + Storage) | **Complete** | Live on free-tier Supabase (`us-east-1`) + Vercel (`iad1`) |
| Automated tests (Vitest) | **Complete** | `npm test` — 6 workflow specs passing |
| Real-time multi-cursor CRDT sync / comments / version history | **Intentionally Scoped Out** | Deprioritized to protect core editing, persistence, upload, and sharing reliability within the 4-hour timebox (see `ARCHITECTURE.md`) |
