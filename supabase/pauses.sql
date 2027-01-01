-- Group Fitness App: Vacation / Injury Pause (Freeze Mode)
-- Run once in the Supabase SQL Editor.

create table if not exists public.member_pauses (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.members (id) on delete cascade,
  year int not null check (year between 2000 and 2100),
  start_date date not null,
  end_date date, -- null while pause is currently active
  created_at timestamptz not null default now()
);

alter table public.member_pauses enable row level security;

-- Fetch all pauses for a given year, carrying active prior-year pauses across Jan 1
create or replace function public.get_member_pauses(p_passcode text, p_year int)
returns table (
  id bigint,
  member_id uuid,
  year int,
  start_date date,
  end_date date
)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_passcode(p_passcode);
  return query
    select p.id, p.member_id, p.year, p.start_date, p.end_date
    from member_pauses p
    where p.year = p_year

    union all

    select
      old_p.id,
      old_p.member_id,
      p_year as year,
      make_date(p_year, 1, 1) as start_date,
      null::date as end_date
    from member_pauses old_p
    join members m on m.id = old_p.member_id
    where old_p.year < p_year
      and old_p.end_date is null
      and extract(year from (now() at time zone m.time_zone)::date)::int >= p_year
      and not exists (
        select 1
        from member_pauses cur_p
        where cur_p.member_id = old_p.member_id
          and cur_p.year = p_year
          and cur_p.end_date is null
      )
      and old_p.id = (
        select o2.id
        from member_pauses o2
        where o2.member_id = old_p.member_id
          and o2.year < p_year
          and o2.end_date is null
        order by o2.year desc, o2.start_date desc
        limit 1
      )
    order by start_date asc;
end;
$$;

