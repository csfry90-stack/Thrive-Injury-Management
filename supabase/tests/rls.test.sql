-- Run with: npx supabase test db
-- Checks that employers are kept apart, that Thrive-only data stays with
-- Thrive, and that nothing is readable without the second sign-in factor.
begin;
select plan(29);

create or replace function pg_temp.as_user(uid uuid, aal text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
$$;

create temp table coastal_meeting as select id from public.meetings where title like 'Initial call%';
grant select on coastal_meeting to authenticated;

-- Coastal employer admin, password only (aal1): sees nothing but their own profile.
select pg_temp.as_user('10000000-0000-0000-0000-000000000002', 'aal1');
select is((select count(*) from public.cases), 0::bigint, 'aal1: no cases without the second factor');
select is((select count(*) from public.employers), 0::bigint, 'aal1: no employers without the second factor');
select is((select count(*) from public.profiles), 1::bigint, 'aal1: only your own profile');

-- Coastal employer admin with second factor.
select pg_temp.as_user('10000000-0000-0000-0000-000000000002', 'aal2');
select is((select count(*) from public.cases), 3::bigint, 'Coastal sees its 3 cases');
select is((select count(*) from public.cases where employer_id <> '20000000-0000-0000-0000-000000000001'), 0::bigint, 'Coastal sees no other employer''s cases');
select is((select count(*) from public.employers), 1::bigint, 'Coastal sees only its own employer');
select is((select count(*) from public.workers), 3::bigint, 'Coastal sees only its workers');
select is((select count(*) from public.profiles), 2::bigint, 'Coastal sees its own colleagues only');
select is((select count(*) from public.case_notes), 0::bigint, 'Employers never see private notes');
select is((select count(*) from public.time_entries), 0::bigint, 'Employers never see hours');
select is((select count(*) from public.audit_events), 0::bigint, 'Employers never see the audit log');
select is((select count(*) from public.documents), 3::bigint, 'Employers see shared documents only');
select is((select count(*) from public.documents where name = 'GP report'), 0::bigint, 'Unshared GP report is hidden');
update public.cases set stage = 6 where ref = 'TH-1042';
select is((select stage from public.cases where ref = 'TH-1042'), 4::smallint, 'Employers cannot update cases');
select throws_ok($$ insert into public.case_notes (case_id, employer_id, body) values ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'x') $$, '42501', NULL, 'Employers cannot write notes');
update public.profiles set role = 'thrive_admin', employer_id = null where id = auth.uid();
select is((select role::text from public.profiles where id = auth.uid()), 'employer_admin', 'Employers cannot promote themselves');
select throws_ok($$ insert into public.audit_events (action) values ('fake') $$, '42501', NULL, 'Nobody can write the audit log directly');

-- Employer actions through the narrow functions.
select lives_ok($$ select public.respond_to_meeting((select id from public.meetings where title like 'Case conference%'), 'confirmed') $$, 'Coastal can confirm its own meeting');
select is((select state::text from public.meetings where title like 'Case conference%'), 'confirmed', 'Meeting is confirmed');
select lives_ok($$ select public.log_access('view_case', '40000000-0000-0000-0000-000000000001') $$, 'Case views are logged');

-- Coastal cannot act on Ironbark's records, even knowing the ids.
select throws_ok($$ select public.respond_to_meeting('00000000-0000-0000-0000-00000000dead', 'confirmed') $$, 'P0002', NULL, 'Unknown meeting is refused');
select throws_ok($$ select public.log_access('view_case', '40000000-0000-0000-0000-000000000004') $$, 'P0002', NULL, 'Coastal cannot log a view of an Ironbark case');

-- Ironbark sees only Ironbark.
select pg_temp.as_user('10000000-0000-0000-0000-000000000004', 'aal2');
select is((select count(*) from public.cases), 2::bigint, 'Ironbark sees its 2 cases');
-- Ironbark tries Coastal's meeting by id (looked up as Thrive would know it).
select throws_ok(format($f$ select public.respond_to_meeting(%L, 'change_requested') $f$, (select id from pg_temp.coastal_meeting)), 'P0002', NULL, 'Ironbark cannot respond to Coastal''s meeting');

-- Thrive admin.
select pg_temp.as_user('10000000-0000-0000-0000-000000000001', 'aal1');
select is((select count(*) from public.cases), 0::bigint, 'Thrive at aal1 sees nothing');
select pg_temp.as_user('10000000-0000-0000-0000-000000000001', 'aal2');
select is((select count(*) from public.cases), 5::bigint, 'Thrive sees every case');
select is((select count(*) from public.case_notes), 2::bigint, 'Thrive sees private notes');
select ok((select count(*) from public.audit_events where action = 'view_case') = 1, 'The case view was audited');
select ok((select count(*) from public.audit_events where table_name = 'meetings' and action = 'update' and actor_id = '10000000-0000-0000-0000-000000000002') = 1, 'The meeting change was audited with the employer as actor');

select * from finish();
rollback;
