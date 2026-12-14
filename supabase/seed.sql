-- Local development data only. Every company, person, claim and date is made up.
-- Never run this against the live database.
-- Sign-in password for every seeded account: ThrivePortal2026!

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', email,
       crypt('ThrivePortal2026!', gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
from (values
  ('10000000-0000-0000-0000-000000000001', 'cam@thrive.example'),
  ('10000000-0000-0000-0000-000000000002', 'alex.morgan@coastal.example'),
  ('10000000-0000-0000-0000-000000000003', 'chris.lee@coastal.example'),
  ('10000000-0000-0000-0000-000000000004', 't.brooks@ironbark.example')
) as u(id, email);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email), 'email', now(), now(), now()
from auth.users where email like '%.example';

insert into public.employers (id, name, abn, industry, membership, included_hours, membership_since, start_date) values
  ('20000000-0000-0000-0000-000000000001', 'Coastal Logistics', '00 000 000 001', 'Transport and warehousing', 'staff_31_75', 4, '2026-07-01', '2026-07-01'),
  ('20000000-0000-0000-0000-000000000002', 'Ironbark Fabrication', '00 000 000 002', 'Metal fabrication', 'up_to_30', 2, '2026-09-01', '2026-09-01');

insert into public.profiles (id, full_name, email, job_title, role, employer_id, can_update_rtw) values
  ('10000000-0000-0000-0000-000000000001', 'Cam Fry', 'cam@thrive.example', 'Injury Management Consultant', 'thrive_admin', null, false),
  ('10000000-0000-0000-0000-000000000002', 'Alex Morgan', 'alex.morgan@coastal.example', 'HR Manager', 'employer_admin', '20000000-0000-0000-0000-000000000001', true),
  ('10000000-0000-0000-0000-000000000003', 'Chris Lee', 'chris.lee@coastal.example', 'Warehouse Supervisor', 'employer_user', '20000000-0000-0000-0000-000000000001', true),
  ('10000000-0000-0000-0000-000000000004', 'Taylor Brooks', 't.brooks@ironbark.example', 'Operations Manager', 'employer_admin', '20000000-0000-0000-0000-000000000002', true);

insert into public.workers (id, employer_id, full_name, job_title, site) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Jordan Ellis', 'Warehouse storeperson', 'Kewdale'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Mick Taylor', 'Delivery driver', 'Welshpool'),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'Sophie Nguyen', 'Dispatch clerk', 'Kewdale'),
  ('30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002', 'Priya Raman', 'Machine operator', 'Henderson'),
  ('30000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002', 'Ben Walsh', 'Boilermaker', 'Henderson');

insert into public.cases (id, ref, employer_id, worker_id, injury, injury_date, claim_number, insurer, stage, hours_per_day_now, days_lost, next_step, rtw_goal) values
  ('40000000-0000-0000-0000-000000000001', 'TH-1042', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Lower back strain (lifting)', '2026-09-14', 'WC-26-118204', 'Example Insurance', 4, 5, 23, 'Case conference 11 Dec', 'Pre-injury duties, 38 hours a week, by the week of 5 January 2027.'),
  ('40000000-0000-0000-0000-000000000002', 'TH-1038', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'Left wrist fracture', '2026-08-21', 'WC-26-114530', 'Example Insurance', 5, 7.6, 31, 'Closure review 15 Dec', 'Pre-injury duties, full time. Achieved 17 Nov 2026.'),
  ('40000000-0000-0000-0000-000000000003', 'TH-1063', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', 'Ankle sprain', '2026-11-24', null, null, 1, 0, 4, 'Insurer decision expected', null),
  ('40000000-0000-0000-0000-000000000004', 'TH-1051', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000004', 'Right shoulder strain', '2026-10-02', 'WC-26-121977', 'Example Insurance', 3, 0, 59, 'Certificate due 5 Dec', 'Start a graduated return on QA and paperwork duties once cleared by the GP.'),
  ('40000000-0000-0000-0000-000000000005', 'TH-1066', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000005', 'Burn to left hand', '2026-11-19', 'WC-26-124410', 'Example Insurance', 4, 4, 6, 'GP review 4 Dec', 'Pre-injury duties, 38 hours a week, by mid December.');
select setval('public.case_ref_seq', 1067);

insert into public.capacity_certificates (case_id, employer_id, capacity, restrictions, valid_from, valid_to) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Modified duties', 'No lifting over 10 kg', '2026-11-24', '2026-12-12'),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Fit for pre-injury duties', null, '2026-11-17', null),
  ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'Unfit for work', null, '2026-11-24', '2026-12-08'),
  ('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002', 'Unfit for work', null, '2026-11-27', '2026-12-05'),
  ('40000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002', 'Modified duties', 'No hot work', '2026-11-26', '2026-12-10');

insert into public.rtw_weeks (case_id, employer_id, week_no, planned_hours_per_day, actual_hours_per_day)
select '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', w, p, case when w <= 3 then p end
from (values (1,3),(2,4),(3,5),(4,5),(5,6),(6,6.5),(7,7),(8,7.6)) v(w,p);
insert into public.rtw_weeks (case_id, employer_id, week_no, planned_hours_per_day, actual_hours_per_day)
select '40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', w, p, p
from (values (1,3),(2,4),(3,5),(4,6),(5,7),(6,7.6),(7,7.6),(8,7.6)) v(w,p);
insert into public.rtw_weeks (case_id, employer_id, week_no, planned_hours_per_day, actual_hours_per_day)
select '40000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002', w, p, case when w = 1 then p end
from (values (1,4),(2,5),(3,6),(4,7.6)) v(w,p);

insert into public.duties (case_id, employer_id, description, allowed) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Scanning and stock checks', true),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Packing light orders at bench height', true),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Forklift driving, max 2 h per shift', true),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Lifting over 10 kg', false),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Repeated bending or twisting', false),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'All pre-injury driving and delivery duties', true),
  ('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002', 'Quality checks and paperwork (proposed)', true),
  ('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002', 'Overhead work and lifting over 5 kg', false),
  ('40000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002', 'Bench assembly and measuring', true),
  ('40000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002', 'Welding, grinding and hot work', false);

