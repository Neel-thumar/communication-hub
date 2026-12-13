-- migrate:up
-- Phase 6 admin extras: per-account quotas, admin-issued password reset links
-- and channel reports. NULL quota = the platform default.
ALTER TABLE public.accounts
    ADD COLUMN max_devices integer CHECK (max_devices BETWEEN 0 AND 10000),
    ADD COLUMN max_channels integer CHECK (max_channels BETWEEN 0 AND 10000);

-- Like a signup link: only a verifier of the secret is stored; one use.
CREATE TABLE public.password_reset_links (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    token_verifier bytea NOT NULL CHECK (octet_length(token_verifier) = 32),
    created_by uuid REFERENCES public.accounts (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    used_at timestamptz
);

CREATE INDEX password_reset_links_account_idx
    ON public.password_reset_links (account_id, created_at DESC);

-- A report carries only the reporter's own words. Admins never see the
-- channel's name, members' messages or anything else about its contents.
CREATE TABLE public.channel_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id uuid NOT NULL REFERENCES public.channels (id) ON DELETE CASCADE,
    reporter_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    reason text NOT NULL CHECK (btrim(reason) <> '' AND char_length(reason) <= 500),
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'actioned')),
    created_at timestamptz NOT NULL DEFAULT now(),
    resolved_at timestamptz,
    resolved_by uuid REFERENCES public.accounts (id) ON DELETE SET NULL
);

-- One open report per person per channel.
CREATE UNIQUE INDEX channel_reports_open_key
    ON public.channel_reports (channel_id, reporter_id) WHERE status = 'open';
CREATE INDEX channel_reports_status_idx
    ON public.channel_reports (status, created_at DESC);

-- migrate:down
DROP TABLE public.channel_reports;
DROP TABLE public.password_reset_links;
ALTER TABLE public.accounts DROP COLUMN max_channels, DROP COLUMN max_devices;
