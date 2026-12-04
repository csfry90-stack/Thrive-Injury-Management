-- Stage 2: email alerts, return to work programs, case messages and email
-- logging, WA compliance dates, and letter templates.
-- The stage 1 rules still hold: every policy needs the second sign-in factor,
-- employers read only their own records, and every change is audited.

-- ---------------------------------------------------------------------------
-- Profiles: email alert preference
-- ---------------------------------------------------------------------------
alter table public.profiles add column email_alerts boolean not null default true;

-- Anyone can switch their own alerts on or off, and change nothing else.
create or replace function public.set_my_email_alerts(p_on boolean) returns void
language sql security definer set search_path = ''
as $$ update public.profiles set email_alerts = p_on where id = auth.uid() and private.mfa_ok() $$;
revoke execute on function public.set_my_email_alerts(boolean) from public, anon;
grant execute on function public.set_my_email_alerts(boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Cases: dates the WA compliance view needs
-- ---------------------------------------------------------------------------
alter table public.cases
  -- The day the worker first had an incapacity for work. Starts the 12-month
  -- employment obligation period.
  add column incapacity_start_date date,
  add column claim_received_date date,
  add column treating_doctor text,
  add column dismissal_notice_given_on date;

-- Certificates: what kind of capacity, so the app can tell when a program is required.
alter table public.capacity_certificates
  add column capacity_kind text not null default 'partial'
    check (capacity_kind in ('unfit', 'partial', 'fit'));
update public.capacity_certificates set capacity_kind = case
  when capacity ilike 'unfit%' then 'unfit'
  when capacity ilike 'fit%' then 'fit'
  else 'partial' end;

-- ---------------------------------------------------------------------------
-- Return to work programs (the employer's program, in the IM1 layout)
-- ---------------------------------------------------------------------------
create type public.program_status as enum ('draft', 'issued', 'agreed', 'superseded');

create table public.rtw_programs (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null,
  employer_id uuid not null,
  version smallint not null default 1,
  status public.program_status not null default 'draft',
  -- Snapshot of the certificate the program is based on. Duties and hours must
  -- stay inside these restrictions.
  certificate_id uuid references public.capacity_certificates (id) on delete set null,
  cert_capacity text,
  cert_restrictions text,
  cert_valid_from date,
  cert_valid_to date,
  treating_doctor text,
  goal text,
  start_date date,
  review_date date,
  schedule jsonb not null default '[]'::jsonb,  -- [{week_no, hours_per_day, days_per_week}]
  duties jsonb not null default '[]'::jsonb,    -- [{description, allowed}]
  supervisor_name text,
  supervisor_contact text,
  worker_consulted_on date,
  worker_agreed_on date,
  worker_concerns text,
  copy_to_worker_on date,
  copy_to_doctor_on date,
  employer_signed_by text,
  employer_signed_on date,
  issued_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (case_id, version),
  foreign key (case_id, employer_id) references public.cases (id, employer_id) on delete cascade
);
create index on public.rtw_programs (case_id);
create trigger rtw_programs_touch before update on public.rtw_programs
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Messages and logged emails on each case
-- ---------------------------------------------------------------------------
create type public.message_kind as enum ('message', 'email', 'phone');

create table public.case_messages (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null,
  employer_id uuid not null,
  kind public.message_kind not null default 'message',
  sender_id uuid references public.profiles (id) on delete set null,
  sender_name text not null,
  from_thrive boolean not null default false,
  body text not null check (length(body) <= 20000),
  -- Logged emails and calls
  direction text check (direction in ('in', 'out')),
  email_from text,
  email_to text,
  subject text,
  occurred_at timestamptz not null default now(),
  visible_to_employer boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (case_id, employer_id) references public.cases (id, employer_id) on delete cascade
);
create index on public.case_messages (case_id, occurred_at desc);

-- Employers post through this function so they can't set the sender, kind or visibility.
create or replace function public.post_case_message(p_case uuid, p_body text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare c public.cases; me public.profiles; new_id uuid;
begin
  select * into c from public.cases where id = p_case;
  if not found or not private.can_read_employer(c.employer_id) then
    raise exception 'case not found' using errcode = 'P0002';
  end if;
  if length(trim(coalesce(p_body, ''))) = 0 then raise exception 'empty message'; end if;
  select * into me from public.profiles where id = auth.uid();
  insert into public.case_messages (case_id, employer_id, kind, sender_id, sender_name, from_thrive, body, visible_to_employer)
  values (c.id, c.employer_id, 'message', me.id, me.full_name, me.role = 'thrive_admin', trim(p_body), true)
  returning id into new_id;
  return new_id;
end $$;
revoke execute on function public.post_case_message(uuid, text) from public, anon;
grant execute on function public.post_case_message(uuid, text) to authenticated;

-- Employers record their own sign-off on a program Thrive has issued.
create or replace function public.employer_sign_program(p_program uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare p public.rtw_programs; me public.profiles;
begin
  select * into p from public.rtw_programs where id = p_program;
  if not found or not private.can_read_employer(p.employer_id) or p.status not in ('issued', 'agreed') then
    raise exception 'program not found' using errcode = 'P0002';
  end if;
  select * into me from public.profiles where id = auth.uid();
  if me.role = 'thrive_admin' then raise exception 'the employer signs the program'; end if;
  update public.rtw_programs
     set employer_signed_by = me.full_name || coalesce(', ' || me.job_title, ''),
         employer_signed_on = (now() at time zone 'Australia/Perth')::date
   where id = p_program;
  insert into public.case_events (case_id, employer_id, body, is_key, visible_to_employer, created_by)
  values (p.case_id, p.employer_id, 'Return to work program version ' || p.version || ' signed by ' || me.full_name || '.', false, true, me.id);
end $$;
revoke execute on function public.employer_sign_program(uuid) from public, anon;
grant execute on function public.employer_sign_program(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Letter templates and letters
-- ---------------------------------------------------------------------------
create table public.letter_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger letter_templates_touch before update on public.letter_templates
  for each row execute function private.touch_updated_at();

create table public.letters (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null,
  employer_id uuid not null,
  template_id uuid references public.letter_templates (id) on delete set null,
  title text not null,
  body text not null,
  shared_with_employer boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (case_id, employer_id) references public.cases (id, employer_id) on delete cascade
);
create index on public.letters (case_id);
create trigger letters_touch before update on public.letters
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Alert log: one row per email item sent, so nobody gets the same alert twice.
-- Written only by the server with the secret key.
-- ---------------------------------------------------------------------------
create table public.alert_log (
  id bigint generated always as identity primary key,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  dedupe_key text not null,
  kind text not null,
  case_id uuid references public.cases (id) on delete cascade,
  sent_at timestamptz not null default now(),
  unique (recipient_id, dedupe_key)
);

-- ---------------------------------------------------------------------------
-- Security
-- ---------------------------------------------------------------------------
alter table public.rtw_programs enable row level security;
alter table public.case_messages enable row level security;
alter table public.letter_templates enable row level security;
alter table public.letters enable row level security;
alter table public.alert_log enable row level security;
revoke all on public.rtw_programs, public.case_messages, public.letter_templates, public.letters, public.alert_log from anon;

-- Programs are the employer's, so employers read every version Thrive has issued.
create policy rtw_programs_read on public.rtw_programs for select to authenticated
  using (private.is_thrive() or (status <> 'draft' and private.can_read_employer(employer_id)));
create policy rtw_programs_thrive_write on public.rtw_programs for all to authenticated
  using (private.is_thrive()) with check (private.is_thrive());

create policy case_messages_read on public.case_messages for select to authenticated
  using (private.is_thrive() or (visible_to_employer and private.can_read_employer(employer_id)));
create policy case_messages_thrive_write on public.case_messages for all to authenticated
  using (private.is_thrive()) with check (private.is_thrive());

create policy letter_templates_thrive on public.letter_templates for all to authenticated
  using (private.is_thrive()) with check (private.is_thrive());

create policy letters_read on public.letters for select to authenticated
  using (private.is_thrive() or (shared_with_employer and private.can_read_employer(employer_id)));
create policy letters_thrive_write on public.letters for all to authenticated
  using (private.is_thrive()) with check (private.is_thrive());

create policy alert_log_thrive_read on public.alert_log for select to authenticated
  using (private.is_thrive());
revoke insert, update, delete on public.alert_log from authenticated;

do $$
declare t text;
begin
  foreach t in array array['rtw_programs', 'case_messages', 'letter_templates', 'letters'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I
                    for each row execute function private.audit_row()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Starter letter templates. Thrive edits these in the admin side.
-- Placeholders in double braces are filled from the case.
-- ---------------------------------------------------------------------------
insert into public.letter_templates (name, description, body) values
('Employer case update', 'Short update to the employer contact on where the case is up to.',
$t${{today}}

{{employer_contact}}
{{employer_name}}

Dear {{employer_contact_first_name}},

Case update: {{worker_name}} ({{case_ref}})

Here is an update on {{worker_first_name}}'s claim and return to work.

Claim stage: {{stage}}
Current work capacity: {{capacity}}, per the certificate of capacity dated {{certificate_from}}{{certificate_to_text}}.
Restrictions: {{restrictions}}
Hours a day now: {{hours_now}}

Next step: {{next_step}}
Next meeting: {{next_meeting}}

You can see the full case, including documents shared with you, in the Thrive client portal.

Kind regards,

{{coordinator}}
Case Coordinator
Thrive Injury Management & Prevention$t$),

('Offer of suitable duties', 'Letter from the employer to the worker offering duties within the certificate. Thrive prepares it for the employer to sign.',
$t${{today}}

{{worker_name}}

Dear {{worker_first_name}},

Offer of suitable duties

Thank you for keeping us informed about your recovery. Your certificate of capacity dated {{certificate_from}} states that you have capacity for {{capacity_lower}}, with these restrictions: {{restrictions}}.

{{employer_name}} is pleased to offer you the following duties, which are within those restrictions:

{{duties}}

Hours: {{hours_now}} hours a day to start, increasing as set out in your return to work program and as your doctor certifies.
Start date: [date]
Supervisor: [name and phone]

These duties will be reviewed whenever your doctor issues a new certificate. If any duty causes you difficulty, please stop and tell your supervisor straight away.

Please contact [name] on [phone] if you have any questions or would like to talk about this offer.

Yours sincerely,

[Name]
[Position]
{{employer_name}}

Prepared with the help of Thrive Injury Management & Prevention (case coordination).$t$),

('Meeting confirmation and notes', 'Confirms a meeting and records what was agreed.',
$t${{today}}

Meeting confirmation and notes: {{worker_name}} ({{case_ref}})

Meeting: {{next_meeting}}
Attendees: [names]

Purpose
[What the meeting is for]

What was discussed
[Notes]

Agreed actions
1. [Action, who, by when]
2. [Action, who, by when]

Next review: [date]

{{coordinator}}
Case Coordinator
Thrive Injury Management & Prevention$t$),

('Referral to an approved rehabilitation provider', 'Records a handover to a WorkCover WA approved workplace rehabilitation provider.',
$t${{today}}

[Provider name]
[Address]

Dear [Name],

Referral: {{worker_name}}, {{employer_name}} (claim {{claim_number}})

{{employer_name}} would like to refer {{worker_first_name}} to your service for workplace rehabilitation, with the agreement of the worker and the insurer.

Date of injury: {{injury_date}}
Current work capacity: {{capacity}}, per the certificate of capacity dated {{certificate_from}}
Restrictions: {{restrictions}}
Treating doctor: {{treating_doctor}}

Thrive Injury Management & Prevention has been coordinating the case for the employer. Thrive does not provide workplace rehabilitation services. We will send the case history and current return to work program with the worker's consent.

Please contact me if you need anything further.

Kind regards,

{{coordinator}}
Case Coordinator
Thrive Injury Management & Prevention$t$);