insert into public.meetings (case_id, employer_id, starts_at, title, location, state) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-12-11 09:00+08', 'Case conference with Jordan and Thrive', 'Video call', 'pending'),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2027-01-05 08:00+08', 'Planned start of full duties', 'Kewdale site', 'confirmed'),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '2026-12-15 14:00+08', 'Case closure review', 'Phone call with Thrive', 'confirmed'),
  ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '2026-12-03 10:00+08', 'Initial call with Thrive about suitable duties', 'Phone', 'pending'),
  ('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002', '2026-12-03 11:00+08', 'Call with Thrive about light duties', 'Phone', 'pending'),
  ('40000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002', '2026-12-04 13:30+08', 'GP review', 'Ben attends, Thrive follows up', 'confirmed');

-- Document rows without files (the seed has no storage objects).
insert into public.documents (case_id, employer_id, name, description, storage_path, mime_type, shared_with_employer, employer_action) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Return to work plan (version 2)', 'Needs your signature', '20000000-0000-0000-0000-000000000001/40000000-0000-0000-0000-000000000001/seed-rtw-plan-v2.pdf', 'application/pdf', true, 'sign'),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Certificate of capacity', 'Modified duties, valid 24 Nov to 12 Dec 2026', '20000000-0000-0000-0000-000000000001/40000000-0000-0000-0000-000000000001/seed-cert.pdf', 'application/pdf', true, null),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'GP report', 'Thrive only', '20000000-0000-0000-0000-000000000001/40000000-0000-0000-0000-000000000001/seed-gp-report.pdf', 'application/pdf', false, null),
  ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'Employer injury report', 'Needs your details', '20000000-0000-0000-0000-000000000001/40000000-0000-0000-0000-000000000003/seed-injury-report.pdf', 'application/pdf', true, 'complete');

insert into public.case_events (case_id, employer_id, occurred_on, body, is_key, visible_to_employer) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-11-24', 'Moved to 5 hours a day (week 3).', true, true),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-11-24', 'New certificate of capacity received.', false, true),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-11-21', 'Return to work plan updated to version 2.', false, true),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-11-10', 'Graduated return to work started at 3 hours a day.', true, true),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-10-03', 'Claim accepted by insurer.', true, true),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-09-14', 'Injury reported.', true, true),
  ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '2026-11-17', 'Back on full pre-injury duties.', true, true),
  ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '2026-11-26', 'Claim lodged with insurer.', true, true),
  ('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002', '2026-11-27', 'Certificate extended to 5 Dec.', false, true),
  ('40000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002', '2026-11-26', 'Started modified duties at 4 hours a day.', true, true);

