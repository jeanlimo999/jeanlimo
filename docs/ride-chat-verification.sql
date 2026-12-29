-- Chat-only step-up verification, with atomic per-account throttling.
-- No changes to existing login tables or booking records.
begin;
create table public.ride_chat_verification (
  subject_hash text primary key check (subject_hash ~ '^[0-9a-f]{64}$'),
  session_hash text not null check (session_hash ~ '^[0-9a-f]{64}$'),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  issued_at timestamptz not null,
  expires_at timestamptz not null,
  window_start timestamptz not null,
  request_count integer not null check (request_count between 1 and 5),
  attempts_remaining integer not null check (attempts_remaining between 0 and 5),
  consumed_at timestamptz
);
alter table public.ride_chat_verification enable row level security;
revoke all on table public.ride_chat_verification from public, anon, authenticated;
grant select, insert, update, delete on table public.ride_chat_verification to service_role;

create function public.ride_chat_issue_code(p_subject text, p_session text, p_code text)
returns boolean
language plpgsql security invoker set search_path = ''
as $$
declare
  issued text;
begin
  insert into public.ride_chat_verification as v
    (subject_hash,session_hash,code_hash,issued_at,expires_at,window_start,request_count,attempts_remaining,consumed_at)
  values (p_subject,p_session,p_code,now(),now()+interval '10 minutes',now(),1,5,null)
  on conflict(subject_hash) do update set
    session_hash=excluded.session_hash,
    code_hash=excluded.code_hash,
    issued_at=excluded.issued_at,
    expires_at=excluded.expires_at,
    window_start=case when v.window_start <= now()-interval '1 hour' then now() else v.window_start end,
    request_count=case when v.window_start <= now()-interval '1 hour' then 1 else v.request_count+1 end,
    attempts_remaining=5, consumed_at=null
  where v.issued_at <= now()-interval '60 seconds'
    and (v.window_start <= now()-interval '1 hour' or v.request_count < 5)
  returning v.subject_hash into issued;
  return issued is not null;
end;
$$;

create function public.ride_chat_verify_code(p_subject text, p_session text, p_code text)
returns boolean
language plpgsql security invoker set search_path = ''
as $$
declare
  matched boolean;
begin
  -- Every attempt consumes one try atomically; a correct code is single-use.
  update public.ride_chat_verification
  set attempts_remaining=attempts_remaining-1,
      consumed_at=case when code_hash=p_code then now() else null end
  where subject_hash=p_subject and session_hash=p_session and expires_at>now()
    and consumed_at is null and attempts_remaining>0
  returning code_hash=p_code into matched;
  return coalesce(matched,false);
end;
$$;
revoke all on function public.ride_chat_issue_code(text,text,text) from public, anon, authenticated;
revoke all on function public.ride_chat_verify_code(text,text,text) from public, anon, authenticated;
grant execute on function public.ride_chat_issue_code(text,text,text) to service_role;
grant execute on function public.ride_chat_verify_code(text,text,text) to service_role;
commit;
