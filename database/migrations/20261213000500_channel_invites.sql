-- migrate:up
-- Invitations, guests, join approval, history limits and blocks.

-- A guest is a device owned by the channel's owner but flagged 'guest', so it
-- never shows in the owner's device lists; its own role and history limit live
-- in channel_guests.
ALTER TABLE public.devices
    ADD COLUMN kind text NOT NULL DEFAULT 'device' CHECK (kind IN ('device', 'guest'));

-- Messages with seq <= history_from_seq are hidden from this member (NULL means
-- the whole history is visible).
ALTER TABLE public.channel_members ADD COLUMN history_from_seq bigint;

CREATE TABLE public.channel_invites (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id uuid NOT NULL REFERENCES public.channels (id),
    token_verifier bytea NOT NULL CHECK (octet_length(token_verifier) = 32),
    label text CHECK (label IS NULL OR (btrim(label) <> '' AND char_length(label) <= 60)),
    created_by uuid NOT NULL REFERENCES public.accounts (id),
    audience text NOT NULL CHECK (audience IN ('account', 'anyone')),
    role text NOT NULL CHECK (role IN ('member', 'readonly')),
    max_uses integer CHECK (max_uses IS NULL OR max_uses BETWEEN 1 AND 10000),
    use_count integer NOT NULL DEFAULT 0 CHECK (use_count >= 0),
    require_approval boolean NOT NULL DEFAULT false,
    history text NOT NULL DEFAULT 'from_join' CHECK (history IN ('all', 'from_join')),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz
);

CREATE INDEX channel_invites_channel_idx ON public.channel_invites (channel_id, created_at DESC);

CREATE TABLE public.channel_guests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id uuid NOT NULL REFERENCES public.channels (id),
    device_id uuid NOT NULL UNIQUE REFERENCES public.devices (id),
    display_name text NOT NULL CHECK (btrim(display_name) <> '' AND char_length(display_name) <= 40),
    role text NOT NULL CHECK (role IN ('member', 'readonly')),
    invite_id uuid REFERENCES public.channel_invites (id),
    history_from_seq bigint,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX channel_guests_channel_idx ON public.channel_guests (channel_id);

-- A person (account) or guest waiting for the owner's approval.
CREATE TABLE public.channel_join_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id uuid NOT NULL REFERENCES public.channels (id),
    invite_id uuid NOT NULL REFERENCES public.channel_invites (id),
    kind text NOT NULL CHECK (kind IN ('account', 'guest')),
    account_id uuid REFERENCES public.accounts (id),
    display_name text NOT NULL,
    request_verifier bytea CHECK (request_verifier IS NULL OR octet_length(request_verifier) = 32),
    status text NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'denied', 'collected')),
    created_at timestamptz NOT NULL DEFAULT now(),
    decided_at timestamptz,
    CHECK ((kind = 'account' AND account_id IS NOT NULL)
        OR (kind = 'guest' AND account_id IS NULL AND request_verifier IS NOT NULL))
);

CREATE INDEX channel_join_requests_channel_idx
    ON public.channel_join_requests (channel_id, status, created_at);
CREATE UNIQUE INDEX channel_join_requests_one_pending_idx
    ON public.channel_join_requests (channel_id, account_id)
    WHERE status = 'pending' AND account_id IS NOT NULL;

CREATE TABLE public.channel_blocks (
    channel_id uuid NOT NULL REFERENCES public.channels (id),
    account_id uuid NOT NULL REFERENCES public.accounts (id),
    blocked_by uuid NOT NULL REFERENCES public.accounts (id),
    blocked_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (channel_id, account_id)
);

-- migrate:down
DROP TABLE public.channel_blocks;
DROP TABLE public.channel_join_requests;
DROP TABLE public.channel_guests;
DROP TABLE public.channel_invites;
ALTER TABLE public.channel_members DROP COLUMN history_from_seq;
ALTER TABLE public.devices DROP COLUMN kind;