insert into public.time_entries (case_id, employer_id, worked_on, hours, activity) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-11-27', 1.5, 'Prepared case conference, call with supervisor'),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-11-24', 2, 'Reviewed new certificate, updated return to work plan'),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-11-18', 3, 'Onsite suitable duties review, Kewdale'),
  ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '2026-11-26', 3, 'Initial contact: worker, employer, GP'),
  ('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002', '2026-11-27', 1.5, 'GP update, light duties options'),
  ('40000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002', '2026-11-26', 3, 'Return to work plan agreed onsite');

insert into public.case_notes (case_id, employer_id, body) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Supervisor (Chris) supportive. Jordan keen to progress faster than plan; keep to GP advice.'),
  ('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002', '59 days off work. Flag as at risk of stalling. Push for light duties in QA.');

-- Stage 2 sample data
update public.capacity_certificates set capacity_kind = case
  when capacity ilike 'unfit%' then 'unfit' when capacity ilike 'fit%' then 'fit' else 'partial' end;
update public.cases set incapacity_start_date = injury_date, claim_received_date = injury_date + 2, treating_doctor = 'Dr A. Example, Example Medical Centre';

insert into public.rtw_programs (case_id, employer_id, version, status, certificate_id, cert_capacity, cert_restrictions, cert_valid_from, cert_valid_to,
  treating_doctor, goal, start_date, review_date, schedule, duties, supervisor_name, supervisor_contact, worker_consulted_on, worker_agreed_on, copy_to_worker_on, issued_at)
select c.id, c.employer_id, 1, 'agreed', cc.id, cc.capacity, cc.restrictions, cc.valid_from, cc.valid_to,
  c.treating_doctor, c.rtw_goal, '2026-11-24', '2026-12-12',
  '[{"week_no":3,"hours_per_day":5,"days_per_week":5},{"week_no":4,"hours_per_day":5,"days_per_week":5},{"week_no":5,"hours_per_day":6,"days_per_week":5}]',
  '[{"description":"Scanning and stock checks","allowed":true},{"description":"Packing light orders at bench height","allowed":true},{"description":"Lifting over 10 kg","allowed":false}]',
  'Chris Lee', '0400 000 000', '2026-11-21', '2026-11-24', '2026-11-24', now()
from public.cases c join public.capacity_certificates cc on cc.case_id = c.id where c.ref = 'TH-1042';

insert into public.case_messages (case_id, employer_id, kind, sender_id, sender_name, from_thrive, body, occurred_at, visible_to_employer) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'message', '10000000-0000-0000-0000-000000000001', 'Cam Fry', true, 'Hi Alex, Jordan moved to 5 hours a day this week and the supervisor feedback is positive.', '2026-11-21 09:10+08', true),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'message', '10000000-0000-0000-0000-000000000002', 'Alex Morgan', false, 'Thanks Cam. Can we book the case conference for the 11th?', '2026-11-21 11:32+08', true);
insert into public.case_messages (case_id, employer_id, kind, sender_name, from_thrive, body, direction, email_from, email_to, subject, occurred_at, visible_to_employer) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'email', 'Insurer case manager', false, 'Liability accepted. Weekly payments are being processed.', 'in', 'casemanager@insurer.example', 'cam@thrive.example', 'Claim WC-26-118204 accepted', '2026-10-03 14:00+08', false);

-- Membership sample data: one early intervention case (no claim), claim hours
-- covered by the claim fee, and membership hours with no case.
update public.cases set case_type = 'early_intervention', stage = 3, claim_number = null, insurer = null,
  next_step = 'Physio review Friday', rtw_goal = 'Full dispatch duties within two weeks, no claim needed.'
  where ref = 'TH-1063';
update public.time_entries t set basis = 'claim' from public.cases c where c.id = t.case_id and c.case_type = 'claim';
insert into public.time_entries (case_id, employer_id, worked_on, hours, activity, basis) values
  (null, '20000000-0000-0000-0000-000000000001', '2026-11-12', 1.5, 'Toolbox talk: manual handling, Kewdale', 'membership'),
  (null, '20000000-0000-0000-0000-000000000001', '2026-12-02', 1, 'Advice: suitable duties register update', 'membership');

-- Prevention sample data
insert into public.prevention_plans (id, employer_id, starts_on, ends_on) values
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-07-01', '2027-06-30'),
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', '2026-09-01', '2027-08-31');
insert into public.prevention_plan_items (plan_id, employer_id, activity_type, target) values
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'site_risk_review', 2),
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'training', 2),
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'toolbox_talk', 4),
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'check_in', 4),
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'pdd', 3),
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'procedure', 1),
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'site_risk_review', 1),
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'training', 1),
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'toolbox_talk', 2),
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'check_in', 4),
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'procedure', 1);

