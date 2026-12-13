-- migrate:up
-- One row per (channel, device): the newest message that device has fetched.
-- Read receipts are derived from it, so no per-message rows are needed.
CREATE TABLE public.channel_reads (
    channel_id uuid NOT NULL REFERENCES public.channels (id),
    device_id uuid NOT NULL REFERENCES public.devices (id),
    last_read_seq bigint NOT NULL,
    last_read_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (channel_id, device_id)
);

-- migrate:down
DROP TABLE public.channel_reads;
