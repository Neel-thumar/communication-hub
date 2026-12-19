-- migrate:up
-- Read events for the app's changes feed (R-1): every move of a read
-- position gets a number from one sequence, so a device can ask "which reads
-- happened after N" with one cursor. Old rows have none until they move.
CREATE SEQUENCE public.channel_read_event_seq;
ALTER TABLE public.channel_reads ADD COLUMN event_seq bigint;
CREATE INDEX channel_reads_event_idx
    ON public.channel_reads (channel_id, event_seq)
    WHERE event_seq IS NOT NULL;

-- Presence ("last seen") and a permanent profile photo per device. The photo
-- bytes live in object storage; the row keeps the key, type, size and when it
-- changed (the version clients cache by).
ALTER TABLE public.devices
    ADD COLUMN last_seen_at timestamptz,
    ADD COLUMN avatar_key text CHECK (avatar_key IS NULL OR char_length(avatar_key) <= 200),
    ADD COLUMN avatar_type text CHECK (avatar_type IS NULL OR avatar_type IN ('image/jpeg', 'image/png', 'image/webp')),
    ADD COLUMN avatar_bytes integer CHECK (avatar_bytes IS NULL OR avatar_bytes > 0),
    ADD COLUMN avatar_updated_at timestamptz;

-- Temporary file relay (R-2): already-encrypted bytes in object storage,
-- kept until every device that could read the channel at upload time has
-- fetched them, or until they expire. No foreign keys on purpose: the sweep
-- must still find a file (and delete its object) after its channel, device
-- or account is gone. A deleted file keeps its row (deleted_at) for a while
-- so a late download gets 410 instead of 404.
CREATE TABLE public.blobs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id uuid NOT NULL,
    uploader_device_id uuid NOT NULL,
    owner_id uuid NOT NULL,
    object_key text NOT NULL UNIQUE CHECK (char_length(object_key) <= 200),
    size bigint NOT NULL CHECK (size > 0),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready')),
    created_at timestamptz NOT NULL DEFAULT now(),
    upload_expires_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    deleted_at timestamptz
);

CREATE INDEX blobs_live_expiry_idx ON public.blobs (expires_at) WHERE deleted_at IS NULL;
CREATE INDEX blobs_live_owner_idx ON public.blobs (owner_id) WHERE deleted_at IS NULL;
CREATE INDEX blobs_deleted_idx ON public.blobs (deleted_at) WHERE deleted_at IS NOT NULL;

CREATE TABLE public.blob_recipients (
    blob_id uuid NOT NULL REFERENCES public.blobs (id) ON DELETE CASCADE,
    device_id uuid NOT NULL,
    acked_at timestamptz,
    PRIMARY KEY (blob_id, device_id)
);

-- migrate:down
DROP TABLE public.blob_recipients;
DROP TABLE public.blobs;
ALTER TABLE public.devices
    DROP COLUMN avatar_updated_at,
    DROP COLUMN avatar_bytes,
    DROP COLUMN avatar_type,
    DROP COLUMN avatar_key,
    DROP COLUMN last_seen_at;
DROP INDEX public.channel_reads_event_idx;
ALTER TABLE public.channel_reads DROP COLUMN event_seq;
DROP SEQUENCE public.channel_read_event_seq;
