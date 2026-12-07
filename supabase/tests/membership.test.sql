-- Run with: npx supabase test db
-- Membership hours and case types.
begin;
select plan(11);

create or replace function pg_temp.as_user(uid uuid, aal text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
$$;

-- Coastal employer admin: monthly totals of its own membership hours only.
select pg_temp.as_user('10000000-0000-0000-0000-000000000002', 'aal2');
select is((select count(*) from public.time_entries), 0::bigint, 'Employers still never see hours entries');
select is((select hours from public.membership_hours('20000000-0000-0000-0000-000000000001', '2026-12-01') where month = '2026-12-01'),
          1.0::numeric, 'Coastal sees its December membership total');
select is((select hours from public.membership_hours('20000000-0000-0000-0000-000000000001', '2026-11-01') where month = '2026-11-01'),
          4.5::numeric, 'November counts the early intervention case and advice, not claim time');
select throws_ok($$ select * from public.membership_hours('20000000-0000-0000-0000-000000000002', '2026-01-01') $$,
                 'P0002', NULL, 'Coastal cannot read Ironbark''s hours');
select is((select membership::text from public.employers), 'staff_31_75', 'Coastal sees its own plan');

-- Password only: nothing.
select pg_temp.as_user('10000000-0000-0000-0000-000000000002', 'aal1');
select throws_ok($$ select * from public.membership_hours('20000000-0000-0000-0000-000000000001', '2026-01-01') $$,
                 'P0002', NULL, 'No hours without the second factor');

-- Thrive admin: case types and hours.
select pg_temp.as_user('10000000-0000-0000-0000-000000000001', 'aal2');
select is((select public.open_case('20000000-0000-0000-0000-000000000002', 'Test Worker', 'Driver', null, 'Sore shoulder', null, null, null, 'early_intervention') like 'TH-%'),
          true, 'Thrive opens an early intervention case');
select is((select case_type::text from public.cases where injury = 'Sore shoulder'), 'early_intervention', 'Case type is stored');
update public.cases set stage = 1, complex = true where injury = 'Sore shoulder';
select is((select stage from public.cases where injury = 'Sore shoulder'), 3::smallint, 'Claim stages are skipped for non-claims');
select is((select complex from public.cases where injury = 'Sore shoulder'), false, 'Only claims can be complex');
select lives_ok($$ insert into public.time_entries (employer_id, hours, activity, basis)
                   values ('20000000-0000-0000-0000-000000000002', 1.5, 'Toolbox talk', 'membership') $$,
                'Thrive logs membership time with no case');

select * from finish();
