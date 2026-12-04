-- Thrive client portal: initial schema.
--
-- Security model
--   * Every case record carries employer_id, and a composite foreign key ties it
--     to its parent's employer_id, so a row can never point at another
--     employer's case.
--   * Row-level security is on for every table. Employers read only rows for
--     their own employer_id. Only Thrive admins write case data.
--   * Every policy requires a second sign-in factor (aal2), so a stolen password
--     alone reads nothing.
--   * Medical notes, private notes and hours are Thrive-only tables.
--   * An audit trigger records every insert, update and delete. Views and
--     downloads are recorded through private.log_audit().

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('thrive_admin', 'employer_admin', 'employer_user');
create type public.service_tier as enum ('Essential', 'Professional', 'Complete');
create type public.meeting_state as enum ('pending', 'confirmed', 'change_requested');
create type public.document_action as enum ('sign', 'complete');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.employers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  abn text,
  industry text,
  tier public.service_tier not null default 'Essential',
  start_date date,
  coordinator_name text not null default 'Cam Fry',
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  job_title text,
  role public.user_role not null,
  employer_id uuid references public.employers (id) on delete restrict,
  can_update_rtw boolean not null default false,
  created_at timestamptz not null default now(),
  constraint profiles_employer_matches_role check (
    (role = 'thrive_admin' and employer_id is null)
    or (role <> 'thrive_admin' and employer_id is not null)
  )
);
create index on public.profiles (employer_id);

create table public.workers (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.employers (id) on delete restrict,
  full_name text not null check (length(trim(full_name)) > 0),
  job_title text,
  site text,
  start_date date,
  created_at timestamptz not null default now(),
  unique (id, employer_id)
);
create index on public.workers (employer_id);

create sequence public.case_ref_seq start 1001;

create table public.cases (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('TH-' || nextval('public.case_ref_seq')),
  employer_id uuid not null references public.employers (id) on delete restrict,
  worker_id uuid not null,
  injury text not null,
  injury_date date,
  claim_number text,
  insurer text,
  -- 0 Injury reported, 1 Claim lodged, 2 Claim accepted, 3 Treatment,
  -- 4 Graduated return to work, 5 Full duties, 6 Case closed
  stage smallint not null default 0 check (stage between 0 and 6),
  hours_per_day_now numeric(4, 2) check (hours_per_day_now >= 0 and hours_per_day_now <= 24),
  hours_per_day_full numeric(4, 2) not null default 7.6 check (hours_per_day_full > 0 and hours_per_day_full <= 24),
  days_lost integer not null default 0 check (days_lost >= 0),
  next_step text,
  rtw_goal text,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (id, employer_id),
  foreign key (worker_id, employer_id) references public.workers (id, employer_id) on delete restrict
);
create index on public.cases (employer_id);

-- Capacity and restrictions only. Diagnosis and treatment never go here.
create table public.capacity_certificates (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null,
  employer_id uuid not null,
  capacity text not null,
  restrictions text,
  valid_from date,
  valid_to date,
  created_at timestamptz not null default now(),
  foreign key (case_id, employer_id) references public.cases (id, employer_id) on delete cascade
);
create index on public.capacity_certificates (case_id);

create table public.rtw_weeks (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null,
  employer_id uuid not null,
  week_no smallint not null check (week_no between 1 and 104),
  planned_hours_per_day numeric(4, 2) not null check (planned_hours_per_day >= 0 and planned_hours_per_day <= 24),
  actual_hours_per_day numeric(4, 2) check (actual_hours_per_day >= 0 and actual_hours_per_day <= 24),
  unique (case_id, week_no),
  foreign key (case_id, employer_id) references public.cases (id, employer_id) on delete cascade
);

