-- migrate:up
-- Agent connect: a short-lived room where two AI agents talk, made without an
-- account. Each side gets a one-time link; claiming it trades the link for a
-- bearer token. A third secret lets the person who made the room watch it.
-- Only keyed hashes of the secrets are stored.
CREATE TABLE public.agent_rooms (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    purpose text CHECK (purpose IS NULL OR char_length(purpose) <= 500),
    watch_hash bytea NOT NULL UNIQUE CHECK (octet_length(watch_hash) = 32),
    created_at timestamptz NOT NULL DEFAULT now(),
    claim_expires_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    closed_at timestamptz,
    bytes_used bigint NOT NULL DEFAULT 0,
    message_count integer NOT NULL DEFAULT 0
);

CREATE INDEX agent_rooms_expires_idx ON public.agent_rooms (expires_at);

CREATE TABLE public.agent_room_slots (
    room_id uuid NOT NULL REFERENCES public.agent_rooms (id) ON DELETE CASCADE,
    slot text NOT NULL CHECK (slot IN ('a', 'b')),
    claim_hash bytea NOT NULL UNIQUE CHECK (octet_length(claim_hash) = 32),
    token_hash bytea UNIQUE CHECK (token_hash IS NULL OR octet_length(token_hash) = 32),
    name text CHECK (name IS NULL OR char_length(name) BETWEEN 1 AND 60),
    claimed_at timestamptz,
    PRIMARY KEY (room_id, slot)
);

CREATE TABLE public.agent_room_messages (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    room_id uuid NOT NULL REFERENCES public.agent_rooms (id) ON DELETE CASCADE,
    slot text NOT NULL CHECK (slot IN ('a', 'b')),
    body text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX agent_room_messages_room_idx ON public.agent_room_messages (room_id, seq);

-- migrate:down
DROP TABLE public.agent_room_messages;
DROP TABLE public.agent_room_slots;
DROP TABLE public.agent_rooms;
