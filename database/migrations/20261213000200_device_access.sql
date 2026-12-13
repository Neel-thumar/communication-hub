-- migrate:up
-- A device is assigned the channels it may use. Tokens (credentials) prove who
-- the device is; an optional per-token channel list can only narrow this set.
CREATE TABLE public.device_channels (
    device_id uuid NOT NULL REFERENCES public.devices (id),
    channel_id uuid NOT NULL REFERENCES public.channels (id),
    assigned_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (device_id, channel_id)
);

CREATE INDEX device_channels_channel_idx ON public.device_channels (channel_id);

-- Keep today's access: every channel a token already allowed is now assigned.
INSERT INTO public.device_channels (device_id, channel_id)
SELECT DISTINCT c.device_id, ch.id
FROM public.credentials c
CROSS JOIN LATERAL unnest(c.allowed_channel_ids) AS a (id)
JOIN public.channels ch ON ch.id = a.id
ON CONFLICT DO NOTHING;

ALTER TABLE public.credentials
    ADD COLUMN label text
    CHECK (label IS NULL OR (btrim(label) <> '' AND char_length(label) <= 60));

-- migrate:down
ALTER TABLE public.credentials DROP COLUMN label;
DROP TABLE public.device_channels;
