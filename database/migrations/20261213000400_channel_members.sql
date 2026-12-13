-- migrate:up
-- Who belongs to a channel. A channel's owner is always a member with role
-- 'owner'; others join with 'member' (read and write) or 'readonly'. A device
-- may use a channel only while its OWNER is a member, so removing a member
-- cuts all of that person's devices off at once.
CREATE TABLE public.channel_members (
    channel_id uuid NOT NULL REFERENCES public.channels (id),
    account_id uuid NOT NULL REFERENCES public.accounts (id),
    role text NOT NULL CHECK (role IN ('owner', 'member', 'readonly')),
    joined_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (channel_id, account_id)
);

CREATE INDEX channel_members_account_idx ON public.channel_members (account_id);
-- Exactly one owner per channel.
CREATE UNIQUE INDEX channel_members_one_owner_idx
    ON public.channel_members (channel_id) WHERE role = 'owner';

INSERT INTO public.channel_members (channel_id, account_id, role)
SELECT id, owner_id, 'owner' FROM public.channels;

-- migrate:down
DROP TABLE public.channel_members;
