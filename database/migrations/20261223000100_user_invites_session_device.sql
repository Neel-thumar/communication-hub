-- migrate:up
-- Member invites: a member can make a one-use sign-up link (personal = true)
-- when the admin allows it. created_by becomes nullable so an account that made
-- links can still be deleted (accounts.invited_via keeps pointing at the link).
-- Session device: the phone an app session runs on, so disabling that device
-- can end the session too. Additive for the previous release.
ALTER TABLE public.signup_links
    ADD COLUMN personal boolean NOT NULL DEFAULT false,
    ALTER COLUMN created_by DROP NOT NULL;

CREATE INDEX signup_links_personal_idx
    ON public.signup_links (created_by, created_at DESC)
    WHERE personal;

ALTER TABLE public.account_sessions
    ADD COLUMN device_id uuid REFERENCES public.devices (id) ON DELETE SET NULL;

CREATE INDEX account_sessions_device_idx
    ON public.account_sessions (device_id)
    WHERE device_id IS NOT NULL;

-- migrate:down
DROP INDEX public.account_sessions_device_idx;
ALTER TABLE public.account_sessions DROP COLUMN device_id;
DROP INDEX public.signup_links_personal_idx;
-- Links of deleted accounts go to the oldest admin, so NOT NULL can return.
UPDATE public.signup_links SET created_by = (
    SELECT id FROM public.accounts WHERE role = 'admin'
    ORDER BY created_at LIMIT 1
) WHERE created_by IS NULL;
ALTER TABLE public.signup_links
    ALTER COLUMN created_by SET NOT NULL,
    DROP COLUMN personal;
