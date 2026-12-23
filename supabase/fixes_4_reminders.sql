-- Reminder pipeline fixes. Safe to run more than once in the Supabase SQL Editor.
-- Suppresses 8pm reminders while a member has an active Vacation / Injury Pause (member_pauses).

create or replace function public.get_reminder_targets(
  p_secret text, p_force boolean default false)
returns table (
  member_id uuid,
  endpoint text,
  p256dh_key text,
  auth_key text,
  logged_count int,
  member_count int
)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_sender_secret(p_secret);
  return query
    select
      m.id,
      s.endpoint,
      s.p256dh_key,
      s.auth_key,
      (select count(*)::int from day_logs l where l.log_date = t.local_today),
      (select count(*)::int from members)
    from members m
    join push_subscriptions s on s.member_id = m.id
    cross join lateral (
      select
        (now() at time zone m.time_zone)::date as local_today,
        extract(hour from (now() at time zone m.time_zone))::int as local_hour
    ) t
    where not exists (
            select 1 from day_logs l
            where l.member_id = m.id and l.log_date = t.local_today
          )
      and not exists (
            select 1 from member_pauses mp
            where mp.member_id = m.id
              and mp.start_date <= t.local_today
              and (mp.end_date is null or mp.end_date >= t.local_today)
          )
      and (m.reminders_paused_until is null or m.reminders_paused_until < t.local_today)
      and (
            p_force
            or (
              t.local_hour >= 20
              and (m.last_reminded_on is null or m.last_reminded_on < t.local_today)
            )
          );
end;
$$;

grant execute on function public.get_reminder_targets(text, boolean) to anon;
