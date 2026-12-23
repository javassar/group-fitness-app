-- Database schema/RPC parity & validation fixes. Safe to run more than once in the Supabase SQL Editor.

alter table if exists public.day_logs add column if not exists logged_same_day boolean;
alter table if exists public.goal_changes add column if not exists effective_date date;
alter table if exists public.goal_changes drop constraint if exists goal_changes_year_check;
alter table if exists public.goal_changes add constraint goal_changes_year_check check (year between 2000 and 2100);

create or replace function public.set_member_time_zone(
  p_passcode text, p_member_id uuid, p_time_zone text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_passcode(p_passcode);
  if not exists (select 1 from pg_timezone_names where name = p_time_zone) then
    raise exception 'unknown time zone: %', p_time_zone;
  end if;
  update members set time_zone = p_time_zone where id = p_member_id;
  if not found then
    raise exception 'unknown member';
  end if;
end;
$$;

create or replace function public.clear_day_log(
  p_passcode text, p_member_id uuid, p_log_date date)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_today date;
begin
  perform assert_passcode(p_passcode);
  select (now() at time zone m.time_zone)::date
    into v_today
    from members m
    where m.id = p_member_id;
  if v_today is null then
    raise exception 'unknown member';
  end if;
  if p_log_date > v_today
     or p_log_date < least(
       make_date(extract(year from v_today)::int, 1, 1),
       (v_today - interval '7 days')::date
     ) then
    raise exception 'date out of allowed range';
  end if;
  delete from day_logs
  where member_id = p_member_id and log_date = p_log_date;
end;
$$;

grant execute on function public.set_member_time_zone(text, uuid, text) to anon;
grant execute on function public.clear_day_log(text, uuid, date) to anon;
