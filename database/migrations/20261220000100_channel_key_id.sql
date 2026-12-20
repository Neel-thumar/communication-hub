-- migrate:up
-- Public id of the key clients currently use for an encrypted chat (never the key).
ALTER TABLE public.channels
  ADD COLUMN key_id text CHECK (key_id IS NULL OR key_id ~ '^[0-9a-f]{8}$');

-- migrate:down
ALTER TABLE public.channels DROP COLUMN key_id;