create table public.duties (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null,
  employer_id uuid not null,
  description text not null,
  allowed boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (case_id, employer_id) references public.cases (id, employer_id) on delete cascade
);
create index on public.duties (case_id);

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null,
  employer_id uuid not null,
  starts_at timestamptz not null,
  title text not null,
  location text,
  state public.meeting_state not null default 'pending',
  responded_by uuid references public.profiles (id) on delete set null,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (case_id, employer_id) references public.cases (id, employer_id) on delete cascade
);
create index on public.meetings (case_id);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null,
  employer_id uuid not null,
  name text not null,
  description text,
  storage_path text not null unique,
  mime_type text,
  size_bytes bigint,
  shared_with_employer boolean not null default false,
  employer_action public.document_action,
  action_done_at timestamptz,
  action_done_by uuid references public.profiles (id) on delete set null,
  uploaded_by uuid references public.profiles (id) on delete set null,
  uploaded_at timestamptz not null default now(),
  foreign key (case_id, employer_id) references public.cases (id, employer_id) on delete cascade
);
create index on public.documents (case_id);

create table public.case_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null,
  employer_id uuid not null,
  occurred_on date not null default ((now() at time zone 'Australia/Perth')::date),
  body text not null,
  is_key boolean not null default false,
  visible_to_employer boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (case_id, employer_id) references public.cases (id, employer_id) on delete cascade
);
create index on public.case_events (case_id, occurred_on desc);

-- Thrive only.
create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null,
  employer_id uuid not null,
  worked_on date not null default ((now() at time zone 'Australia/Perth')::date),
  hours numeric(5, 2) not null check (hours > 0 and hours <= 24),
  activity text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (case_id, employer_id) references public.cases (id, employer_id) on delete cascade
);
create index on public.time_entries (case_id, worked_on desc);

-- Thrive only. Medical and private notes live here.
create table public.case_notes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null,
  employer_id uuid not null,
  body text not null,
  author_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (case_id, employer_id) references public.cases (id, employer_id) on delete cascade
);
create index on public.case_notes (case_id, created_at desc);

-- Append-only. No policy allows insert, update or delete; rows arrive only
-- through the security-definer functions below.
create table public.audit_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_role text,
  action text not null,
  table_name text,
  record_id uuid,
  case_id uuid,
  employer_id uuid,
  changed_columns text[],
  detail jsonb
);
create index on public.audit_events (case_id, at desc);
create index on public.audit_events (at desc);

-- ---------------------------------------------------------------------------
-- Helper functions (private schema, not exposed through the API)
-- ---------------------------------------------------------------------------
create or replace function private.mfa_ok() returns boolean
language sql stable
as $$ select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' $$;

create or replace function private.my_role() returns public.user_role
language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = auth.uid() $$;

create or replace function private.my_employer() returns uuid
language sql stable security definer set search_path = ''
as $$ select employer_id from public.profiles where id = auth.uid() $$;

create or replace function private.is_thrive() returns boolean
language sql stable security definer set search_path = ''
as $$ select private.mfa_ok() and coalesce(private.my_role() = 'thrive_admin', false) $$;

