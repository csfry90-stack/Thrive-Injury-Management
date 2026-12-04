-- Pin the search path on the two helper functions the Supabase security advisor flagged.
alter function private.mfa_ok() set search_path = '';
alter function private.touch_updated_at() set search_path = '';
