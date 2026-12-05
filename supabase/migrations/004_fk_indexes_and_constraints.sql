-- Ajaia Docs: Foreign-Key Indexing & Audit Hardening
-- Ensures O(log n) lookups and zero sequential table scans on ON DELETE CASCADE
-- across comments, versions, and active presence tables (supabase-postgres-best-practices).

CREATE INDEX IF NOT EXISTS idx_document_comments_author_id
  ON public.document_comments (author_id);

CREATE INDEX IF NOT EXISTS idx_document_versions_author_id
  ON public.document_versions (author_id);

CREATE INDEX IF NOT EXISTS idx_document_presence_user_id
  ON public.document_presence (user_id);
