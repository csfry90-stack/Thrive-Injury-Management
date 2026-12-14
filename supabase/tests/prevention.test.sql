-- Run with: npx supabase test db
-- Prevention plan, activities, hazard and action register and documents.
begin;
select plan(24);

create or replace function pg_temp.as_user(uid uuid, aal text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
$$;

-- Coastal employer admin: its own prevention records only.
select pg_temp.as_user('10000000-0000-0000-0000-000000000002', 'aal2');
select is((select count(*) from public.prevention_plans), 1::bigint, 'Coastal sees its own plan only');
select is((select count(*) from public.prevention_plan_items), 6::bigint, 'Coastal sees its own plan items');
select is((select count(*) from public.prevention_activities), 7::bigint, 'Coastal sees its own activities only');
select is((select count(*) from public.prevention_actions), 4::bigint, 'Coastal sees its own actions only');
select is((select count(*) from public.prevention_documents), 3::bigint, 'Coastal sees only shared documents');
select is((select count(*) from public.prevention_actions where employer_id = '20000000-0000-0000-0000-000000000002'), 0::bigint, 'Nothing from Ironbark');
select is((select count(*) from public.time_entries), 0::bigint, 'Employers still never see hours entries');

-- Employers can't write directly.
select throws_ok($$ insert into public.prevention_activities (employer_id, activity_type, title, held_on)
                    values ('20000000-0000-0000-0000-000000000001', 'toolbox_talk', 'Self-logged', '2026-12-01') $$,
                 '42501', NULL, 'Employers cannot add activities');
update public.prevention_actions set risk = 'low' where id = '70000000-0000-0000-0000-000000000001';
select is((select risk::text from public.prevention_actions where id = '70000000-0000-0000-0000-000000000001'), 'high', 'Employers cannot edit actions directly');

-- Through the function: status on their own actions, comments on any.
select lives_ok($$ select public.update_prevention_action('70000000-0000-0000-0000-000000000001', 'done', 'Racking repaired by supplier') $$,
                'Employer marks their action done');
select is((select status::text from public.prevention_actions where id = '70000000-0000-0000-0000-000000000001'), 'done', 'Status saved');
select is((select completed_on is not null and completed_by = '10000000-0000-0000-0000-000000000002'
             from public.prevention_actions where id = '70000000-0000-0000-0000-000000000001'), true, 'Completion date and person recorded');
select is((select author_name || '|' || from_thrive::text || '|' || new_status::text from public.prevention_action_updates
             where action_id = '70000000-0000-0000-0000-000000000001'), 'Alex Morgan|false|done', 'Update is logged with the author');
select throws_ok($$ select public.update_prevention_action('70000000-0000-0000-0000-000000000004', 'done', null) $$,
                 '42501', NULL, 'Employers cannot change the status of Thrive''s actions');
select lives_ok($$ select public.update_prevention_action('70000000-0000-0000-0000-000000000004', null, 'Happy to help with the driver one') $$,
                'Employers can comment on Thrive''s actions');
select throws_ok($$ select public.update_prevention_action('70000000-0000-0000-0000-000000000005', 'done', null) $$,
                 'P0002', NULL, 'Coastal cannot touch Ironbark''s actions');
select throws_ok($$ select public.log_prevention_download('00000000-0000-0000-0000-00000000d0c5') $$,
                 'P0002', NULL, 'Unshared documents can''t be opened');

-- Password only: nothing.
select pg_temp.as_user('10000000-0000-0000-0000-000000000002', 'aal1');
select is((select count(*) from public.prevention_actions), 0::bigint, 'No prevention data without the second factor');
select throws_ok($$ select public.update_prevention_action('70000000-0000-0000-0000-000000000002', 'done', null) $$,
                 'P0002', NULL, 'No updates without the second factor');

-- Thrive admin.
select pg_temp.as_user('10000000-0000-0000-0000-000000000001', 'aal2');
select is((select count(*) from public.prevention_documents), 4::bigint, 'Thrive sees every document');
select is((select count(*) from public.prevention_actions), 5::bigint, 'Thrive sees every employer''s actions');
select lives_ok($$ select public.update_prevention_action('70000000-0000-0000-0000-000000000004', 'in_progress', 'Started on the storeperson one') $$,
                'Thrive updates its own action');
select throws_ok($$ insert into public.prevention_documents (employer_id, name, storage_path)
                    values ('20000000-0000-0000-0000-000000000001', 'Wrong place', '20000000-0000-0000-0000-000000000002/prevention/x.pdf') $$,
                 '23514', NULL, 'Prevention files must sit under the employer''s own folder');
select throws_ok($$ insert into public.prevention_actions (employer_id, activity_id, hazard, action)
                    values ('20000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000001', 'x', 'y') $$,
                 '23503', NULL, 'An action can''t link to another employer''s activity');

select * from finish();
rollback;
