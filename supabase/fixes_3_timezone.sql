-- Stage 6 / Timezone drift fixes. Safe to run more than once in the Supabase SQL Editor.
-- Persists day_logs.logged_same_day and goal_changes.effective_date at write time so
-- traveling across time zones or editing notes later never rewrites historical dates.

alter table public.day_logs
  add column if not exists logged_same_day boolean;

update public.day_logs l
set logged_same_day = ((l.updated_at at time zone m.time_zone)::date = l.log_date)
from public.members m
where m.id = l.member_id
  and l.logged_same_day is null;

alter table public.goal_changes
  add column if not exists effective_date date;

update public.goal_changes c
set effective_date = (c.changed_at at time zone m.time_zone)::date
from public.members m
where m.id = c.member_id
  and c.effective_date is null;

create or replace function public.set_day_log(
  p_passcode text, p_member_id uuid, p_log_date date, p_status text, p_note text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_today date;
  v_existing_status text;
  v_existing_same_day boolean;
  v_logged_same_day boolean;
begin
  perform assert_passcode(p_passcode);
  if p_status not in ('worked_out', 'no_workout') then
    raise exception 'invalid status';
  end if;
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

  select l.status, l.logged_same_day
    into v_existing_status, v_existing_same_day
    from day_logs l
    where l.member_id = p_member_id and l.log_date = p_log_date;

  if found and v_existing_status = p_status then
    -- Note-only edits keep the original same-day credit
    v_logged_same_day := coalesce(v_existing_same_day, p_log_date = v_today);
  else
    -- New logs and status changes evaluate against the member's local today at write time
    v_logged_same_day := (p_log_date = v_today);
  end if;

  insert into day_logs (member_id, log_date, status, note, logged_same_day, updated_at)
  values (p_member_id, p_log_date, p_status, nullif(btrim(p_note), ''), v_logged_same_day, now())
  on conflict (member_id, log_date)
  do update set status = excluded.status,
                note = excluded.note,
                logged_same_day = excluded.logged_same_day,
                updated_at = now();
end;
$$;

-- Drop prior signature in case an older database had the 3-column version without logged_same_day.
drop function if exists public.get_group_year_logs(text, int);

create or replace function public.get_group_year_logs(
  p_passcode text,
  p_year int
)
returns table (
  member_id uuid,
  log_date date,
  status text,
  logged_same_day boolean
)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_passcode(p_passcode);
  return query
    select
      l.member_id,
      l.log_date,
      l.status,
      coalesce(
        l.logged_same_day,
        ((l.updated_at at time zone m.time_zone)::date = l.log_date)
      ) as logged_same_day
    from day_logs l
    join members m on m.id = l.member_id
    where l.log_date between make_date(p_year, 1, 1) and make_date(p_year, 12, 31)
    order by l.member_id, l.log_date;
end;
$$;

create or replace function public.set_goal(
  p_passcode text, p_member_id uuid, p_year int, p_goal_type text, p_goal_value int)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_today date;
  v_time_zone text;
  v_current_year int;
  v_days_in_year int;
  v_old member_goals%rowtype;
  v_is_pre_year_goal boolean;
  v_effective_date date;
begin
  perform assert_passcode(p_passcode);

  select (now() at time zone m.time_zone)::date, m.time_zone
    into v_today, v_time_zone
    from members m
    where m.id = p_member_id;
  if v_today is null then
    raise exception 'unknown member';
  end if;
  v_current_year := extract(year from v_today)::int;
  if p_year <> v_current_year
     and not (p_year = v_current_year + 1 and v_today >= make_date(v_current_year, 12, 18)) then
    raise exception 'goals can only be set for the current year';
  end if;

  if p_goal_type not in ('days', 'percent') then
    raise exception 'invalid goal type';
  end if;
  v_days_in_year := (make_date(p_year, 12, 31) - make_date(p_year, 1, 1)) + 1;
  if p_goal_type = 'days' and (p_goal_value < 1 or p_goal_value > v_days_in_year) then
    raise exception 'days goal out of range';
  end if;
  if p_goal_type = 'percent' and (p_goal_value < 1 or p_goal_value > 100) then
    raise exception 'percent goal out of range';
  end if;

  select * into v_old
    from member_goals g
    where g.member_id = p_member_id and g.year = p_year;

  if found then
    v_is_pre_year_goal :=
      (p_year > v_current_year)
      or (v_today = make_date(p_year, 1, 1))
      or ((v_old.set_at at time zone v_time_zone)::date < make_date(p_year, 1, 1));

    if v_is_pre_year_goal then
      if p_year > v_current_year
         and v_old.goal_type = p_goal_type
         and v_old.goal_value = p_goal_value then
        return;
      end if;

      v_effective_date := case
        when p_year = v_current_year and v_today >= make_date(p_year, 1, 1)
          then make_date(p_year, 1, 1)
        else v_today
      end;

      update member_goals
        set goal_type = p_goal_type, goal_value = p_goal_value, set_at = now()
        where member_id = p_member_id and year = p_year;

      update goal_changes
        set new_goal_type = p_goal_type,
            new_goal_value = p_goal_value,
            effective_date = v_effective_date,
            changed_at = case
              when p_year = v_current_year and v_today > make_date(p_year, 1, 1)
                then ((make_date(p_year, 1, 1) + time '12:00:00') at time zone v_time_zone)
              else now()
            end
        where member_id = p_member_id
          and year = p_year
          and old_goal_type is null;

      if not found then
        insert into goal_changes
          (member_id, year, old_goal_type, old_goal_value, new_goal_type, new_goal_value, effective_date, changed_at)
        values (
          p_member_id,
          p_year,
          null,
          null,
          p_goal_type,
          p_goal_value,
          v_effective_date,
          case
            when p_year = v_current_year and v_today > make_date(p_year, 1, 1)
              then ((make_date(p_year, 1, 1) + time '12:00:00') at time zone v_time_zone)
            else now()
          end
        );
      end if;
    else
      if v_old.goal_type = p_goal_type and v_old.goal_value = p_goal_value then
        return;
      end if;
      update member_goals
        set goal_type = p_goal_type, goal_value = p_goal_value, set_at = now()
        where member_id = p_member_id and year = p_year;
      insert into goal_changes
        (member_id, year, old_goal_type, old_goal_value, new_goal_type, new_goal_value, effective_date)
      values
        (p_member_id, p_year, v_old.goal_type, v_old.goal_value, p_goal_type, p_goal_value, v_today);
    end if;
  else
    insert into member_goals (member_id, year, goal_type, goal_value)
    values (p_member_id, p_year, p_goal_type, p_goal_value);
    insert into goal_changes
      (member_id, year, old_goal_type, old_goal_value, new_goal_type, new_goal_value, effective_date)
    values
      (p_member_id, p_year, null, null, p_goal_type, p_goal_value, v_today);
  end if;
end;
$$;

-- Drop prior signature cleanly in case return columns differ on older setups.
drop function if exists public.get_goal_history(text, int);

create or replace function public.get_goal_history(
  p_passcode text,
  p_year int
)
returns table (
  member_id uuid,
  old_goal_type text,
  old_goal_value int,
  new_goal_type text,
  new_goal_value int,
  changed_at timestamptz,
  effective_date date
)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_passcode(p_passcode);
  return query
    with combined as (
      select
        c.id as sort_id,
        c.member_id,
        c.old_goal_type,
        c.old_goal_value,
        c.new_goal_type,
        c.new_goal_value,
        c.changed_at,
        coalesce(c.effective_date, (c.changed_at at time zone m.time_zone)::date) as effective_date
      from goal_changes c
      join members m on m.id = c.member_id
      where c.year = p_year

      union all

      select
        0::bigint as sort_id,
        g.member_id,
        null::text as old_goal_type,
        null::int as old_goal_value,
        g.goal_type as new_goal_type,
        g.goal_value as new_goal_value,
        g.set_at as changed_at,
        (g.set_at at time zone m.time_zone)::date as effective_date
      from member_goals g
      join members m on m.id = g.member_id
      where g.year = p_year
        and not exists (
          select 1
          from goal_changes c2
          where c2.member_id = g.member_id
            and c2.year = g.year
        )
    )
    select
      combined.member_id,
      combined.old_goal_type,
      combined.old_goal_value,
      combined.new_goal_type,
      combined.new_goal_value,
      combined.changed_at,
      combined.effective_date
    from combined
    order by combined.member_id, combined.changed_at, combined.sort_id;
end;
$$;

grant execute on function public.set_day_log(text, uuid, date, text, text) to anon;
grant execute on function public.get_group_year_logs(text, int) to anon;
grant execute on function public.set_goal(text, uuid, int, text, int) to anon;
grant execute on function public.get_goal_history(text, int) to anon;
