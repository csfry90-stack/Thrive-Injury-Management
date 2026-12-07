-- Thrive Membership and injuries that aren't workers compensation claims.
-- Replaces the Essential / Professional / Complete tiers.

-- ---------------------------------------------------------------------------
-- Membership plan on each employer
-- ---------------------------------------------------------------------------
create type public.membership_plan as enum ('none', 'on_call', 'up_to_30', 'staff_31_75', 'staff_76_150', 'custom');

alter table public.employers
  add column membership public.membership_plan not null default 'none',
  add column included_hours numeric(4, 1) not null default 0 check (included_hours >= 0 and included_hours <= 200),
  add column membership_since date;

update public.employers set
  membership = case tier when 'Essential' then 'up_to_30' when 'Professional' then 'staff_31_75' else 'staff_76_150' end::public.membership_plan,
  included_hours = case tier when 'Essential' then 2 when 'Professional' then 4 else 6 end,
  membership_since = start_date;

alter table public.employers drop column tier;
drop type public.service_tier;

-- ---------------------------------------------------------------------------
-- Case type: Thrive manages every injury, not only lodged claims
-- ---------------------------------------------------------------------------
create type public.case_type as enum ('early_intervention', 'non_work', 'claim');

alter table public.cases
  add column case_type public.case_type not null default 'claim',
  add column complex boolean not null default false;

-- Claim stages (lodged, accepted) only apply to lodged claims.
create or replace function private.check_case_stage() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.case_type <> 'claim' and new.stage in (1, 2) then new.stage := 3; end if;
  if new.case_type <> 'claim' then new.complex := false; end if;
  return new;
end $$;
create trigger cases_stage_fits_type before insert or update on public.cases
  for each row execute function private.check_case_stage();

-- ---------------------------------------------------------------------------
-- Hours: membership hours or covered by a claim fee; can be employer-level
-- (prevention work, advice) with no case.
-- ---------------------------------------------------------------------------
create type public.hours_basis as enum ('membership', 'claim');

alter table public.time_entries
  alter column case_id drop not null,
  add column basis public.hours_basis not null default 'membership';
alter table public.time_entries add constraint time_entries_employer_fk
  foreign key (employer_id) references public.employers (id) on delete cascade;
create index on public.time_entries (employer_id, worked_on);

update public.time_entries t set basis = 'claim'
  from public.cases c where c.id = t.case_id and c.case_type = 'claim';

-- Employers see their monthly membership hours totals (not the entries).
create or replace function public.membership_hours(p_employer uuid, p_from date)
returns table (month date, hours numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_read_employer(p_employer) then
    raise exception 'employer not found' using errcode = 'P0002';
  end if;
  return query
    select date_trunc('month', t.worked_on)::date, sum(t.hours)
      from public.time_entries t
     where t.employer_id = p_employer and t.basis = 'membership' and t.worked_on >= p_from
     group by 1 order by 1;
end $$;
revoke execute on function public.membership_hours(uuid, date) from public, anon;
grant execute on function public.membership_hours(uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- open_case takes the case type
-- ---------------------------------------------------------------------------
drop function public.open_case(uuid, text, text, text, text, date, text, text);
create or replace function public.open_case(
  p_employer uuid, p_worker_name text, p_job_title text, p_site text,
  p_injury text, p_injury_date date, p_claim_number text, p_insurer text,
  p_case_type public.case_type default 'early_intervention'
) returns text
language plpgsql security definer set search_path = ''
as $$
declare w uuid; c public.cases;
begin
  if not private.is_thrive() then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.workers (employer_id, full_name, job_title, site)
  values (p_employer, trim(p_worker_name), nullif(trim(p_job_title), ''), nullif(trim(p_site), ''))
  returning id into w;
  insert into public.cases (employer_id, worker_id, injury, injury_date, claim_number, insurer, stage, hours_per_day_now, case_type)
  values (p_employer, w, trim(p_injury), p_injury_date, nullif(trim(p_claim_number), ''), nullif(trim(p_insurer), ''),
          case when p_case_type = 'claim' and nullif(trim(p_claim_number), '') is not null then 1 else 0 end,
          case when p_case_type = 'claim' then 0 end, p_case_type)
  returning * into c;
  insert into public.case_events (case_id, employer_id, occurred_on, body, is_key, created_by)
  values (c.id, c.employer_id, coalesce(p_injury_date, (now() at time zone 'Australia/Perth')::date), 'Injury reported.', true, auth.uid());
  insert into public.case_events (case_id, employer_id, body, is_key, created_by)
  values (c.id, c.employer_id, 'Case opened. ' || coalesce((select full_name from public.profiles where id = auth.uid()), 'Thrive') || ' (Thrive) coordinating.', true, auth.uid());
  return c.ref;
end $$;
revoke execute on function public.open_case(uuid, text, text, text, text, date, text, text, public.case_type) from public, anon;
grant execute on function public.open_case(uuid, text, text, text, text, date, text, text, public.case_type) to authenticated;
