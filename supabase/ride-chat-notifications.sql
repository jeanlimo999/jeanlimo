-- Additive: server-only Web Push subscriptions and unread aggregation.
create table if not exists public.ride_chat_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null check (char_length(endpoint) between 16 and 2048),
  role text not null check (role in ('customer','driver','dispatcher')),
  subject text not null check (char_length(subject) between 1 and 320),
  session_hash text not null check (session_hash ~ '^[0-9a-f]{64}$'),
  p256dh text not null check (char_length(p256dh) = 87),
  auth text not null check (char_length(auth) = 22),
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  unique(endpoint,role)
);
create index if not exists ride_chat_push_recipient_idx on public.ride_chat_push_subscriptions(role,subject,expires_at);
create index if not exists ride_chat_push_session_idx on public.ride_chat_push_subscriptions(role,session_hash);
alter table public.ride_chat_push_subscriptions enable row level security;
revoke all on public.ride_chat_push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.ride_chat_push_subscriptions to service_role;

create or replace function public.ride_chat_unread_counts(p_role text, p_subject text, p_pilot uuid)
returns table(booking_id uuid, channel text, unread bigint)
language sql stable security invoker set search_path = ''
as $$
select m.booking_id, m.channel, count(*)
from public.ride_chat_messages m
join public.bookings b on b.id = m.booking_id and b.assigned_driver_id = m.driver_id
join public.drivers d on d.id = m.driver_id and d.active is true
where m.read_at is null
and (p_pilot is null or m.booking_id=p_pilot)
and lower(coalesce(b.status,'')) not in ('cancelled','canceled','completed','done','no_show','noshow')
and lower(coalesce(b.trip_status,'')) not in ('cancelled','canceled','dropped_off','completed','done','no_show','noshow')
and (b.ride_date is null or b.ride_date = '' or b.ride_date >= ((now() at time zone 'UTC')::date-2)::text)
and (
  (p_role='customer' and b.client_id::text=p_subject and m.channel='guest' and m.sender='driver')
  or (p_role='driver' and m.driver_id::text=p_subject and m.sender in ('customer','dispatcher'))
  or (p_role='dispatcher' and m.channel='dispatch' and m.sender='driver')
)
group by m.booking_id,m.channel;
$$;
revoke all on function public.ride_chat_unread_counts(text,text,uuid) from public, anon, authenticated;
grant execute on function public.ride_chat_unread_counts(text,text,uuid) to service_role;
