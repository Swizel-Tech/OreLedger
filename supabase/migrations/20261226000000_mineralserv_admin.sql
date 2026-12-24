-- ============================================================================
-- MINERALSERV ADMIN, COMPANY LINKS AND SUPPORT MESSAGES
--
--   1. each company gets a short name for its own sign-in link (/wendish)
--   2. what a sign-in page may show about a company before anyone signs in
--   3. messages between a company and Mineralserv, both ways
--   4. the figures the Mineralserv admin area shows about each company:
--      how much the app is used, never amounts, customers or stock
--   5. Wendish Global's own logo, put back
--
-- Run after 20261225010000_company_branding.sql. Safe to run more than once.
-- ============================================================================


-- 1. A SHORT NAME FOR EACH COMPANY'S LINK ------------------------------------

alter table public.companies add column if not exists slug text;

-- "Jos Tin Works Limited" -> "jos-tin-works". Words that every company has are
-- dropped, names the app itself uses are avoided, and a number is added if taken.
create or replace function public.make_company_slug(p_name text, p_company uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
  candidate text;
  n int := 1;
  reserved text[] := array[
    'login', 'register', 'admin', 'dashboard', 'lots', 'purchases', 'stock', 'prices', 'sales', 'invoices',
    'payments', 'payroll', 'expenses', 'investors', 'parties', 'payback', 'reports', 'team', 'settings',
    'account', 'platform', 'support', 'api', 'auth', 'preview', 'no-access', 'icons', 'www', 'app',
    'mineralserv', 'help', 'about', 'pricing', 'contact', 'terms', 'privacy', 'company', 'companies'
  ];
begin
  base := regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', '-', 'g');
  base := regexp_replace(base, '(-(limited|ltd|plc|nigeria|nig|company|co|enterprises|ventures|global))+$', '');
  base := left(trim(both '-' from base), 40);
  base := trim(both '-' from base);
  if length(base) < 2 then
    base := 'company';
  end if;

  candidate := base;
  while candidate = any (reserved)
     or exists (select 1 from public.companies c where c.slug = candidate and c.id is distinct from p_company) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  return candidate;
end;
$$;

revoke execute on function public.make_company_slug(text, uuid) from public, anon, authenticated;

-- The first company keeps the short, familiar one.
update public.companies set slug = 'wendish'
where id = '00000000-0000-4000-8000-000000000001' and slug is null
  and not exists (select 1 from public.companies where slug = 'wendish');

do $$
declare
  c record;
begin
  for c in select id, name from public.companies where slug is null order by created_at loop
    update public.companies set slug = public.make_company_slug(c.name, c.id) where id = c.id;
  end loop;
end;
$$;

alter table public.companies alter column slug set not null;
create unique index if not exists companies_slug_key on public.companies (slug);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'companies_slug_format') then
    alter table public.companies add constraint companies_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 2 and 48);
  end if;
end;
$$;

create or replace function public.companies_set_slug()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.slug is null or new.slug = '' then
    new.slug := public.make_company_slug(new.name, new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists companies_set_slug on public.companies;
create trigger companies_set_slug before insert on public.companies
  for each row execute function public.companies_set_slug();


-- 2. WHAT A SIGN-IN PAGE MAY SHOW --------------------------------------------
-- A company's own sign-in page shows its name, logo and colours to anyone who
-- has the link. Nothing else about the company can be read without signing in,
-- and only companies in use have a page.

create or replace function public.company_public(p_slug text)
returns table (name text, slug text, logo text, brand_color text, menu_color text)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(s.business_name, c.name), c.slug, s.brand_logo, s.brand_color, s.menu_color
  from public.companies c
  left join public.settings s on s.company_id = c.id
  where c.slug = lower(p_slug) and c.status = 'active';
$$;

revoke execute on function public.company_public(text) from public;
grant execute on function public.company_public(text) to anon, authenticated;


-- 3. MESSAGES BETWEEN A COMPANY AND MINERALSERV ------------------------------

-- The company a person manages (owner or admin), whatever the company's status:
-- a company that is waiting or switched off must still be able to write to us.
create or replace function public.my_managed_company_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select u.company_id from public.app_users u
  where u.user_id = (select auth.uid()) and u.active and u.role in ('owner', 'admin');
$$;

grant execute on function public.my_managed_company_id() to authenticated;

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  -- true: written by Mineralserv to the company. false: written by the company.
  from_platform boolean not null,
  author uuid default auth.uid(),
  author_name text,
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  -- When the other side opened it.
  read_at timestamptz
);

create index if not exists support_messages_company on public.support_messages (company_id, created_at);

alter table public.support_messages enable row level security;

