// Versioned, forward-only migrations. Applied inside one transaction holding pg_advisory_xact_lock, so concurrent
// starts serialise and each version is recorded exactly once in schema_migrations.
import type { Db } from "./client";

export const MIGRATIONS: { version: number; name: string; sql: string }[] = [
  {
    version: 1,
    name: "accounts_sessions_classes",
    sql: `
      create table users (
        id text primary key,
        email text,
        name text not null check (length(name) between 1 and 80),
        initials text not null,
        role text not null check (role in ('student', 'teacher')),
        password_hash text,
        is_demo boolean not null default false,
        created_at timestamptz not null default now()
      );
      create unique index users_email_key on users (lower(email)) where email is not null;

      create table sessions (
        token_hash text primary key,
        user_id text not null references users(id) on delete cascade,
        created_at timestamptz not null default now(),
        expires_at timestamptz not null,
        last_seen_at timestamptz not null default now(),
        user_agent text
      );
      create index sessions_user_idx on sessions (user_id);
      create index sessions_expiry_idx on sessions (expires_at);

      create table classes (
        id text primary key,
        teacher_id text not null references users(id) on delete cascade,
        name text not null check (length(name) between 1 and 80),
        kind text not null check (kind in ('school', 'placement')),
        join_code text not null unique,
        created_at timestamptz not null default now()
      );
      create index classes_teacher_idx on classes (teacher_id);

      create table class_members (
        class_id text not null references classes(id) on delete cascade,
        user_id text not null references users(id) on delete cascade,
        joined_at timestamptz not null default now(),
        primary key (class_id, user_id)
      );
      create index class_members_user_idx on class_members (user_id);

      create table rate_limits (
        key text not null,
        window_start bigint not null,
        count integer not null,
        primary key (key, window_start)
      );

      create table audit_log (
        id bigserial primary key,
        user_id text,
        action text not null,
        detail jsonb not null default '{}'::jsonb,
        ip text,
        at timestamptz not null default now()
      );
      create index audit_user_idx on audit_log (user_id, at desc);
    `,
  },
  {
    version: 2,
    name: "assignments_consents_jobs",
    sql: `
      create table assignments (
        id text primary key,
        class_id text not null references classes(id) on delete cascade,
        teacher_id text not null references users(id) on delete cascade,
        concept text not null,
        misconception text,
        note text not null default '' check (length(note) <= 300),
        due_at timestamptz not null,
        created_at timestamptz not null default now()
      );
      create index assignments_class_idx on assignments (class_id, created_at desc);

      create table consents (
        user_id text primary key references users(id) on delete cascade,
        share_interests boolean not null default false,
        updated_at timestamptz not null default now()
      );

      create table jobs (
        id bigserial primary key,
        kind text not null,
        dedupe_key text,
        payload jsonb not null default '{}'::jsonb,
        run_at timestamptz not null default now(),
        attempts integer not null default 0,
        max_attempts integer not null default 8,
        locked_until timestamptz,
        last_error text,
        done_at timestamptz,
        created_at timestamptz not null default now()
      );
      create index jobs_ready_idx on jobs (run_at) where done_at is null;
      create unique index jobs_dedupe_key on jobs (dedupe_key) where done_at is null and dedupe_key is not null;
      create index audit_detail_idx on audit_log using gin (detail);
    `,
  },
  {
    version: 3,
    name: "study_materials",
    sql: `
      create table materials (
        id text primary key,
        user_id text not null references users(id) on delete cascade,
        title text not null check (length(title) between 1 and 120),
        text text not null check (length(text) <= 20000),
        engine text not null,
        problems jsonb not null default '[]'::jsonb,
        chapters jsonb not null default '[]'::jsonb,
        created_at timestamptz not null default now()
      );
      create index materials_user_idx on materials (user_id, created_at desc);
    `,
  },
  {
    version: 4,
    name: "material_quiz",
    sql: `
      alter table materials add column quiz jsonb;
      alter table materials add column quiz_engine text;
    `,
  },
];

export async function migrate(db: Db) {
  await db.tx(async (q) => {
    await q.query("select pg_advisory_xact_lock(727101)");
    await q.query("create table if not exists schema_migrations (version integer primary key, name text not null, applied_at timestamptz not null default now())");
    const done = new Set((await q.query<{ version: number }>("select version from schema_migrations")).rows.map((r) => Number(r.version)));
    for (const m of MIGRATIONS) {
      if (done.has(m.version)) continue;
      for (const stmt of m.sql.split(/;\s*$/m).map((s) => s.trim()).filter(Boolean)) await q.query(stmt);
      await q.query("insert into schema_migrations (version, name) values ($1, $2)", [m.version, m.name]);
    }
  });
}
