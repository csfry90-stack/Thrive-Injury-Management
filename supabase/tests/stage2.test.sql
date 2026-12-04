-- Run with: npx supabase test db
-- Stage 2 tables: return to work programs, messages, letters and the alert log.
begin;
select plan(20);

create or replace function pg_temp.as_user(uid uuid, aal text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
$$;

-- Set up as the database owner: a draft program, one shared and one unshared letter, an alert.
insert into public.rtw_programs (id, case_id, employer_id, version, status)
values ('70000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 2, 'draft');
insert into public.letters (case_id, employer_id, title, body, shared_with_employer) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Shared letter', 'x', true),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Draft letter', 'x', false);
insert into public.alert_log (recipient_id, dedupe_key, kind) values ('10000000-0000-0000-0000-000000000002', 'test', 'cert_expiring');
create temp table coastal_program as select id from public.rtw_programs where status = 'agreed' and case_id = '40000000-0000-0000-0000-000000000001';
grant select on coastal_program to authenticated;

-- Coastal without the second factor sees nothing new.
select pg_temp.as_user('10000000-0000-0000-0000-000000000002', 'aal1');
select is((select count(*) from public.rtw_programs), 0::bigint, 'aal1: no programs');
select is((select count(*) from public.case_messages), 0::bigint, 'aal1: no messages');

-- Coastal with the second factor.
select pg_temp.as_user('10000000-0000-0000-0000-000000000002', 'aal2');
select is((select count(*) from public.rtw_programs), 1::bigint, 'Coastal sees the issued program, not the draft');
select is((select count(*) from public.case_messages), 2::bigint, 'Coastal sees messages but not the logged insurer email');
select is((select count(*) from public.letters), 1::bigint, 'Coastal sees only the shared letter');
select is((select count(*) from public.letter_templates), 0::bigint, 'Employers never see letter templates');
select is((select count(*) from public.alert_log), 0::bigint, 'Employers never see the alert log');
select throws_ok($$ insert into public.case_messages (case_id, employer_id, body) values ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'x') $$, '42501', NULL, 'Employers cannot insert messages directly');
update public.case_messages set visible_to_employer = true where kind = 'email';
update public.rtw_programs set status = 'agreed' where status = 'draft';
update public.letters set shared_with_employer = true;
select lives_ok($$ select public.post_case_message('40000000-0000-0000-0000-000000000001', 'Hello from Alex') $$, 'Coastal can post on its own case');
select is((select from_thrive::text || sender_name from public.case_messages where body = 'Hello from Alex'), 'falseAlex Morgan', 'The message is stamped with the employer as sender');
select throws_ok($$ select public.post_case_message('40000000-0000-0000-0000-000000000004', 'Hi') $$, 'P0002', NULL, 'Coastal cannot post on an Ironbark case');
select lives_ok(format($f$ select public.employer_sign_program(%L) $f$, (select id from pg_temp.coastal_program)), 'Coastal can sign its issued program');
select throws_ok($$ select public.employer_sign_program('70000000-0000-0000-0000-000000000002') $$, 'P0002', NULL, 'Nobody can sign a draft');
select throws_ok($$ insert into public.alert_log (recipient_id, dedupe_key, kind) values (auth.uid(), 'x', 'x') $$, '42501', NULL, 'Employers cannot write the alert log');

-- Ironbark cannot see or sign Coastal's program.
select pg_temp.as_user('10000000-0000-0000-0000-000000000004', 'aal2');
select is((select count(*) from public.rtw_programs), 0::bigint, 'Ironbark sees no Coastal programs');
select throws_ok(format($f$ select public.employer_sign_program(%L) $f$, (select id from pg_temp.coastal_program)), 'P0002', NULL, 'Ironbark cannot sign Coastal''s program');

-- Thrive sees everything, and the hidden rows were not changed by the employer.
select pg_temp.as_user('10000000-0000-0000-0000-000000000001', 'aal2');
select is((select count(*) from public.case_messages where kind = 'email' and visible_to_employer), 0::bigint, 'Employer could not reveal the logged email');
select is((select status::text from public.rtw_programs where id = '70000000-0000-0000-0000-000000000002'), 'draft', 'Employer could not change the draft');
select ok((select employer_signed_by from pg_temp.coastal_program p join public.rtw_programs r using (id)) like 'Alex Morgan%', 'The program sign-off names the employer');
select ok((select count(*) from public.audit_events where table_name = 'case_messages' and action = 'insert' and actor_id = '10000000-0000-0000-0000-000000000002') = 1, 'The employer''s message was audited');

select * from finish();
rollback;
