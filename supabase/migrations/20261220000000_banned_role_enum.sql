-- A banned account keeps its data but loses all access (same RLS reach as `pending`).
-- Separate file: a new enum value cannot be used in the transaction that adds it.
alter type public.app_role add value if not exists 'banned';