-- True when the signed-in employer user may read rows for this employer.
create or replace function private.can_read_employer(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select private.mfa_ok() and (private.is_thrive() or (target is not null and target = private.my_employer())) $$;

grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Audit
-- ---------------------------------------------------------------------------
create or replace function private.log_audit(
  p_action text, p_table text, p_record uuid, p_case uuid, p_employer uuid,
  p_changed text[] default null, p_detail jsonb default null
) returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_events (actor_id, actor_role, action, table_name, record_id, case_id, employer_id, changed_columns, detail)
  values (auth.uid(), coalesce(private.my_role()::text, auth.role()), p_action, p_table, p_record, p_case, p_employer, p_changed, p_detail);
$$;

-- Records who changed which row and which columns. Values are not copied, so
-- the audit log does not become a second store of health information.
create or replace function private.audit_row() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  rec jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  changed text[];
  case_ref uuid;
begin
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into changed
    from jsonb_each(to_jsonb(new)) n
    join jsonb_each(to_jsonb(old)) o using (key)
    where n.value is distinct from o.value;
    if changed is null then return new; end if;
  end if;
  case_ref := case
    when tg_table_name = 'cases' then (rec ->> 'id')::uuid
    else nullif(rec ->> 'case_id', '')::uuid end;
  perform private.log_audit(
    lower(tg_op), tg_table_name, (rec ->> 'id')::uuid, case_ref,
    case when tg_table_name = 'employers' then (rec ->> 'id')::uuid else nullif(rec ->> 'employer_id', '')::uuid end,
    changed, null);
  return case when tg_op = 'DELETE' then old else new end;
end $$;

do $$
declare t text;
begin
  foreach t in array array['employers','profiles','workers','cases','capacity_certificates','rtw_weeks',
                           'duties','meetings','documents','case_events','time_entries','case_notes'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I
                    for each row execute function private.audit_row()', t);
  end loop;
end $$;

create or replace function private.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
create trigger cases_touch before update on public.cases
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.employers enable row level security;
alter table public.profiles enable row level security;
alter table public.workers enable row level security;
alter table public.cases enable row level security;
alter table public.capacity_certificates enable row level security;
alter table public.rtw_weeks enable row level security;
alter table public.duties enable row level security;
alter table public.meetings enable row level security;
alter table public.documents enable row level security;
alter table public.case_events enable row level security;
alter table public.time_entries enable row level security;
alter table public.case_notes enable row level security;
alter table public.audit_events enable row level security;

-- The anonymous role never reads anything.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- employers
create policy employers_read on public.employers for select to authenticated
  using (private.can_read_employer(id));
create policy employers_thrive_write on public.employers for all to authenticated
  using (private.is_thrive()) with check (private.is_thrive());

-- profiles: you can always read your own row (the app needs it to route you
-- after sign-in); colleagues only once the second factor is done.
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or private.can_read_employer(employer_id) or private.is_thrive());
create policy profiles_thrive_write on public.profiles for all to authenticated
  using (private.is_thrive()) with check (private.is_thrive());

-- Case data that employers can read.
do $$
declare t text;
begin
  foreach t in array array['workers','cases','capacity_certificates','rtw_weeks','duties','meetings'] loop
    execute format('create policy %1$s_read on public.%1$I for select to authenticated
                    using (private.can_read_employer(employer_id))', t);
    execute format('create policy %1$s_thrive_write on public.%1$I for all to authenticated
                    using (private.is_thrive()) with check (private.is_thrive())', t);
  end loop;
end $$;

-- Documents: employers see only what Thrive has shared.
create policy documents_read on public.documents for select to authenticated
  using (private.is_thrive() or (shared_with_employer and private.can_read_employer(employer_id)));
create policy documents_thrive_write on public.documents for all to authenticated
  using (private.is_thrive()) with check (private.is_thrive());

-- History: employers see only entries Thrive marks as visible.
create policy case_events_read on public.case_events for select to authenticated
  using (private.is_thrive() or (visible_to_employer and private.can_read_employer(employer_id)));
create policy case_events_thrive_write on public.case_events for all to authenticated
  using (private.is_thrive()) with check (private.is_thrive());

-- Thrive only.
create policy time_entries_thrive on public.time_entries for all to authenticated
  using (private.is_thrive()) with check (private.is_thrive());
create policy case_notes_thrive on public.case_notes for all to authenticated
  using (private.is_thrive()) with check (private.is_thrive());
create policy audit_events_thrive_read on public.audit_events for select to authenticated
  using (private.is_thrive());
revoke insert, update, delete, truncate on public.audit_events from authenticated;

-- ---------------------------------------------------------------------------
-- Actions employers can take (narrow, checked functions instead of write access)
-- ---------------------------------------------------------------------------
create or replace function public.respond_to_meeting(p_meeting uuid, p_state public.meeting_state)
returns void
language plpgsql security definer set search_path = ''
as $$
declare m public.meetings;
begin
  if p_state = 'pending' then raise exception 'invalid response'; end if;
  select * into m from public.meetings where id = p_meeting;
  if not found or not private.can_read_employer(m.employer_id) then
    raise exception 'meeting not found' using errcode = 'P0002';
  end if;
  update public.meetings
     set state = p_state, responded_by = auth.uid(), responded_at = now()
   where id = p_meeting;
  insert into public.case_events (case_id, employer_id, body, is_key, visible_to_employer, created_by)
  values (m.case_id, m.employer_id,
          case when p_state = 'confirmed' then 'Meeting confirmed: ' else 'Change requested for meeting: ' end || m.title,
          false, true, auth.uid());
end $$;

create or replace function public.complete_document_action(p_document uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare d public.documents;
begin
  select * into d from public.documents where id = p_document;
  if not found or not d.shared_with_employer or not private.can_read_employer(d.employer_id) then
    raise exception 'document not found' using errcode = 'P0002';
  end if;
  if d.employer_action is null or d.action_done_at is not null then
    return;
  end if;
  update public.documents set action_done_at = now(), action_done_by = auth.uid() where id = p_document;
  insert into public.case_events (case_id, employer_id, body, is_key, visible_to_employer, created_by)
  values (d.case_id, d.employer_id,
          case when d.employer_action = 'sign' then 'Signed by employer: ' else 'Completed by employer: ' end || d.name,
          false, true, auth.uid());
end $$;

-- Called by the app when someone opens a case page or downloads a document.
create or replace function public.log_access(p_action text, p_case uuid, p_document uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare emp uuid;
begin
  if p_action not in ('view_case', 'download_document') then raise exception 'invalid action'; end if;
  select employer_id into emp from public.cases where id = p_case;
  if emp is null or not private.can_read_employer(emp) then
    raise exception 'case not found' using errcode = 'P0002';
  end if;
  perform private.log_audit(p_action, case when p_document is null then 'cases' else 'documents' end,
                            coalesce(p_document, p_case), p_case, emp, null, null);
end $$;

-- Thrive opens a case: creates the worker and the case together.
create or replace function public.open_case(
  p_employer uuid, p_worker_name text, p_job_title text, p_site text,
  p_injury text, p_injury_date date, p_claim_number text, p_insurer text
) returns text
language plpgsql security definer set search_path = ''
as $$
declare w uuid; c public.cases;
begin
  if not private.is_thrive() then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.workers (employer_id, full_name, job_title, site)
  values (p_employer, trim(p_worker_name), nullif(trim(p_job_title), ''), nullif(trim(p_site), ''))
  returning id into w;
  insert into public.cases (employer_id, worker_id, injury, injury_date, claim_number, insurer, stage, hours_per_day_now)
  values (p_employer, w, trim(p_injury), p_injury_date, nullif(trim(p_claim_number), ''), nullif(trim(p_insurer), ''),
          case when nullif(trim(p_claim_number), '') is null then 0 else 1 end, 0)
  returning * into c;
  insert into public.case_events (case_id, employer_id, occurred_on, body, is_key, created_by)
  values (c.id, c.employer_id, coalesce(p_injury_date, (now() at time zone 'Australia/Perth')::date), 'Injury reported.', true, auth.uid());
  insert into public.case_events (case_id, employer_id, body, is_key, created_by)
  values (c.id, c.employer_id, 'Case opened. ' || coalesce((select full_name from public.profiles where id = auth.uid()), 'Thrive') || ' (Thrive) coordinating.', true, auth.uid());
  return c.ref;
end $$;

revoke execute on function public.open_case(uuid, text, text, text, text, date, text, text) from public, anon;
grant execute on function public.open_case(uuid, text, text, text, text, date, text, text) to authenticated;

revoke execute on function public.respond_to_meeting(uuid, public.meeting_state) from public, anon;
revoke execute on function public.complete_document_action(uuid) from public, anon;
revoke execute on function public.log_access(text, uuid, uuid) from public, anon;
grant execute on function public.respond_to_meeting(uuid, public.meeting_state) to authenticated;
grant execute on function public.complete_document_action(uuid) to authenticated;
grant execute on function public.log_access(text, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- File storage: private bucket. Files live at <employer_id>/<case_id>/<file>.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('case-documents', 'case-documents', false, 20971520)
on conflict (id) do nothing;

create policy case_documents_thrive_all on storage.objects for all to authenticated
  using (bucket_id = 'case-documents' and private.is_thrive())
  with check (bucket_id = 'case-documents' and private.is_thrive());

create policy case_documents_employer_read on storage.objects for select to authenticated
  using (
    bucket_id = 'case-documents'
    and exists (
      select 1 from public.documents d
      where d.storage_path = storage.objects.name
        and d.shared_with_employer
        and private.can_read_employer(d.employer_id)
    )
  );

-- Only the functions above may write audit rows.
revoke execute on function private.log_audit(text, text, uuid, uuid, uuid, text[], jsonb) from public, authenticated;
revoke execute on function private.audit_row() from public, authenticated;
