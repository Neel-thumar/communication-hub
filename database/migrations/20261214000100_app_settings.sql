-- migrate:up
-- Platform configuration as data: one row per setting, changed by admins at
-- any time without a redeploy. The application knows each key's type, range
-- and default (packages/application/src/settings.ts); a missing row means
-- "use the default", so adding a new setting needs no migration.
CREATE TABLE public.app_settings (
    key text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_.]{0,63}$'),
    value jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by uuid REFERENCES public.accounts (id) ON DELETE SET NULL
);

-- Seed the current behaviour so the table shows the live values from day one.
INSERT INTO public.app_settings (key, value) VALUES
    ('signup.enabled', 'true'),
    ('guests.enabled', 'true'),
    ('pairing.enabled', 'true'),
    ('welcome_chat.enabled', 'true'),
    ('limits.default_devices', '50'),
    ('limits.default_channels', '50'),
    ('maintenance.read_only', 'false'),
    ('maintenance.message', '""');

-- migrate:down
DROP TABLE public.app_settings;
