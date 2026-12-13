-- migrate:up
-- A reply points at another message by its public id. No foreign key on
-- purpose: retention deletes old rows, and a reply must outlive its original
-- (clients then show "original removed").
ALTER TABLE public.messages ADD COLUMN reply_to uuid;

-- migrate:down
ALTER TABLE public.messages DROP COLUMN reply_to;
