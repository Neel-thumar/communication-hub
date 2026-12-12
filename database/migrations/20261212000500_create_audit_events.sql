-- migrate:up
CREATE TABLE public.audit_events (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    occurred_at timestamptz NOT NULL DEFAULT now(),
    action text NOT NULL,
    actor_type text NOT NULL CHECK (actor_type IN ('admin', 'device', 'operator', 'anonymous')),
    actor_id text,
    actor_label text,
    target_type text,
    target_id text,
    target_label text,
    ip text,
    details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (octet_length(details::text) <= 4096)
);

CREATE INDEX audit_events_occurred_at_idx ON public.audit_events (occurred_at);
CREATE INDEX audit_events_action_seq_idx ON public.audit_events (action text_pattern_ops, seq DESC);

-- migrate:down
DROP TABLE public.audit_events;
