-- migrate:up
-- Sign in with Google: which outside identity belongs to which account. Only
-- the provider's stable user id is kept, never the email address. Additive for
-- the previous release (accounts made this way still get a password hash, of a
-- random secret nobody knows).
CREATE TABLE public.account_identities (
    provider text NOT NULL CHECK (provider IN ('google')),
    subject text NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 255),
    account_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (provider, subject)
);

CREATE INDEX account_identities_account_idx
    ON public.account_identities (account_id);

-- migrate:down
DROP TABLE public.account_identities;
