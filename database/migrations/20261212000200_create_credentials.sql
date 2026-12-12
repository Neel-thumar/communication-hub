-- migrate:up
CREATE TABLE public.credentials (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id uuid NOT NULL REFERENCES public.devices (id),
    token_verifier bytea NOT NULL CHECK (octet_length(token_verifier) = 32),
    scopes text[] NOT NULL CHECK (cardinality(scopes) > 0),
    allowed_channel_ids uuid[] NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    last_used_at timestamptz
);

CREATE INDEX credentials_device_id_idx ON public.credentials (device_id);

-- migrate:down
DROP TABLE public.credentials;
