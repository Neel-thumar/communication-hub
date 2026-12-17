-- migrate:up
-- App sign-in: an account session can now be a long-lived "app" session that
-- a native app sends as a bearer token (no cookie, no CSRF). Additive only, so
-- the previous release keeps working between "migrate" and "deploy": existing
-- rows and rows it writes default to kind 'browser'.
ALTER TABLE public.account_sessions
    ADD COLUMN kind text NOT NULL DEFAULT 'browser'
        CHECK (kind IN ('browser', 'app')),
    ADD COLUMN label text
        CHECK (label IS NULL OR char_length(label) BETWEEN 1 AND 60);

CREATE INDEX account_sessions_app_idx
    ON public.account_sessions (account_id, created_at DESC)
    WHERE kind = 'app';

-- migrate:down
DROP INDEX public.account_sessions_app_idx;
ALTER TABLE public.account_sessions DROP COLUMN label, DROP COLUMN kind;
