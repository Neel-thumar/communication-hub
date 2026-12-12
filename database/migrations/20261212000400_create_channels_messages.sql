-- migrate:up
CREATE TABLE public.channels (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    type text NOT NULL CHECK (type IN ('chat', 'json')),
    name text NOT NULL CHECK (btrim(name) <> '' AND char_length(name) <= 100),
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
    retention_count integer NOT NULL DEFAULT 30 CHECK (retention_count BETWEEN 1 AND 1000),
    max_payload_bytes integer NOT NULL DEFAULT 65536 CHECK (max_payload_bytes BETWEEN 1 AND 65536),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX channels_name_key ON public.channels (lower(name));

CREATE TABLE public.messages (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    channel_id uuid NOT NULL REFERENCES public.channels (id),
    sender_device_id uuid NOT NULL REFERENCES public.devices (id),
    message_type text NOT NULL,
    payload jsonb NOT NULL,
    payload_version integer NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (octet_length(payload::text) <= 65536)
);

CREATE INDEX messages_channel_seq_idx ON public.messages (channel_id, seq DESC);

-- migrate:down
DROP TABLE public.messages;
DROP TABLE public.channels;
