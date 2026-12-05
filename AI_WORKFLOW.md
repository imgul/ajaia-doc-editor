# AI Workflow Note

## 1. AI Tools Used

- **Arena.ai Agent Mode:** Used as an interactive full-stack coding agent inside the repository workspace to scaffold the Next.js + TypeScript + TipTap + Supabase architecture, run database migrations, author unit and HTTP integration checks, and deploy to Vercel.
- **Agent Skills (`skills.sh` / `.agents/skills/`):** Installed and applied 39 domain & audit skills across `heydamir/unslop`, `pbakaus/impeccable`, `emilkowalski/skills`, `vercel-labs/agent-skills`, `supabase/agent-skills`, `nextlevelbuilder/ui-ux-pro-max-skill`, `trailofbits/skills` (`code-improver`, `sharp-edges`, `constant-time-analysis`, `supply-chain-risk-auditor`, `entry-point-analyzer`, `spec-to-code-compliance`, `coverage-analysis`), `Mindrally/skills` (`clean-code`, `typescript`, `security-best-practices`, `accessibility-a11y`, `performance-optimization`, `pr-review`, `testing`), and `obra/superpowers` (`verification-before-completion`, `requesting-code-review`) to audit code quality, UI craft, accessibility, React/Next.js performance, Postgres indexing/RLS, and supply-chain & cryptographic security.

---

## 2. Where AI Materially Sped Up Work

1. **Repository Store Abstraction (`src/lib/store/`):** Quickly generated matching `SupabaseDocumentStore` and `InMemoryDocumentStore` / `LocalFileDocumentStore` implementations behind a single `DocumentStore` TypeScript interface. This let Vitest tests execute deterministically in <100ms while production runs against Supabase Postgres and Storage.
2. **Deterministic `.md` / `.txt` -> TipTap JSON Parser (`src/lib/markdown-to-tiptap.ts`):** Accelerated writing a zero-dependency line/inline parser that maps Markdown `#`/`##`/`###` headings, bulleted/numbered lists, and `**bold**` / `*italic*` / `__underline__` spans directly into valid ProseMirror JSON nodes without pulling in heavy HTML-intermediate parsers.
3. **Seed Data & Reviewer UX Plumbing:** Generated consistent UUIDs, `scrypt` password hashes, rich sample TipTap JSON documents, and a 1-click account switcher across `supabase/seed.sql` and `src/lib/seed-data.ts` so sharing scenarios work immediately on first visit.
4. **Automated Test Matrix (`src/__tests__/document-workflows.test.ts`):** Rapidly built test cases covering the full `owner` / `edit` / `view` / `unshared` authorization matrix, upload validation rules, and HMAC cookie tamper/expiry edge cases.

---

## 3. AI-Generated Approaches Changed or Rejected (and Why)

1. **Rejected redundant `@tiptap/extension-underline` registration & whole-canvas transaction re-renders on TipTap v3:**
   - *Initial assumption:* Standard TipTap v2 snippets register `@tiptap/extension-underline` alongside `StarterKit` or force `shouldRerenderOnTransaction: true` on the root editor.
   - *Why we changed it:* Inspecting `@tiptap/starter-kit@3.35.1` showed that TipTap v3 bundles `underline` inside `StarterKit` by default. Furthermore, setting `shouldRerenderOnTransaction: true` on the root editor re-renders `EditorContent` and re-serializes `editor.getJSON()` on every cursor movement. Following `vercel-react-best-practices`, we kept `shouldRerenderOnTransaction: false` on `useEditor`, isolated toolbar button active checks inside a `<FormattingToolbar>` using TipTap v3's `useEditorState` selector, and updated word/character counts only inside `onUpdate`.

2. **Rejected client-side Supabase `anon` queries for mocked/seeded auth:**
   - *Initial assumption:* Querying `supabase.from('documents')` directly from React components using the public `anon` key is common boilerplate.
   - *Why we rejected it:* With seeded demo accounts (instead of per-user OAuth JWTs), permissive `anon` RLS policies would let any user read or overwrite any document from browser DevTools. Instead, we enabled RLS on all tables with *no* public policies—blocking direct `anon` table access—and routed every operation through server-side Next.js Route Handlers authenticated via HMAC-SHA256 signed `HttpOnly` cookies.