insert into public.prevention_activities (id, employer_id, activity_type, title, status, held_on, site, attendees, summary) values
  ('60000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'site_risk_review', 'Site risk review, Kewdale warehouse', 'done', '2026-07-15', 'Kewdale', null,
   'Walked the warehouse floor, dispatch and loading dock with the supervisor. Main risks: manual handling at the pick faces and pedestrian and forklift interaction at the dock. Three actions raised.'),
  ('60000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'procedure', 'Injury reporting procedure and suitable duties register', 'done', '2026-08-05', null, null,
   'Injury reporting procedure written and agreed. Suitable duties register built for warehouse, driving and dispatch roles.'),
  ('60000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'training', 'Manual handling session, warehouse crew', 'done', '2026-09-10', 'Kewdale', 14,
   'Safe lifting, team lifts and when to use the pallet jack. Practical session at the pick faces.'),
  ('60000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', 'check_in', 'Quarterly check-in', 'done', '2026-10-01', null, null,
   'Reviewed early reports, open actions and the coming quarter''s plan with Alex.'),
  ('60000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000001', 'toolbox_talk', 'Toolbox talk: manual handling', 'done', '2026-11-12', 'Kewdale', 18,
   'Pre-start talk on reporting discomfort early and setting up the pick faces.'),
  ('60000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000001', 'toolbox_talk', 'Toolbox talk: driving and loading', 'planned', '2026-12-15', 'Welshpool', null, null),
  ('60000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000001', 'site_risk_review', 'Site risk review, Welshpool depot', 'planned', '2027-01-20', 'Welshpool', null, null),
  ('60000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000002', 'site_risk_review', 'Site risk review, Henderson workshop', 'done', '2026-09-20', 'Henderson', null,
   'Workshop walk-through. Grinding and overhead lifting are the main risks.');

update public.time_entries set prevention_activity_id = '60000000-0000-0000-0000-000000000005'
  where employer_id = '20000000-0000-0000-0000-000000000001' and activity = 'Toolbox talk: manual handling, Kewdale';

insert into public.prevention_actions (id, employer_id, activity_id, hazard, site, risk, action, owner, due_on, status) values
  ('70000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001',
   'Damaged upright on pallet racking, aisle 4', 'Kewdale', 'high', 'Unload the bay and have the racking inspected and repaired', 'employer', '2026-12-10', 'open'),
  ('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001',
   'Heavy cartons stored at floor level at the pick faces', 'Kewdale', 'medium', 'Move fast-moving heavy lines to waist-height shelving', 'employer', '2027-01-15', 'in_progress'),
  ('70000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001',
   'Pedestrian walkway lines worn at the loading dock', 'Kewdale', 'high', 'Repaint walkway and forklift exclusion lines', 'employer', '2026-09-30', 'done'),
  ('70000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', null,
   'No physical demands descriptions for warehouse roles', null, 'low', 'Write physical demands descriptions for storeperson, driver and dispatch clerk', 'thrive', '2027-02-28', 'open'),
  ('70000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000008',
   'Grinding station has no screen between bays', 'Henderson', 'high', 'Install welding screens between grinding bays', 'employer', '2026-12-20', 'open');

insert into public.prevention_action_updates (action_id, employer_id, author_name, from_thrive, body, new_status) values
  ('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Alex Morgan', false, 'Shelving ordered, arriving early January.', 'in_progress');

-- Document rows without files (the seed has no storage objects).
insert into public.prevention_documents (employer_id, activity_id, category, name, description, storage_path, mime_type, shared_with_employer) values
  ('20000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'report', 'Site risk review report, Kewdale', 'July 2026',
   '20000000-0000-0000-0000-000000000001/prevention/seed-site-review.pdf', 'application/pdf', true),
  ('20000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000002', 'procedure', 'Injury reporting procedure', 'Version 1, August 2026',
   '20000000-0000-0000-0000-000000000001/prevention/seed-procedure.pdf', 'application/pdf', true),
  ('20000000-0000-0000-0000-000000000001', null, 'register', 'Suitable duties register', 'Warehouse, driving and dispatch',
   '20000000-0000-0000-0000-000000000001/prevention/seed-register.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', true),
  ('20000000-0000-0000-0000-000000000001', null, 'other', 'Draft physical demands description, storeperson', 'Thrive working draft',
   '20000000-0000-0000-0000-000000000001/prevention/seed-pdd-draft.docx', null, false);
