-- Recovery codes: a private code each person sets on their account page, so a
-- forgotten password can be changed from the sign-in page without any email.
-- Run once in the Supabase SQL editor, after 20261211000000_goods_numbering.sql.
-- Safe to run again.

create table if not exists public.account_recovery (
  user_id uuid primary key references auth.users(id) on delete cascade,
  -- Scrambled one way (scrypt), never the code itself.
  code_hash text not null,
  -- Wrong tries in a row, and when the lock (after 5) ends.
  failed_tries int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

-- Nobody signed in can read or change this table: there are no policies and no
-- grants. Only the server, with its secret key, touches it.
alter table public.account_recovery enable row level security;
revoke all on public.account_recovery from anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.account_recovery to service_role;
  end if;
end $$;

notify pgrst, 'reload schema';
