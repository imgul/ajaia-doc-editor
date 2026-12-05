-- Ajaia Docs: Security Hardening & Query Index Optimizations
-- Grounded in supabase-postgres-best-practices & supabase security checklist

-- 1. Composite index for owned-document dashboard queries (WHERE owner_id = $1 ORDER BY updated_at DESC)
CREATE INDEX IF NOT EXISTS idx_documents_owner_updated_at
  ON public.documents (owner_id, updated_at DESC);

-- 2. Normalized lowercase email invariant + functional index for exact O(log n) lookup
UPDATE public.users SET email = lower(btrim(email)) WHERE email <> lower(btrim(email));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_email_lowercase_chk'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_email_lowercase_chk CHECK (email = lower(btrim(email)));
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_users_email_lower
  ON public.users (lower(email));

-- 3. Pin immutable search_path on trigger function (Supabase security advisor best practice)
CREATE OR REPLACE FUNCTION public.set_documents_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = pg_catalog.now();
  RETURN NEW;
END;
$$;

-- 4. Principle of least privilege + forced RLS on public schema tables
ALTER TABLE public.users FORCE ROW LEVEL SECURITY;
ALTER TABLE public.documents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.document_shares FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.users FROM anon, authenticated;
REVOKE ALL ON TABLE public.documents FROM anon, authenticated;
REVOKE ALL ON TABLE public.document_shares FROM anon, authenticated;
