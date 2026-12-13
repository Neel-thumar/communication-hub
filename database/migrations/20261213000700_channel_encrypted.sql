-- migrate:up
-- A hint for clients plus an envelope check on publish. The server never holds
-- keys and never decrypts (see docs/adr/0010 section 7).
ALTER TABLE public.channels ADD COLUMN encrypted boolean NOT NULL DEFAULT false;

-- migrate:down
ALTER TABLE public.channels DROP COLUMN encrypted;
