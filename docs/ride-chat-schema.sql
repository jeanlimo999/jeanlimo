-- Additive migration; does not modify any existing bookings, drivers, or customers.
-- Only the existing server-side service_role client may access these tables.
begin;
create table public.ride_chat_guest_links (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  driver_id uuid not null references public.drivers(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index ride_chat_guest_links_booking_idx on public.ride_chat_guest_links(booking_id, driver_id);
create index ride_chat_guest_links_expiry_idx on public.ride_chat_guest_links(expires_at);
alter table public.ride_chat_guest_links enable row level security;
revoke all on table public.ride_chat_guest_links from public, anon, authenticated;
grant select, insert, delete on table public.ride_chat_guest_links to service_role;

create table public.ride_chat_messages (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  driver_id uuid not null references public.drivers(id) on delete cascade,
  channel text not null check (channel in ('guest','dispatch')),
  sender text not null check (
    (channel = 'guest' and sender in ('driver','customer')) or
    (channel = 'dispatch' and sender in ('driver','dispatcher'))
  ),
  client_nonce uuid not null,
  kind text not null check (kind in ('text','location')),
  body text,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint ride_chat_message_payload check (
    (kind = 'text' and body is not null and char_length(btrim(body)) between 1 and 2000 and lat is null and lng is null) or
    (kind = 'location' and body is null and lat is not null and lng is not null and lat between -90 and 90 and lng between -180 and 180)
  ),
  unique (booking_id, driver_id, channel, sender, client_nonce)
);
create index ride_chat_messages_room_idx on public.ride_chat_messages(booking_id, driver_id, channel, created_at desc, id desc);
create index ride_chat_messages_unread_idx on public.ride_chat_messages(booking_id, driver_id, channel, sender) where read_at is null;
alter table public.ride_chat_messages enable row level security;
revoke all on table public.ride_chat_messages from public, anon, authenticated;
grant select, insert, update on table public.ride_chat_messages to service_role;
commit;
