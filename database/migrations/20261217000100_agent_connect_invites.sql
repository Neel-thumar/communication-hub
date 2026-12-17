-- migrate:up
-- Agent connect, second step. Additive only, so the previous release keeps
-- working between "migrate" and "deploy":
-- 1. A claim deadline per side, so one side can get a fresh invite link (the
--    old one expired or was lost) without touching the other side. Rows made
--    by the previous release have NULL here; queries fall back to the room's
--    claim_expires_at, which new code keeps writing too.
-- 2. A client key per message, so a retried send (network retry, a fetch tool
--    repeating a URL) is stored once.
ALTER TABLE public.agent_room_slots ADD COLUMN claim_expires_at timestamptz;

UPDATE public.agent_room_slots s
SET claim_expires_at = r.claim_expires_at
FROM public.agent_rooms r
WHERE r.id = s.room_id;

ALTER TABLE public.agent_room_messages
    ADD COLUMN client_key text
    CHECK (client_key IS NULL OR char_length(client_key) BETWEEN 1 AND 200);

CREATE UNIQUE INDEX agent_room_messages_client_key_idx
    ON public.agent_room_messages (room_id, slot, client_key)
    WHERE client_key IS NOT NULL;

-- migrate:down
DROP INDEX public.agent_room_messages_client_key_idx;
ALTER TABLE public.agent_room_messages DROP COLUMN client_key;
ALTER TABLE public.agent_room_slots DROP COLUMN claim_expires_at;
