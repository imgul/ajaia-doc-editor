-- Ajaia Docs: Comments, Document Version History, & Real-Time Presence
-- Extends schema with strict forced RLS so all access is enforced server-side.

-- 1. Document Comments (contextual review threads & resolution status)
CREATE TABLE IF NOT EXISTS public.document_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(btrim(body)) > 0 AND char_length(body) <= 2000),
  quoted_text TEXT CHECK (quoted_text IS NULL OR char_length(quoted_text) <= 280),
  resolved BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_document_comments_doc_created
  ON public.document_comments (document_id, created_at ASC);

-- 2. Document Version History (immutable / coalesced checkpoints + 1-click restore)
CREATE TABLE IF NOT EXISTS public.document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) > 0 AND char_length(title) <= 200),
  content JSONB NOT NULL,
  snippet TEXT NOT NULL DEFAULT '',
  word_count INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL DEFAULT 'Saved checkpoint' CHECK (char_length(reason) <= 120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_document_versions_doc_created
  ON public.document_versions (document_id, created_at DESC);

-- 3. Active Document Collaboration Presence (ephemeral heartbeat TTL)
CREATE TABLE IF NOT EXISTS public.document_presence (
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tab_id TEXT NOT NULL CHECK (char_length(btrim(tab_id)) > 0 AND char_length(tab_id) <= 80),
  status TEXT NOT NULL DEFAULT 'viewing' CHECK (status IN ('viewing', 'editing')),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, user_id, tab_id)
);

CREATE INDEX IF NOT EXISTS idx_document_presence_doc_seen
  ON public.document_presence (document_id, last_seen_at DESC);

-- 4. Forced RLS & zero public/anon privileges (all queries run via verified server routes)
ALTER TABLE public.document_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_presence ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.document_comments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.document_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.document_presence FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.document_comments FROM anon, authenticated;
REVOKE ALL ON TABLE public.document_versions FROM anon, authenticated;
REVOKE ALL ON TABLE public.document_presence FROM anon, authenticated;

-- 5. Seed sample review comments & version history on seeded documents (idempotent)
INSERT INTO public.document_comments (id, document_id, author_id, body, quoted_text, resolved, created_at, updated_at)
SELECT
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1'::uuid,
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'::uuid,
  '22222222-2222-4222-8222-222222222222'::uuid,
  'Refined the typography scale and monochrome icon strokes across desktop and mobile. Ready for stakeholder walkthrough.',
  'focused MVP release',
  false,
  '2026-12-05T09:45:00.000Z'::timestamptz,
  '2026-12-05T09:45:00.000Z'::timestamptz
WHERE EXISTS (
  SELECT 1 FROM public.documents WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'::uuid
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.document_comments (id, document_id, author_id, body, quoted_text, resolved, created_at, updated_at)
SELECT
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc2'::uuid,
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'::uuid,
  '11111111-1111-4111-8111-111111111111'::uuid,
  'Confirmed view-only collaborators receive 403 on write attempts while retaining read and PDF export access.',
  'Explicit sharing',
  true,
  '2026-12-05T09:20:00.000Z'::timestamptz,
  '2026-12-05T09:35:00.000Z'::timestamptz
WHERE EXISTS (
  SELECT 1 FROM public.documents WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'::uuid
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.document_versions (id, document_id, author_id, title, content, snippet, word_count, reason, created_at)
SELECT
  'dddddddd-dddd-4ddd-8ddd-ddddddddddd1'::uuid,
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'::uuid,
  '11111111-1111-4111-8111-111111111111'::uuid,
  'Ajaia Q4 Product Launch Brief (Initial Outline)',
  '{"type":"doc","content":[{"type":"heading","attrs":{"level":1},"content":[{"type":"text","text":"Ajaia Q4 Product Launch Brief"}]},{"type":"paragraph","content":[{"type":"text","text":"Initial launch outline covering core rich-text authoring, Markdown/text file imports, and explicit collaborator sharing."}]}]}'::jsonb,
  'Ajaia Q4 Product Launch Brief Initial launch outline covering core rich-text authoring, Markdown/text file imports, and explicit collaborator sharing.',
  21,
  'Initial version',
  '2026-12-05T08:30:00.000Z'::timestamptz
WHERE EXISTS (
  SELECT 1 FROM public.documents WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'::uuid
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.document_versions (id, document_id, author_id, title, content, snippet, word_count, reason, created_at)
SELECT
  'dddddddd-dddd-4ddd-8ddd-ddddddddddd2'::uuid,
  d.id,
  d.owner_id,
  d.title,
  d.content,
  'Ajaia Q4 Product Launch Brief This collaborative brief outlines our focused MVP release for the lightweight document workspace...',
  137,
  'Manual save',
  '2026-12-05T10:15:00.000Z'::timestamptz
FROM public.documents d
WHERE d.id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'::uuid
ON CONFLICT (id) DO NOTHING;

-- Backfill initial version checkpoints for any other existing documents
INSERT INTO public.document_versions (document_id, author_id, title, content, snippet, word_count, reason, created_at)
SELECT
  d.id,
  d.owner_id,
  d.title,
  d.content,
  left(regexp_replace(d.title, '\s+', ' ', 'g'), 140),
  25,
  'Initial version',
  d.created_at
FROM public.documents d
WHERE NOT EXISTS (
  SELECT 1 FROM public.document_versions v WHERE v.document_id = d.id
);