-- A company's owner and admins see their own conversation; Mineralserv admins see every one.
drop policy if exists support_messages_read on public.support_messages;
create policy support_messages_read on public.support_messages
  for select to authenticated
  using (company_id = (select public.my_managed_company_id()) or (select public.is_platform_admin()));

-- Each side can only write as itself.
drop policy if exists support_messages_write on public.support_messages;
create policy support_messages_write on public.support_messages
  for insert to authenticated
  with check (
    (not from_platform and company_id = (select public.my_managed_company_id()))
    or (from_platform and (select public.is_platform_admin()))
  );

-- Marking as read: each side marks what the other side wrote.
drop policy if exists support_messages_mark_read on public.support_messages;
create policy support_messages_mark_read on public.support_messages
  for update to authenticated
  using (
    (from_platform and company_id = (select public.my_managed_company_id()))
    or (not from_platform and (select public.is_platform_admin()))
  )
  with check (true);

grant select, insert on public.support_messages to authenticated;
grant update (read_at) on public.support_messages to authenticated;


-- 4. WHAT THE MINERALSERV ADMIN AREA SEES ------------------------------------
-- One row per company: who to contact, and how much the app is being used.
-- Counts only. No amounts, no customer or supplier names, no stock: a company's
-- books stay the company's.

create or replace function public.platform_overview()
returns table (
  id uuid, name text, slug text, status text, status_reason text, created_at timestamptz, decided_at timestamptz,
  contact_name text, contact_phone text, contact_email text, shed_address text, notes text,
  owner_name text, owner_email text,
  people bigint, people_active bigint,
  last_activity timestamptz, changes_30d bigint, changes_7d bigint,
  deliveries bigint, invoices bigint, payments bigint, contacts bigint, sales bigint,
  has_logo boolean, unread bigint, last_message timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id, c.name, c.slug, c.status, c.status_reason, c.created_at, c.decided_at,
    c.contact_name, c.contact_phone, c.contact_email, c.shed_address, c.notes,
    o.full_name, o.email,
    (select count(*) from public.app_users u where u.company_id = c.id),
    (select count(*) from public.app_users u where u.company_id = c.id and u.active),
    (select max(a.at) from public.audit_log a where a.company_id = c.id),
    (select count(*) from public.audit_log a where a.company_id = c.id and a.at > now() - interval '30 days'),
    (select count(*) from public.audit_log a where a.company_id = c.id and a.at > now() - interval '7 days'),
    (select count(*) from public.lots x where x.company_id = c.id and x.voided_at is null),
    (select count(*) from public.invoices x where x.company_id = c.id and x.voided_at is null),
    (select count(*) from public.payments x where x.company_id = c.id and x.voided_at is null),
    (select count(*) from public.parties x where x.company_id = c.id),
    (select count(*) from public.sales x where x.company_id = c.id and x.voided_at is null),
    exists (select 1 from public.settings s where s.company_id = c.id and s.brand_logo is not null),
    (select count(*) from public.support_messages m where m.company_id = c.id and not m.from_platform and m.read_at is null),
    (select max(m.created_at) from public.support_messages m where m.company_id = c.id)
  from public.companies c
  left join lateral (
    select u.full_name, u.email from public.app_users u
    where u.company_id = c.id and u.role = 'owner' order by u.created_at limit 1
  ) o on true
  where public.is_platform_admin()
  order by (c.status = 'pending') desc, c.created_at desc;
$$;

revoke execute on function public.platform_overview() from public, anon;
grant execute on function public.platform_overview() to authenticated;

-- How busy the whole platform is, day by day, for the last 30 days.
create or replace function public.platform_activity()
returns table (day date, changes bigint, companies bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select d::date,
         (select count(*) from public.audit_log a where a.company_id is not null and (a.at at time zone 'Africa/Lagos')::date = d::date),
         (select count(distinct a.company_id) from public.audit_log a where a.company_id is not null and (a.at at time zone 'Africa/Lagos')::date = d::date)
  from generate_series((now() at time zone 'Africa/Lagos')::date - 29, (now() at time zone 'Africa/Lagos')::date, interval '1 day') d
  where public.is_platform_admin()
  order by 1;
$$;

revoke execute on function public.platform_activity() from public, anon;
grant execute on function public.platform_activity() to authenticated;


-- 5. WENDISH GLOBAL'S OWN LOGO -----------------------------------------------
-- The green squares and navy circle the app carried before it became Mineralserv.
-- Only set where the company has not chosen a logo of its own.

alter table public.settings disable trigger user;
update public.settings
set brand_logo = 'data:image/png;base64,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'
where company_id = '00000000-0000-4000-8000-000000000001' and brand_logo is null;
alter table public.settings enable trigger user;

notify pgrst, 'reload schema';
