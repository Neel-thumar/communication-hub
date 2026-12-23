-- migrate:up
-- Push notifications (FCM): the address Google gave each phone, and the chats
-- a phone has muted. Additive for the previous release.
CREATE TABLE public.push_tokens (
    device_id uuid PRIMARY KEY REFERENCES public.devices (id) ON DELETE CASCADE,
    token text NOT NULL UNIQUE CHECK (char_length(token) BETWEEN 20 AND 1024),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- muted_until NULL = until unmuted.
CREATE TABLE public.channel_mutes (
    device_id uuid NOT NULL REFERENCES public.devices (id) ON DELETE CASCADE,
    channel_id uuid NOT NULL REFERENCES public.channels (id) ON DELETE CASCADE,
    muted_until timestamptz,
    PRIMARY KEY (device_id, channel_id)
);

CREATE INDEX channel_mutes_channel_idx ON public.channel_mutes (channel_id);

-- migrate:down
DROP TABLE public.channel_mutes;
DROP TABLE public.push_tokens;
