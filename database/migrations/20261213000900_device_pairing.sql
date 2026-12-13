-- migrate:up
-- Connect a device with a short code instead of pasting a token. The code is
-- shown to the owner once, is worth one token, and expires in minutes. Only a
-- keyed hash of it is stored; the token is made when the code is redeemed.
CREATE TABLE public.pairing_codes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code_hash bytea NOT NULL UNIQUE CHECK (octet_length(code_hash) = 32),
    owner_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    device_id uuid NOT NULL REFERENCES public.devices (id) ON DELETE CASCADE,
    scopes text[] NOT NULL,
    ttl_days integer NOT NULL CHECK (ttl_days BETWEEN 1 AND 365),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    used_at timestamptz
);

CREATE INDEX pairing_codes_device_idx ON public.pairing_codes (device_id, created_at DESC);

-- migrate:down
DROP TABLE public.pairing_codes;
