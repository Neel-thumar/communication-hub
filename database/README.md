# PostgreSQL migrations

[migrations/](./migrations/) is the canonical schema history. The local
PostgreSQL database is created by Compose; dbmate applies migrations to the
existing database using `DATABASE_URL` from the environment or `.env`.

```sh
pnpm db:up
pnpm db:status
pnpm db:migrate
pnpm db:status --exit-code
```

Add new SQL with
`pnpm exec dbmate --migrations-dir database/migrations new descriptive_name`.
Use unique ordered timestamps and transactional migrations. Never edit an
applied migration.
Test against an empty test database and, once previous releases exist, against
the previous release schema. Running `pnpm db:migrate` again should apply
nothing. Do not assume that a down migration is safe to run on valuable data;
the initial down migration drops the device table.

Apply migrations as a separate release step, not on API startup. Production
needs an explicitly provisioned database, secure connection settings, a backup
strategy, and separate migration and runtime credentials.
