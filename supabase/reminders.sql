-- Stage 2: reminders. Run once in the Supabase SQL Editor, after schema.sql.

alter table public.members
  add column if not exists reminders_paused_until date,
  add column if not exists last_reminded_on date,
  add column if not exists streak_reminder_enabled boolean not null default false,
  add column if not exists last_streak_reminded_on date;

alter table public.group_settings
  add column if not exists sender_secret_hash text;

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  member_id uuid not null references public.members (id) on delete cascade,
  p256dh_key text not null,
  auth_key text not null,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

-- Ensure member_pauses exists if reminders.sql is run before pauses.sql on a fresh database.
create table if not exists public.member_pauses (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.members (id) on delete cascade,
  year int not null check (year between 2000 and 2100),
  start_date date not null,
  end_date date,
  created_at timestamptz not null default now()
);

alter table public.member_pauses enable row level security;

-- Internal helper: checks the secret used by the Vercel sender functions.
create or replace function public.assert_sender_secret(p_secret text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not exists (
    select 1 from group_settings
    where sender_secret_hash is not null
      and sender_secret_hash = crypt(coalesce(p_secret, ''), sender_secret_hash)
  ) then
    raise exception 'invalid sender secret' using errcode = '28000';
  end if;
end;
$$;

-- App-facing functions (group passcode).

create or replace function public.save_push_subscription(
  p_passcode text, p_member_id uuid, p_endpoint text, p_p256dh_key text, p_auth_key text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_passcode(p_passcode);
  if not exists (select 1 from members where id = p_member_id) then
    raise exception 'unknown member';
  end if;
  insert into push_subscriptions (endpoint, member_id, p256dh_key, auth_key)
  values (p_endpoint, p_member_id, p_p256dh_key, p_auth_key)
  on conflict (endpoint) do update
    set member_id = excluded.member_id,
        p256dh_key = excluded.p256dh_key,
        auth_key = excluded.auth_key;
end;
$$;

create or replace function public.remove_push_subscription(
  p_passcode text, p_endpoint text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_passcode(p_passcode);
  delete from push_subscriptions where endpoint = p_endpoint;
end;
$$;

-- Drop prior signature cleanly when adding streak_reminder_enabled column.
drop function if exists public.get_reminder_settings(text, uuid);

create or replace function public.get_reminder_settings(
  p_passcode text, p_member_id uuid)
returns table (paused_until date, streak_reminder_enabled boolean)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_passcode(p_passcode);
  return query
    select m.reminders_paused_until, m.streak_reminder_enabled
    from members m
    where m.id = p_member_id;
end;
$$;

create or replace function public.set_streak_reminder_enabled(
  p_passcode text, p_member_id uuid, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_passcode(p_passcode);
  update members
    set streak_reminder_enabled = coalesce(p_enabled, false)
    where id = p_member_id;
  if not found then
    raise exception 'unknown member';
  end if;
end;
$$;

create or replace function public.set_reminders_paused_until(
  p_passcode text, p_member_id uuid, p_paused_until date)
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
  if p_paused_until is not null and p_paused_until < v_today then
    raise exception 'pause date is in the past';
  end if;
  update members
    set reminders_paused_until = p_paused_until
    where id = p_member_id;
end;
$$;

-- Sender functions (sender secret). Used only by the Vercel functions.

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

create or replace function public.mark_reminded(p_secret text, p_member_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_sender_secret(p_secret);
  update members as m
    set last_reminded_on = (now() at time zone m.time_zone)::date
    where m.id = any (p_member_ids);
end;
$$;

-- Morning opt-in streak-saver reminder candidates (~8am local time, when unlogged and goal is set).
create or replace function public.get_streak_reminder_candidates(
  p_secret text, p_force boolean default false)
returns table (
  member_id uuid,
  member_name text,
  local_today date,
  endpoint text,
  p256dh_key text,
  auth_key text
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
      m.name,
      t.local_today,
      s.endpoint,
      s.p256dh_key,
      s.auth_key
    from members m
    join push_subscriptions s on s.member_id = m.id
    cross join lateral (
      select
        (now() at time zone m.time_zone)::date as local_today,
        extract(hour from (now() at time zone m.time_zone))::int as local_hour
    ) t
    where m.streak_reminder_enabled = true
      and not exists (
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
      and exists (
            select 1 from member_goals mg
            where mg.member_id = m.id
              and mg.year = extract(year from t.local_today)::int
          )
      and (
            p_force
            or (
              t.local_hour >= 8
              and t.local_hour < 14
              and (m.last_streak_reminded_on is null or m.last_streak_reminded_on < t.local_today)
            )
          );
end;
$$;

-- Returns a candidate member's year workout dates, goal history, and pauses in one jsonb row
-- (immune to PostgREST row caps) so the sender can evaluate exact TypeScript streak-risk parity.
create or replace function public.get_member_streak_context(
  p_secret text, p_member_id uuid, p_year int)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_worked_out jsonb;
  v_goal_history jsonb;
  v_pauses jsonb;
begin
  perform assert_sender_secret(p_secret);

  select coalesce(jsonb_agg(l.log_date::text order by l.log_date), '[]'::jsonb)
    into v_worked_out
    from day_logs l
    where l.member_id = p_member_id
      and l.status = 'worked_out'
      and l.log_date between make_date(p_year, 1, 1) and make_date(p_year, 12, 31);

  with combined as (
    select
      c.id as sort_id,
      c.old_goal_type,
      c.old_goal_value,
      c.new_goal_type,
      c.new_goal_value,
      c.changed_at,
      coalesce(c.effective_date, (c.changed_at at time zone m.time_zone)::date) as effective_date
    from goal_changes c
    join members m on m.id = c.member_id
    where c.member_id = p_member_id
      and c.year = p_year

    union all

    select
      0::bigint as sort_id,
      null::text as old_goal_type,
      null::int as old_goal_value,
      g.goal_type as new_goal_type,
      g.goal_value as new_goal_value,
      g.set_at as changed_at,
      (g.set_at at time zone m.time_zone)::date as effective_date
    from member_goals g
    join members m on m.id = g.member_id
    where g.member_id = p_member_id
      and g.year = p_year
      and not exists (
        select 1
        from goal_changes c2
        where c2.member_id = g.member_id
          and c2.year = g.year
      )
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'oldGoalType', combined.old_goal_type,
        'oldGoalValue', combined.old_goal_value,
        'newGoalType', combined.new_goal_type,
        'newGoalValue', combined.new_goal_value,
        'changedAt', combined.changed_at,
        'effectiveDate', combined.effective_date::text
      )
      order by combined.changed_at asc, combined.sort_id asc
    ),
    '[]'::jsonb
  )
    into v_goal_history
    from combined;

  with year_pauses as (
    select p.start_date, p.end_date
    from member_pauses p
    where p.member_id = p_member_id
      and p.year = p_year

    union all

    (
      select
        make_date(p_year, 1, 1) as start_date,
        null::date as end_date
      from member_pauses old_p
      join members m on m.id = old_p.member_id
      where old_p.member_id = p_member_id
        and old_p.year < p_year
        and old_p.end_date is null
        and extract(year from (now() at time zone m.time_zone)::date)::int >= p_year
        and not exists (
          select 1
          from member_pauses cur_p
          where cur_p.member_id = old_p.member_id
            and cur_p.year = p_year
            and cur_p.end_date is null
        )
      order by old_p.year desc, old_p.start_date desc
      limit 1
    )
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'startDate', yp.start_date::text,
        'endDate', yp.end_date::text
      )
      order by yp.start_date asc
    ),
    '[]'::jsonb
  )
    into v_pauses
    from year_pauses yp;

  return jsonb_build_object(
    'workedOutDates', v_worked_out,
    'goalHistory', v_goal_history,
    'pauses', v_pauses
  );
end;
$$;

create or replace function public.mark_streak_reminded(p_secret text, p_member_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_sender_secret(p_secret);
  update members as m
    set last_streak_reminded_on = (now() at time zone m.time_zone)::date
    where m.id = any (p_member_ids);
end;
$$;

create or replace function public.delete_dead_subscriptions(
  p_secret text, p_endpoints text[])
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_sender_secret(p_secret);
  delete from push_subscriptions where endpoint = any (p_endpoints);
end;
$$;

create or replace function public.get_member_subscriptions(
  p_secret text, p_member_id uuid)
returns table (endpoint text, p256dh_key text, auth_key text)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_sender_secret(p_secret);
  return query
    select s.endpoint, s.p256dh_key, s.auth_key
    from push_subscriptions s
    where s.member_id = p_member_id;
end;
$$;

revoke all on function public.assert_sender_secret(text) from public, anon, authenticated;
grant execute on function public.save_push_subscription(text, uuid, text, text, text) to anon;
grant execute on function public.remove_push_subscription(text, text) to anon;
grant execute on function public.get_reminder_settings(text, uuid) to anon;
grant execute on function public.set_reminders_paused_until(text, uuid, date) to anon;
grant execute on function public.set_streak_reminder_enabled(text, uuid, boolean) to anon;
grant execute on function public.get_reminder_targets(text, boolean) to anon;
grant execute on function public.mark_reminded(text, uuid[]) to anon;
grant execute on function public.get_streak_reminder_candidates(text, boolean) to anon;
grant execute on function public.get_member_streak_context(text, uuid, int) to anon;
grant execute on function public.mark_streak_reminded(text, uuid[]) to anon;
grant execute on function public.delete_dead_subscriptions(text, text[]) to anon;
grant execute on function public.get_member_subscriptions(text, uuid) to anon;
