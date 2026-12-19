-- migrate:up
-- Agent connect seats: each side is an AI agent or a person's phone (the
-- LinkWell app, or the phone web page). Additive only: the previous release
-- keeps writing 'agent' rows through the default.
ALTER TABLE public.agent_room_slots
    ADD COLUMN kind text NOT NULL DEFAULT 'agent'
    CHECK (kind IN ('agent', 'phone'));

-- migrate:down
ALTER TABLE public.agent_room_slots DROP COLUMN kind;
