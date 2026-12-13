-- migrate:up
-- Multi-user: the admin table becomes accounts with a role, and devices and
-- channels belong to an account. Existing rows were test data and are wiped
-- (accounts and their sessions are kept so people can still sign in).
ALTER TABLE public.admin_accounts RENAME TO accounts;
ALTER TABLE public.admin_sessions RENAME TO account_sessions;
ALTER TABLE public.account_sessions RENAME COLUMN admin_id TO account_id;
ALTER INDEX public.admin_sessions_admin_id_idx
    RENAME TO account_sessions_account_id_idx;

ALTER TABLE public.accounts
    ADD COLUMN role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'));
-- Every account that exists today was an admin.
UPDATE public.accounts SET role = 'admin';

TRUNCATE public.messages, public.channel_reads, public.device_channels,
    public.credentials, public.channels, public.devices, public.audit_events;

ALTER TABLE public.devices
    ADD COLUMN owner_id uuid NOT NULL REFERENCES public.accounts (id);
ALTER TABLE public.channels
    ADD COLUMN owner_id uuid NOT NULL REFERENCES public.accounts (id);

CREATE INDEX devices_owner_idx ON public.devices (owner_id, created_at DESC);
CREATE INDEX channels_owner_idx ON public.channels (owner_id, created_at DESC);

-- A channel name is unique per owner, not across the whole service.
DROP INDEX public.channels_name_key;
CREATE UNIQUE INDEX channels_owner_name_key
    ON public.channels (owner_id, lower(name));

-- Audit rows keep a plain actor type; "admin" became "account".
ALTER TABLE public.audit_events DROP CONSTRAINT audit_events_actor_type_check;
ALTER TABLE public.audit_events ADD CONSTRAINT audit_events_actor_type_check
    CHECK (actor_type IN ('account', 'device', 'operator', 'anonymous'));

-- Invite-only signup: an admin creates a link, the person opens it and picks
-- a username and password. Only a verifier of the secret is stored.
CREATE TABLE public.signup_links (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token_verifier bytea NOT NULL CHECK (octet_length(token_verifier) = 32),
    label text CHECK (label IS NULL OR (btrim(label) <> '' AND char_length(label) <= 60)),
    created_by uuid NOT NULL REFERENCES public.accounts (id),
    max_uses integer NOT NULL DEFAULT 1 CHECK (max_uses BETWEEN 1 AND 1000),
    use_count integer NOT NULL DEFAULT 0 CHECK (use_count >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz
);

CREATE INDEX signup_links_created_idx ON public.signup_links (created_at DESC);

ALTER TABLE public.accounts
    ADD COLUMN invited_via uuid REFERENCES public.signup_links (id);

-- migrate:down
ALTER TABLE public.accounts DROP COLUMN invited_via;
DROP TABLE public.signup_links;
ALTER TABLE public.audit_events DROP CONSTRAINT audit_events_actor_type_check;
UPDATE public.audit_events SET actor_type = 'admin' WHERE actor_type = 'account';
ALTER TABLE public.audit_events ADD CONSTRAINT audit_events_actor_type_check
    CHECK (actor_type IN ('admin', 'device', 'operator', 'anonymous'));
DROP INDEX public.channels_owner_name_key;
DROP INDEX public.channels_owner_idx;
DROP INDEX public.devices_owner_idx;
ALTER TABLE public.channels DROP COLUMN owner_id;
ALTER TABLE public.devices DROP COLUMN owner_id;
ALTER TABLE public.accounts DROP COLUMN role;
ALTER INDEX public.account_sessions_account_id_idx
    RENAME TO admin_sessions_admin_id_idx;
ALTER TABLE public.account_sessions RENAME COLUMN account_id TO admin_id;
ALTER TABLE public.account_sessions RENAME TO admin_sessions;
ALTER TABLE public.accounts RENAME TO admin_accounts;
-- Fails if two owners now share a channel name; rename one first.
CREATE UNIQUE INDEX channels_name_key ON public.channels (lower(name));