-- Create or update a pause range for the current year (supports retrospective edits & carried pauses)
create or replace function public.save_member_pause(
  p_passcode text,
  p_member_id uuid,
  p_year int,
  p_start_date date,
  p_end_date date default null,
  p_pause_id bigint default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_today date;
  v_year_start date;
  v_existing member_pauses%rowtype;
  v_carry_year int;
  v_fill_year int;
  v_other_active_id bigint;
begin
  perform assert_passcode(p_passcode);

  select (now() at time zone m.time_zone)::date
    into v_today
    from members m
    where m.id = p_member_id;

  if v_today is null then
    raise exception 'unknown member';
  end if;

  if p_year <> extract(year from v_today)::int then
    raise exception 'pauses can only be modified for the current year';
  end if;

  v_year_start := make_date(p_year, 1, 1);

  if p_start_date is null or p_start_date < v_year_start or p_start_date > v_today then
    raise exception 'start date must be between Jan 1 and today';
  end if;

  if p_end_date is not null then
    if p_end_date < p_start_date then
      raise exception 'end date cannot be before start date';
    end if;
    if p_end_date > v_today then
      raise exception 'end date cannot be in the future';
    end if;
  end if;

  -- Close out any prior-year ongoing pause cleanly so current-year edits stay self-contained
  select min(year)
    into v_carry_year
    from member_pauses
    where member_id = p_member_id
      and year < p_year
      and end_date is null;

  if p_pause_id is not null then
    select *
      into v_existing
      from member_pauses
      where id = p_pause_id
        and member_id = p_member_id;

    if v_existing.id is null then
      raise exception 'pause not found';
    end if;

    if v_existing.year <> p_year and not (v_existing.year < p_year and v_existing.end_date is null) then
      raise exception 'pauses from past years cannot be modified';
    end if;
  end if;

  if v_carry_year is not null then
    update member_pauses
      set end_date = greatest(start_date, make_date(year, 12, 31))
      where member_id = p_member_id
        and year < p_year
        and end_date is null;

    v_fill_year := v_carry_year + 1;
    while v_fill_year < p_year loop
      if not exists (
        select 1
        from member_pauses
        where member_id = p_member_id
          and year = v_fill_year
      ) then
        insert into member_pauses (member_id, year, start_date, end_date)
        values (
          p_member_id,
          v_fill_year,
          make_date(v_fill_year, 1, 1),
          make_date(v_fill_year, 12, 31)
        );
      end if;
      v_fill_year := v_fill_year + 1;
    end loop;
  end if;

  if p_end_date is null then
    select id
      into v_other_active_id
      from member_pauses
      where member_id = p_member_id
        and year = p_year
        and end_date is null
        and (p_pause_id is null or id <> p_pause_id)
      limit 1;

    if v_other_active_id is not null then
      raise exception 'an active pause already exists; set an end date on the other active pause first';
    end if;
  end if;

  if p_pause_id is not null and v_existing.year = p_year then
    update member_pauses
      set start_date = p_start_date,
          end_date = p_end_date
      where id = p_pause_id
        and member_id = p_member_id
        and year = p_year;
  else
    insert into member_pauses (member_id, year, start_date, end_date)
    values (p_member_id, p_year, p_start_date, p_end_date);
  end if;
end;
$$;

-- Delete a pause in the current year (or end a prior-year carryover without pausing the current year)
create or replace function public.delete_member_pause(
  p_passcode text,
  p_member_id uuid,
  p_year int,
  p_pause_id bigint
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_today date;
  v_existing member_pauses%rowtype;
  v_carry_year int;
  v_fill_year int;
begin
  perform assert_passcode(p_passcode);

  select (now() at time zone m.time_zone)::date
    into v_today
    from members m
    where m.id = p_member_id;

  if v_today is null then
    raise exception 'unknown member';
  end if;

  if p_year <> extract(year from v_today)::int then
    raise exception 'pauses can only be modified for the current year';
  end if;

  select *
    into v_existing
    from member_pauses
    where id = p_pause_id
      and member_id = p_member_id;

  if v_existing.id is null then
    return;
  end if;

  if v_existing.year = p_year then
    delete from member_pauses
      where id = p_pause_id
        and member_id = p_member_id
        and year = p_year;
  elsif v_existing.year < p_year and v_existing.end_date is null then
    select min(year)
      into v_carry_year
      from member_pauses
      where member_id = p_member_id
        and year < p_year
        and end_date is null;

    update member_pauses
      set end_date = greatest(start_date, make_date(year, 12, 31))
      where member_id = p_member_id
        and year < p_year
        and end_date is null;

    if v_carry_year is not null then
      v_fill_year := v_carry_year + 1;
      while v_fill_year < p_year loop
        if not exists (
          select 1
          from member_pauses
          where member_id = p_member_id
            and year = v_fill_year
        ) then
          insert into member_pauses (member_id, year, start_date, end_date)
          values (
            p_member_id,
            v_fill_year,
            make_date(v_fill_year, 1, 1),
            make_date(v_fill_year, 12, 31)
          );
        end if;
        v_fill_year := v_fill_year + 1;
      end loop;
    end if;
  else
    raise exception 'pauses from past years cannot be modified';
  end if;
end;
$$;

-- Toggle pause on or off for a member
create or replace function public.set_member_pause_state(
  p_passcode text,
  p_member_id uuid,
  p_year int,
  p_is_paused boolean
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_today date;
  v_active_id bigint;
  v_start_date date;
  v_carry_year int;
  v_fill_year int;
begin
  perform assert_passcode(p_passcode);

  select (now() at time zone m.time_zone)::date
    into v_today
    from members m
    where m.id = p_member_id;

  if v_today is null then
    raise exception 'unknown member';
  end if;

  if p_year <> extract(year from v_today)::int then
    raise exception 'pauses can only be modified for the current year';
  end if;

  select id, start_date
    into v_active_id, v_start_date
    from member_pauses
    where member_id = p_member_id
      and year = p_year
      and end_date is null
    order by start_date desc
    limit 1;

  select min(year)
    into v_carry_year
    from member_pauses
    where member_id = p_member_id
      and year < p_year
      and end_date is null;

  if v_carry_year is not null then
    update member_pauses
      set end_date = greatest(start_date, make_date(year, 12, 31))
      where member_id = p_member_id
        and year < p_year
        and end_date is null;

    v_fill_year := v_carry_year + 1;
    while v_fill_year < p_year loop
      if not exists (
        select 1
        from member_pauses
        where member_id = p_member_id
          and year = v_fill_year
      ) then
        insert into member_pauses (member_id, year, start_date, end_date)
        values (
          p_member_id,
          v_fill_year,
          make_date(v_fill_year, 1, 1),
          make_date(v_fill_year, 12, 31)
        );
      end if;
      v_fill_year := v_fill_year + 1;
    end loop;
  end if;

  if p_is_paused then
    -- Turn pause ON if not already paused
    if v_active_id is null then
      insert into member_pauses (member_id, year, start_date, end_date)
      values (
        p_member_id,
        p_year,
        case when v_carry_year is not null then make_date(p_year, 1, 1) else v_today end,
        null
      );
    end if;
  else
    -- Turn pause OFF by closing the active pause
    if v_active_id is not null then
      if v_today > v_start_date then
        update member_pauses
          set end_date = (v_today - interval '1 day')::date
          where id = v_active_id;
      else
        -- If paused and unpaused on the exact same day, delete the pause row
        delete from member_pauses
          where id = v_active_id;
      end if;
    elsif v_carry_year is not null and v_today > make_date(p_year, 1, 1) then
      insert into member_pauses (member_id, year, start_date, end_date)
      values (
        p_member_id,
        p_year,
        make_date(p_year, 1, 1),
        (v_today - interval '1 day')::date
      );
    end if;
  end if;
end;
$$;

grant execute on function public.get_member_pauses(text, int) to anon;
grant execute on function public.set_member_pause_state(text, uuid, int, boolean) to anon;
grant execute on function public.save_member_pause(text, uuid, int, date, date, bigint) to anon;
grant execute on function public.delete_member_pause(text, uuid, int, bigint) to anon;
