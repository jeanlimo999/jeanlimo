
create table public.play_review_accounts (
 username text primary key,
 salt text not null check (length(salt)=48),
 password_hash text not null check (length(password_hash)=64),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create table public.play_review_sessions (
 id uuid primary key default gen_random_uuid(),
 username text not null references public.play_review_accounts(username) on delete cascade,
 token_hash text not null unique check(length(token_hash)=64),
 state jsonb not null check (jsonb_typeof(state)='object' and octet_length(state::text)<500000),
 revision bigint not null default 0,
 expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
create index play_review_sessions_expiry on public.play_review_sessions(expires_at);
create index play_review_sessions_username on public.play_review_sessions(username);
alter table public.play_review_accounts enable row level security;
alter table public.play_review_sessions enable row level security;
revoke all on public.play_review_accounts,public.play_review_sessions from public,anon,authenticated;
grant select,insert,update,delete on public.play_review_accounts,public.play_review_sessions to service_role;
