-- Goal-relative status history functions. Safe to run more than once.
-- Run in the Supabase SQL Editor.

alter table if exists public.goal_changes add column if not exists effective_date date;

create or replace function public.get_group_worked_out_dates(
  p_passcode text,
  p_year int
)
returns table (
  member_id uuid,
  log_date date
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
      l.log_date
    from day_logs l
    where l.status = 'worked_out'
      and l.log_date between make_date(p_year, 1, 1) and make_date(p_year, 12, 31)
    order by l.member_id, l.log_date;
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

      -- Fallback: if a member has a goal row in member_goals but no rows in goal_changes for the year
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

grant execute on function public.get_group_worked_out_dates(text, int) to anon;
grant execute on function public.get_goal_history(text, int) to anon;
