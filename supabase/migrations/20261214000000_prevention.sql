-- Prevention: each employer's prevention plan, the prevention work Thrive does
-- (site risk reviews, training, toolbox talks, check-ins), the hazard and
-- action register, and prevention documents.
-- Same rules as the rest of the portal: every policy needs the second sign-in
-- factor, employers read only their own records, employers write only through
-- narrow functions, and every change is audited.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.prevention_activity_type as enum (
  'site_risk_review', 'training', 'toolbox_talk', 'check_in', 'pdd',
  'procedure', 'leadership_report', 'assessment', 'other'
);
create type public.prevention_activity_status as enum ('planned', 'done', 'cancelled');
create type public.risk_rating as enum ('low', 'medium', 'high');
create type public.prevention_action_owner as enum ('employer', 'thrive');
create type public.prevention_action_status as enum ('open', 'in_progress', 'done');
create type public.prevention_document_category as enum ('procedure', 'register', 'pdd', 'training_record', 'report', 'other');

-- ---------------------------------------------------------------------------
-- Prevention plan: what each employer gets in a plan year
-- ---------------------------------------------------------------------------
create table public.prevention_plans (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.employers (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  notes text,
  created_at timestamptz not null default now(),
  check (ends_on > starts_on),
  unique (employer_id, starts_on),
  unique (id, employer_id)
);
create index on public.prevention_plans (employer_id, starts_on desc);

create table public.prevention_plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  employer_id uuid not null,
  activity_type public.prevention_activity_type not null,
  target smallint not null check (target between 0 and 52),
  unique (plan_id, activity_type),
  foreign key (plan_id, employer_id) references public.prevention_plans (id, employer_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Prevention activities: planned and completed work
-- ---------------------------------------------------------------------------
create table public.prevention_activities (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.employers (id) on delete cascade,
  activity_type public.prevention_activity_type not null,
  title text not null check (length(trim(title)) > 0),
  status public.prevention_activity_status not null default 'planned',
  held_on date not null,
  site text,
  attendees smallint check (attendees between 0 and 5000),
  summary text check (length(summary) <= 20000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, employer_id)
);
create index on public.prevention_activities (employer_id, held_on desc);
create trigger prevention_activities_touch before update on public.prevention_activities
  for each row execute function private.touch_updated_at();

-- Hours for an activity are logged as membership time. The link lets the
-- admin side show the hours beside the activity; employers still never read
-- time entries.
alter table public.time_entries
  add column prevention_activity_id uuid references public.prevention_activities (id) on delete set null;
create index on public.time_entries (prevention_activity_id);

-- ---------------------------------------------------------------------------
-- Hazard and action register
-- ---------------------------------------------------------------------------
create table public.prevention_actions (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.employers (id) on delete cascade,
  activity_id uuid,
  hazard text not null check (length(trim(hazard)) > 0),
  site text,
  risk public.risk_rating not null default 'medium',
  action text not null check (length(trim(action)) > 0),
  owner public.prevention_action_owner not null default 'employer',
  due_on date,
  status public.prevention_action_status not null default 'open',
  completed_on date,
  completed_by uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, employer_id),
  foreign key (activity_id, employer_id) references public.prevention_activities (id, employer_id) on delete set null (activity_id)
);
create index on public.prevention_actions (employer_id, status, due_on);
create trigger prevention_actions_touch before update on public.prevention_actions
  for each row execute function private.touch_updated_at();

-- Keeps completed_on in step with the status, whoever changes it.
create or replace function private.prevention_action_done() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.completed_on := coalesce(new.completed_on, (now() at time zone 'Australia/Perth')::date);
    new.completed_by := coalesce(new.completed_by, auth.uid());
  elsif new.status <> 'done' then
    new.completed_on := null;
    new.completed_by := null;
  end if;
  return new;
end $$;
create trigger prevention_actions_done before insert or update on public.prevention_actions
  for each row execute function private.prevention_action_done();

-- Updates and comments on each action, from Thrive or the employer.
create table public.prevention_action_updates (
  id uuid primary key default gen_random_uuid(),
  action_id uuid not null,
  employer_id uuid not null,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null,
  from_thrive boolean not null default false,
  body text check (length(body) <= 5000),
  new_status public.prevention_action_status,
  created_at timestamptz not null default now(),
  check (body is not null or new_status is not null),
  foreign key (action_id, employer_id) references public.prevention_actions (id, employer_id) on delete cascade
);
create index on public.prevention_action_updates (action_id, created_at);

-- ---------------------------------------------------------------------------
-- Prevention documents. Files live in the private bucket at
-- <employer_id>/prevention/<file>.
-- ---------------------------------------------------------------------------
create table public.prevention_documents (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references public.employers (id) on delete cascade,
  activity_id uuid,
  category public.prevention_document_category not null default 'other',
  name text not null check (length(trim(name)) > 0),
  description text,
  storage_path text not null unique,
  mime_type text,
  size_bytes bigint,
  shared_with_employer boolean not null default false,
  uploaded_by uuid references public.profiles (id) on delete set null,
  uploaded_at timestamptz not null default now(),
  check (storage_path like employer_id::text || '/prevention/%'),
  foreign key (activity_id, employer_id) references public.prevention_activities (id, employer_id) on delete set null (activity_id)
);
create index on public.prevention_documents (employer_id, uploaded_at desc);

-- ---------------------------------------------------------------------------
-- Security
-- ---------------------------------------------------------------------------
alter table public.prevention_plans enable row level security;
alter table public.prevention_plan_items enable row level security;
alter table public.prevention_activities enable row level security;
alter table public.prevention_actions enable row level security;
alter table public.prevention_action_updates enable row level security;
alter table public.prevention_documents enable row level security;
revoke all on public.prevention_plans, public.prevention_plan_items, public.prevention_activities,
  public.prevention_actions, public.prevention_action_updates, public.prevention_documents from anon;

do $$
declare t text;
begin
  foreach t in array array['prevention_plans', 'prevention_plan_items', 'prevention_activities',
                           'prevention_actions', 'prevention_action_updates'] loop
    execute format('create policy %1$s_read on public.%1$I for select to authenticated
                    using (private.can_read_employer(employer_id))', t);
    execute format('create policy %1$s_thrive_write on public.%1$I for all to authenticated
                    using (private.is_thrive()) with check (private.is_thrive())', t);
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I
                    for each row execute function private.audit_row()', t);
  end loop;
end $$;

-- Employers see a prevention document only once Thrive shares it.
create policy prevention_documents_read on public.prevention_documents for select to authenticated
  using (private.is_thrive() or (shared_with_employer and private.can_read_employer(employer_id)));
create policy prevention_documents_thrive_write on public.prevention_documents for all to authenticated
  using (private.is_thrive()) with check (private.is_thrive());
create trigger audit_prevention_documents after insert or update or delete on public.prevention_documents
  for each row execute function private.audit_row();

create policy prevention_documents_employer_read on storage.objects for select to authenticated
  using (
    bucket_id = 'case-documents'
    and exists (
      select 1 from public.prevention_documents d
      where d.storage_path = storage.objects.name
        and d.shared_with_employer
        and private.can_read_employer(d.employer_id)
    )
  );

-- ---------------------------------------------------------------------------
-- What employers can do
-- ---------------------------------------------------------------------------

-- Employers update the status of actions they own and comment on any of
-- their actions. They can't change the hazard, risk, owner or due date.
create or replace function public.update_prevention_action(
  p_action uuid, p_status public.prevention_action_status default null, p_comment text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare a public.prevention_actions; me public.profiles; c text := nullif(trim(coalesce(p_comment, '')), '');
begin
  select * into a from public.prevention_actions where id = p_action;
  if not found or not private.can_read_employer(a.employer_id) then
    raise exception 'action not found' using errcode = 'P0002';
  end if;
  select * into me from public.profiles where id = auth.uid();
  if p_status is not null and p_status = a.status then p_status := null; end if;
  if p_status is not null and me.role <> 'thrive_admin' and a.owner <> 'employer' then
    raise exception 'Thrive updates this action' using errcode = '42501';
  end if;
  if p_status is null and c is null then return; end if;
  if c is not null and length(c) > 5000 then raise exception 'comment too long'; end if;
  if p_status is not null then
    update public.prevention_actions set status = p_status where id = p_action;
  end if;
  insert into public.prevention_action_updates (action_id, employer_id, author_id, author_name, from_thrive, body, new_status)
  values (a.id, a.employer_id, me.id, me.full_name, me.role = 'thrive_admin', c, p_status);
end $$;
revoke execute on function public.update_prevention_action(uuid, public.prevention_action_status, text) from public, anon;
grant execute on function public.update_prevention_action(uuid, public.prevention_action_status, text) to authenticated;

-- Called by the app when someone downloads a prevention document.
create or replace function public.log_prevention_download(p_document uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare d public.prevention_documents;
begin
  select * into d from public.prevention_documents where id = p_document;
  if not found or not (private.is_thrive() or (d.shared_with_employer and private.can_read_employer(d.employer_id))) then
    raise exception 'document not found' using errcode = 'P0002';
  end if;
  perform private.log_audit('download_document', 'prevention_documents', d.id, null, d.employer_id, null, null);
end $$;
revoke execute on function public.log_prevention_download(uuid) from public, anon;
grant execute on function public.log_prevention_download(uuid) to authenticated;

revoke execute on function private.prevention_action_done() from public, authenticated;
