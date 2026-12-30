
create table public.ride_chat_consent (
 booking_id uuid not null references public.bookings(id) on delete cascade,
 driver_id uuid not null references public.drivers(id) on delete cascade,
 channel text not null check(channel in ('guest','dispatch')),
 actor_hash text not null check(length(actor_hash)=64),
 version integer not null default 1,
 accepted_at timestamptz not null default now(),
 primary key(booking_id,driver_id,channel,actor_hash,version)
);
create table public.ride_chat_blocks (
 driver_id uuid not null references public.drivers(id) on delete cascade,
 peer text not null,
 client_id uuid references public.clients(id) on delete cascade,
 blocked_by text not null check(blocked_by in ('customer','driver','dispatcher')),
 created_at timestamptz not null default now(),
 primary key(driver_id,peer)
);
create table public.ride_chat_reports (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null references public.bookings(id) on delete cascade,
 driver_id uuid not null references public.drivers(id) on delete cascade,
 channel text not null check(channel in ('guest','dispatch')),
 reporter text not null check(reporter in ('customer','driver','dispatcher')),
 actor_hash text not null check(length(actor_hash)=64),
 subject_key text not null,
 message_id uuid references public.ride_chat_messages(id) on delete set null,
 reason text not null check(reason in ('harassment','threats','sexual','spam','privacy','other')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 moderation_action text check(moderation_action in ('reviewed','blocked')),
 unique(booking_id,driver_id,channel,actor_hash,subject_key)
);
alter table public.ride_chat_consent enable row level security;
alter table public.ride_chat_blocks enable row level security;
alter table public.ride_chat_reports enable row level security;
revoke all on public.ride_chat_consent, public.ride_chat_blocks, public.ride_chat_reports from public, anon, authenticated;
grant select,insert,update,delete on public.ride_chat_consent, public.ride_chat_blocks, public.ride_chat_reports to service_role;
create index ride_chat_blocks_client_idx on public.ride_chat_blocks(client_id);
create index ride_chat_reporting_created_idx on public.ride_chat_reports(created_at desc);
create index ride_chat_reports_driver_idx on public.ride_chat_reports(driver_id);
create index ride_chat_reports_message_idx on public.ride_chat_reports(message_id);
create index ride_chat_consent_driver_idx on public.ride_chat_consent(driver_id);
