-- Ajaia Docs: Real-Time Multi-Device Cursor & Pointer Presence Columns
-- Stores per-tab ProseMirror caret/selection offsets, normalized pointer ratios,
-- and device platform labels (Mac, iPhone, Linux, etc.) alongside active presence.

ALTER TABLE public.document_presence
  ADD COLUMN IF NOT EXISTS device_label text NOT NULL DEFAULT 'Web',
  ADD COLUMN IF NOT EXISTS cursor_anchor integer,
  ADD COLUMN IF NOT EXISTS cursor_head integer,
  ADD COLUMN IF NOT EXISTS pointer_x double precision,
  ADD COLUMN IF NOT EXISTS pointer_y double precision;