3. **Replaced `err instanceof StoreError` with structural error guards (`isStoreError`):**
   - *What happened:* Initial API error handling relied on `err instanceof StoreError`. During live HTTP integration testing against Next.js 16 Turbopack, a singleton store cached on `globalThis` threw a `StoreError` across separate route module chunks where `instanceof` evaluated to `false`, turning an expected `403 Forbidden` into a `500`.
   - *Fix:* Replaced `instanceof`-only checks in `src/lib/api-helpers.ts` and `src/app/documents/[id]/page.tsx` with a structural guard (`isStoreError`) that reliably preserves HTTP status codes across bundle boundaries.

4. **Expanded Storage MIME allowlist for cross-OS `.md` uploads:**
   - *Why we changed it:* Many Windows and Linux browsers send `application/octet-stream` for `.md` files because `.md` lacks an OS-registered MIME type. Restricting the Supabase Storage bucket solely to `text/markdown` causes false upload failures. We allowed `application/octet-stream` at the bucket layer while enforcing `.txt`/`.md` extension checks, 2 MB size caps, non-empty text checks, and binary null-byte rejection in `POST /api/documents/upload`.

5. **Replaced multi-hue icon badges & gradient-like accents with a restrained Graphite & Paper monochrome system (`heydamir/unslop`):**
   - *Why we changed it:* Colorful icon tiles (`indigo`/`emerald`/`amber`/`rose` badges) and heavy card treatments competed visually with document prose. Applying `unslop` and `impeccable/quieter`, we standardized on a neutral Graphite & Paper palette (`#fafafa` background, `#ffffff` surfaces, `#171717` primary ink), uniform mono-color `lucide-react` icons at `strokeWidth={1.5}`, and a responsive 3-pane editor workspace featuring toggle-able Left **Table of Contents** (live `H1`/`H2`/`H3` outline), Right **Comments** review threads, monochrome **Collaboration Presence** indicators, and a 2-pane **Version History** modal.

6. **Enforced monotonic checkpoint timestamps & server-side presence role clamping:**
   - *What happened:* Vitest caught a subtle tie-breaker bug where rapid back-to-back saves within the same millisecond shared an identical ISO timestamp, causing `ORDER BY created_at DESC` to evaluate against the initial checkpoint instead of coalescing the latest autosave. Additionally, naive presence endpoints trust client-supplied `status: "editing"`.
   - *Fix:* Enforced strictly monotonic version timestamps (`max(now, latest + 1ms)`) across both `InMemoryDocumentStore` and `SupabaseDocumentStore`, and clamped presence status server-side (`canEditDocument(role) ? status : "viewing"`) so view-only collaborators can never spoof editing state.

---

## 4. Verification of Correctness, UX Quality, and Reliability

- **Automated Unit & Workflow Tests (`npm test`):** Verified 17 multi-step Vitest specifications covering document creation/renaming/reopening, rich-text JSON preservation, empty-title & deep-tree/malformed-JSON `400` validation, `owner`/`edit`/`view`/`none` access transitions and revocation, `.txt`/`.md` validation + conversion, constant-time `scrypt`/HMAC session security, exact email lookup (preventing wildcard matching), `Origin`-based CSRF enforcement, per-IP sliding-window `429` rate limiting (`Retry-After`), production `500` error masking, live Table of Contents heading outline extraction, multi-format document export (`PDF`, `DOCX` with XML 1.0 control-char sanitization, `Markdown`, `TXT`, `HTML`), contextual commenting RBAC, version history coalescing & restore, and collaboration presence role clamping.
- **Static Analysis, Supply-Chain Audit & Production Build (`npm audit && npm run lint && npm run build`):** Confirmed `0` npm vulnerabilities (Vitest 5.1.2), zero ESLint v9 warnings/errors, zero TypeScript errors under `strict: true` + `noUnusedLocals` + `noUnusedParameters` + `noImplicitReturns`, and clean Next.js 16 production compilation.
- **End-to-End HTTP + SSR Verification:** Ran scripted HTTP requests against the running Next.js server testing unauthenticated `401` responses, credential login cookies, `.pdf` rejection (`400`), `.md` upload (`201`), cross-user sharing (`view` role receiving `403` on `PATCH`), and SSR HTML output for owned, shared, and restricted (`403`) views.
- **Live Cloud Verification:** Provisioned a dedicated Supabase project (`us-east-1`), applied SQL schema and seed migrations, deployed to Vercel (`iad1`), and verified external public reachability and live Supabase connectivity (`"backend": "supabase"`) on `https://ajaia-doc-editor-sepia.vercel.app`.
