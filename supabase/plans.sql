-- Planner feature: daily workout plans + repeating routines.
-- Safe to run on a fresh database OR re-run to upgrade from the initial plans.sql.

create table if not exists public.plans (
  member_id uuid not null references public.members (id) on delete cascade,
  plan_date date not null,
  text text not null default '',
  is_skip boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (member_id, plan_date)
);

-- Upgrade existing plans table if it was created before is_skip was added.
alter table public.plans add column if not exists is_skip boolean not null default false;
alter table public.plans alter column text set default '';

alter table public.plans drop constraint if exists plans_text_check;
alter table public.plans drop constraint if exists plans_text_or_skip_check;
alter table public.plans add constraint plans_text_or_skip_check check (
  (is_skip and text = '')
  or (not is_skip and char_length(btrim(text)) > 0 and char_length(text) <= 200)
);

create table if not exists public.plan_routines (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  text text not null check (char_length(btrim(text)) > 0 and char_length(text) <= 200),
  frequency text not null,
  weekdays integer[] not null default array[]::integer[],
  monthly_ordinal integer check (monthly_ordinal is null or monthly_ordinal in (1, 2, 3, 4, -1)),
  start_date date not null,
  end_date date,
  cycle_days jsonb,
  anchor_date date,
  is_active boolean not null default true,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Upgrade existing plan_routines table if it was created before cycle/library columns were added.
alter table public.plan_routines add column if not exists end_date date;
alter table public.plan_routines add column if not exists cycle_days jsonb;
alter table public.plan_routines add column if not exists anchor_date date;
alter table public.plan_routines add column if not exists is_active boolean not null default true;
alter table public.plan_routines add column if not exists is_deleted boolean not null default false;

-- Replace table check constraints cleanly across both fresh and existing installs.
do $$
declare
  v_con text;
begin
  for v_con in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.plan_routines'::regclass
      and c.contype = 'c'
      and c.conname <> 'plan_routines_text_check'
  loop
    execute format('alter table public.plan_routines drop constraint if exists %I', v_con);
  end loop;
end;
$$;

alter table public.plan_routines add constraint plan_routines_frequency_check check (
  frequency in ('weekly', 'biweekly', 'monthly', 'cycle')
);
alter table public.plan_routines add constraint plan_routines_weekdays_check check (
  frequency = 'cycle'
  or (cardinality(weekdays) >= 1 and weekdays <@ array[0, 1, 2, 3, 4, 5, 6])
);
alter table public.plan_routines add constraint plan_routines_monthly_ordinal_check check (
  monthly_ordinal is null or monthly_ordinal in (1, 2, 3, 4, -1)
);
alter table public.plan_routines add constraint plan_routines_monthly_check check (
  (frequency = 'monthly' and monthly_ordinal is not null and cardinality(weekdays) = 1)
  or (frequency <> 'monthly' and monthly_ordinal is null)
);
alter table public.plan_routines add constraint plan_routines_cycle_check check (
  (frequency <> 'cycle' and cycle_days is null and anchor_date is null)
  or (
    frequency = 'cycle'
    and cycle_days is not null
    and jsonb_typeof(cycle_days) = 'array'
    and jsonb_array_length(cycle_days) between 1 and 90
  )
);
alter table public.plan_routines add constraint plan_routines_date_range_check check (
  end_date is null or end_date >= start_date
);

-- Row level security with no policies: all access goes through the functions below.
alter table public.plans enable row level security;
alter table public.plan_routines enable row level security;

drop function if exists public.routine_matches_date(text, integer[], integer, date, date);
drop function if exists public.routine_matches_date(text, integer[], integer, date, date, date);
drop function if exists public.routine_matches_date(text, integer[], integer, date, date, boolean, date);
drop function if exists public.routine_matches_date(text, integer[], integer, date, date, boolean, jsonb, date, date);
drop function if exists public.routine_text_for_date(text, text, integer[], integer, date, date, boolean, jsonb, date, date);

create or replace function public.routine_text_for_date(
  p_text text,
  p_frequency text,
  p_weekdays integer[],
  p_monthly_ordinal integer,
  p_start_date date,
  p_end_date date,
  p_is_active boolean,
  p_cycle_days jsonb,
  p_anchor_date date,
  p_date date
)
returns text
language plpgsql
immutable
as $$
declare
  v_dow integer;
  v_target_sunday date;
  v_start_sunday date;
  v_nth integer;
  v_len integer;
  v_anchor date;
  v_diff integer;
  v_idx integer;
  v_slot text;
begin
  if not coalesce(p_is_active, true) and p_end_date is null then
    return null;
  end if;

  if p_date < p_start_date then
    return null;
  end if;

  if p_end_date is not null and p_date > p_end_date then
    return null;
  end if;

  if p_frequency = 'cycle' then
    v_len := jsonb_array_length(coalesce(p_cycle_days, '[]'::jsonb));
    if v_len is null or v_len < 1 then
      return null;
    end if;
    v_anchor := coalesce(p_anchor_date, p_start_date);
    v_diff := p_date - v_anchor;
    if v_diff < 0 then
      return null;
    end if;
    v_idx := v_diff % v_len;
    v_slot := nullif(btrim(coalesce(p_cycle_days ->> v_idx, '')), '');
    return v_slot;
  end if;

  v_dow := extract(dow from p_date)::integer;
  if not (v_dow = any(p_weekdays)) then
    return null;
  end if;

  if p_frequency = 'weekly' then
    return p_text;
  end if;

  if p_frequency = 'biweekly' then
    v_target_sunday := p_date - v_dow;
    v_start_sunday := p_start_date - extract(dow from p_start_date)::integer;
    if ((v_target_sunday - v_start_sunday) % 14) = 0 then
      return p_text;
    end if;
    return null;
  end if;

  if p_frequency = 'monthly' then
    if p_monthly_ordinal = -1 then
      if extract(month from p_date) <> extract(month from (p_date + 7)) then
        return p_text;
      end if;
      return null;
    end if;
    v_nth := ((extract(day from p_date)::integer - 1) / 7) + 1;
    if v_nth = p_monthly_ordinal then
      return p_text;
    end if;
    return null;
  end if;

  return null;
end;
$$;

create or replace function public.routine_matches_date(
  p_frequency text,
  p_weekdays integer[],
  p_monthly_ordinal integer,
  p_start_date date,
  p_end_date date,
  p_is_active boolean,
  p_cycle_days jsonb,
  p_anchor_date date,
  p_date date
)
returns boolean
language sql
immutable
as $$
  select public.routine_text_for_date(
    'match',
    p_frequency,
    p_weekdays,
    p_monthly_ordinal,
    p_start_date,
    p_end_date,
    p_is_active,
    p_cycle_days,
    p_anchor_date,
    p_date
  ) is not null;
$$;

-- Drop prior signature so adding is_skip to the return table upgrades cleanly.
drop function if exists public.get_plans(text, date, date);

create or replace function public.get_plans(
  p_passcode text,
  p_start_date date,
  p_end_date date
)
returns table (
  member_id uuid,
  plan_date date,
  text text,
  is_skip boolean,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_passcode(p_passcode);
  return query
    select p.member_id, p.plan_date, p.text, p.is_skip, p.updated_at
    from plans p
    where p.plan_date between p_start_date and p_end_date
    order by p.member_id, p.plan_date;
end;
$$;

-- Drop prior 4-argument overload so only the 5-argument version (with default) exists.
drop function if exists public.set_plan(text, uuid, date, text);
drop function if exists public.set_plan(text, uuid, date, text, boolean);

create or replace function public.set_plan(
  p_passcode text,
  p_member_id uuid,
  p_plan_date date,
  p_text text,
  p_is_skip boolean default false
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_today date;
  v_clean text;
begin
  perform assert_passcode(p_passcode);

  select (now() at time zone m.time_zone)::date
    into v_today
    from members m
    where m.id = p_member_id;

  if v_today is null then
    raise exception 'unknown member';
  end if;

  if p_plan_date < v_today then
    raise exception 'past plans cannot be edited';
  end if;

  if coalesce(p_is_skip, false) then
    insert into plans (member_id, plan_date, text, is_skip, updated_at)
    values (p_member_id, p_plan_date, '', true, now())
    on conflict (member_id, plan_date)
    do update set text = '',
                  is_skip = true,
                  updated_at = now();
    return;
  end if;

  v_clean := nullif(btrim(coalesce(p_text, '')), '');

  if v_clean is null then
    delete from plans
    where member_id = p_member_id and plan_date = p_plan_date;
  else
    if char_length(v_clean) > 200 then
      raise exception 'plan text exceeds 200 characters';
    end if;

    insert into plans (member_id, plan_date, text, is_skip, updated_at)
    values (p_member_id, p_plan_date, v_clean, false, now())
    on conflict (member_id, plan_date)
    do update set text = excluded.text,
                  is_skip = false,
                  updated_at = now();
  end if;
end;
$$;

-- Drop prior signature so adding end_date to the return table upgrades cleanly.
drop function if exists public.get_plan_routines(text);

create or replace function public.get_plan_routines(p_passcode text)
returns table (
  id uuid,
  member_id uuid,
  text text,
  frequency text,
  weekdays integer[],
  monthly_ordinal integer,
  start_date date,
  end_date date,
  cycle_days jsonb,
  anchor_date date,
  is_active boolean,
  is_deleted boolean,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_passcode(p_passcode);
  return query
    select
      r.id,
      r.member_id,
      r.text,
      r.frequency,
      r.weekdays,
      r.monthly_ordinal,
      r.start_date,
      r.end_date,
      r.cycle_days,
      r.anchor_date,
      r.is_active,
      r.is_deleted,
      r.created_at,
      r.updated_at
    from plan_routines r
    order by r.member_id, r.created_at, r.id;
end;
$$;

drop function if exists public.upsert_plan_routine(text, uuid, uuid, text, text, integer[], integer, date);
drop function if exists public.upsert_plan_routine(text, uuid, uuid, text, text, integer[], integer, date, jsonb, date);

create or replace function public.upsert_plan_routine(
  p_passcode text,
  p_member_id uuid,
  p_routine_id uuid,
  p_text text,
  p_frequency text,
  p_weekdays integer[],
  p_monthly_ordinal integer,
  p_start_date date default null,
  p_cycle_days jsonb default null,
  p_anchor_date date default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_today date;
  v_clean text;
  v_start date;
  v_anchor date;
  v_cutoff date;
  v_weekdays integer[];
  v_ordinal integer;
  v_cycle_days jsonb;
  v_has_non_empty boolean;
  v_existing_start date;
  v_existing_end date;
  v_existing_active boolean;
  v_existing_deleted boolean;
  v_existing_anchor date;
  v_id uuid;
begin
  perform assert_passcode(p_passcode);

  select (now() at time zone m.time_zone)::date
    into v_today
    from members m
    where m.id = p_member_id;

  if v_today is null then
    raise exception 'unknown member';
  end if;

  v_clean := nullif(btrim(coalesce(p_text, '')), '');
  if v_clean is null or char_length(v_clean) > 200 then
    raise exception 'routine text must be 1 to 200 characters';
  end if;

  if p_frequency not in ('weekly', 'biweekly', 'monthly', 'cycle') then
    raise exception 'invalid routine frequency';
  end if;

  if p_frequency = 'cycle' then
    if p_cycle_days is null or jsonb_typeof(p_cycle_days) <> 'array' or jsonb_array_length(p_cycle_days) < 1 or jsonb_array_length(p_cycle_days) > 90 then
      raise exception 'cycle routine must contain 1 to 90 days';
    end if;

    select jsonb_agg(to_jsonb(left(btrim(coalesce(elem, '')), 200)) order by ord),
           bool_or(btrim(coalesce(elem, '')) <> '')
      into v_cycle_days, v_has_non_empty
      from jsonb_array_elements_text(p_cycle_days) with ordinality as t(elem, ord);

    if not coalesce(v_has_non_empty, false) then
      raise exception 'cycle routine must contain at least one planned workout';
    end if;

    v_weekdays := array[]::integer[];
    v_ordinal := null;
    v_start := greatest(coalesce(p_start_date, v_today), v_today);
  else
    v_cycle_days := null;
    v_anchor := null;

    select array(
      select distinct x
      from unnest(coalesce(p_weekdays, array[]::integer[])) as x
      where x between 0 and 6
      order by x
    ) into v_weekdays;

    if cardinality(v_weekdays) = 0 then
      raise exception 'select at least one weekday';
    end if;

    if p_frequency = 'monthly' then
      if cardinality(v_weekdays) <> 1 then
        raise exception 'monthly routine must target one weekday';
      end if;
      if p_monthly_ordinal not in (1, 2, 3, 4, -1) then
        raise exception 'invalid monthly position';
      end if;
      v_ordinal := p_monthly_ordinal;
    else
      v_ordinal := null;
    end if;

    if p_frequency = 'biweekly' and p_start_date is not null and p_start_date < v_today then
      -- Preserve the existing even/odd week parity without touching past dates.
      if (
        (
          (v_today - extract(dow from v_today)::integer)
          - (p_start_date - extract(dow from p_start_date)::integer)
        ) % 14
      ) = 0 then
        v_start := v_today;
      else
        v_start := (v_today - extract(dow from v_today)::integer) + 7;
      end if;
    else
      v_start := greatest(coalesce(p_start_date, v_today), v_today);
    end if;
  end if;

  if p_routine_id is null then
    if p_frequency = 'cycle' then
      v_anchor := least(coalesce(p_anchor_date, v_start), v_start);
    end if;

    insert into plan_routines (
      member_id, text, frequency, weekdays, monthly_ordinal, start_date, end_date, cycle_days, anchor_date, is_active, is_deleted, created_at, updated_at
    )
    values (
      p_member_id, v_clean, p_frequency, v_weekdays, v_ordinal, v_start, null, v_cycle_days, v_anchor, true, false, now(), now()
    )
    returning plan_routines.id into v_id;
  else
    select r.start_date, r.end_date, r.is_active, r.is_deleted, r.anchor_date
      into v_existing_start, v_existing_end, v_existing_active, v_existing_deleted, v_existing_anchor
      from plan_routines r
      where r.id = p_routine_id
        and r.member_id = p_member_id;

    if v_existing_start is null then
      raise exception 'routine not found';
    end if;

    if v_existing_deleted or not coalesce(v_existing_active, true) or (v_existing_end is not null and v_existing_end < v_today) then
      raise exception 'archived routine cannot be edited';
    end if;

    if p_frequency = 'cycle' then
      v_anchor := least(coalesce(p_anchor_date, v_existing_anchor, v_start), v_start);
    end if;

    if v_existing_start < v_today then
      -- Preserve past occurrences by closing out the prior version (hidden from list) and inserting a new row from v_start onward.
      v_cutoff := v_start - 1;
      update plan_routines
      set end_date = least(coalesce(end_date, v_cutoff), v_cutoff),
          is_active = false,
          is_deleted = true,
          updated_at = now()
      where plan_routines.id = p_routine_id
        and plan_routines.member_id = p_member_id;

      insert into plan_routines (
        member_id, text, frequency, weekdays, monthly_ordinal, start_date, end_date, cycle_days, anchor_date, is_active, is_deleted, created_at, updated_at
      )
      values (
        p_member_id, v_clean, p_frequency, v_weekdays, v_ordinal, v_start, null, v_cycle_days, v_anchor, true, false, now(), now()
      )
      returning plan_routines.id into v_id;
    else
      update plan_routines
      set text = v_clean,
          frequency = p_frequency,
          weekdays = v_weekdays,
          monthly_ordinal = v_ordinal,
          start_date = v_start,
          cycle_days = v_cycle_days,
          anchor_date = v_anchor,
          is_active = true,
          is_deleted = false,
          updated_at = now()
      where plan_routines.id = p_routine_id
        and plan_routines.member_id = p_member_id
      returning plan_routines.id into v_id;
    end if;
  end if;

  return v_id;
end;
$$;

create or replace function public.delete_plan_routine(
  p_passcode text,
  p_member_id uuid,
  p_routine_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_today date;
  v_existing_start date;
  v_cutoff date;
begin
  perform assert_passcode(p_passcode);

  select (now() at time zone m.time_zone)::date
    into v_today
    from members m
    where m.id = p_member_id;

  if v_today is null then
    raise exception 'unknown member';
  end if;

  select r.start_date
    into v_existing_start
    from plan_routines r
    where r.id = p_routine_id and r.member_id = p_member_id;

  if v_existing_start is null then
    return;
  end if;

  if v_existing_start < v_today then
    v_cutoff := v_today - 1;
    update plan_routines
    set end_date = least(coalesce(end_date, v_cutoff), v_cutoff),
        is_active = false,
        is_deleted = true,
        updated_at = now()
    where id = p_routine_id and member_id = p_member_id;
  else
    delete from plan_routines
    where id = p_routine_id and member_id = p_member_id;
  end if;
end;
$$;

create or replace function public.set_plan_routine_active(
  p_passcode text,
  p_member_id uuid,
  p_routine_id uuid,
  p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_today date;
  v_row plan_routines%rowtype;
  v_cutoff date;
  v_start date;
  v_anchor date;
begin
  perform assert_passcode(p_passcode);

  select (now() at time zone m.time_zone)::date
    into v_today
    from members m
    where m.id = p_member_id;

  if v_today is null then
    raise exception 'unknown member';
  end if;

  select *
    into v_row
    from plan_routines r
    where r.id = p_routine_id
      and r.member_id = p_member_id
      and r.is_deleted = false;

  if v_row.id is null then
    raise exception 'routine not found';
  end if;

  if not coalesce(p_is_active, true) then
    if v_row.start_date < v_today then
      v_cutoff := v_today - 1;
      update plan_routines
      set end_date = least(coalesce(end_date, v_cutoff), v_cutoff),
          is_active = false,
          updated_at = now()
      where id = p_routine_id and member_id = p_member_id;
    else
      update plan_routines
      set end_date = null,
          is_active = false,
          updated_at = now()
      where id = p_routine_id and member_id = p_member_id;
    end if;
    return;
  end if;

  if v_row.frequency = 'biweekly' and v_row.start_date < v_today then
    if (
      (
        (v_today - extract(dow from v_today)::integer)
        - (v_row.start_date - extract(dow from v_row.start_date)::integer)
      ) % 14
    ) = 0 then
      v_start := v_today;
    else
      v_start := (v_today - extract(dow from v_today)::integer) + 7;
    end if;
  else
    v_start := greatest(v_row.start_date, v_today);
  end if;

  if v_row.frequency = 'cycle' then
    if jsonb_array_length(coalesce(v_row.cycle_days, '[]'::jsonb)) % 7 = 0 then
      v_anchor := least(coalesce(v_row.anchor_date, v_row.start_date), v_start);
    else
      v_anchor := v_start;
    end if;
  else
    v_anchor := null;
  end if;

  if v_row.end_date is not null and v_row.start_date < v_today then
    update plan_routines
    set is_active = false,
        is_deleted = true,
        updated_at = now()
    where id = p_routine_id and member_id = p_member_id;

    insert into plan_routines (
      member_id, text, frequency, weekdays, monthly_ordinal, start_date, end_date, cycle_days, anchor_date, is_active, is_deleted, created_at, updated_at
    )
    values (
      p_member_id, v_row.text, v_row.frequency, v_row.weekdays, v_row.monthly_ordinal, v_start, null, v_row.cycle_days, v_anchor, true, false, now(), now()
    );
  else
    update plan_routines
    set start_date = v_start,
        anchor_date = v_anchor,
        end_date = null,
        is_active = true,
        updated_at = now()
    where id = p_routine_id and member_id = p_member_id;
  end if;
end;
$$;

create or replace function public.replace_member_routines(
  p_passcode text,
  p_member_id uuid,
  p_routines jsonb,
  p_replace_existing boolean default true,
  p_redundant_dates date[] default array[]::date[]
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_today date;
  v_item jsonb;
  v_weekdays integer[];
  v_clean text;
  v_freq text;
  v_ord integer;
  v_start date;
  v_anchor date;
  v_cycle_days jsonb;
  v_has_non_empty boolean;
  v_min_start date;
  v_cutoff date;
begin
  perform assert_passcode(p_passcode);

  select (now() at time zone m.time_zone)::date
    into v_today
    from members m
    where m.id = p_member_id;

  if v_today is null then
    raise exception 'unknown member';
  end if;

  if coalesce(p_replace_existing, true) then
    select min(greatest(coalesce(nullif(el->>'startDate', '')::date, v_today), v_today))
      into v_min_start
      from jsonb_array_elements(coalesce(p_routines, '[]'::jsonb)) as el;

    v_cutoff := coalesce(v_min_start, v_today) - 1;

    update plan_routines
    set is_active = false,
        updated_at = now()
    where member_id = p_member_id
      and is_deleted = false
      and is_active = true
      and (end_date is null or end_date >= v_today)
      and start_date > v_cutoff;

    update plan_routines
    set end_date = v_cutoff,
        is_active = (v_cutoff >= v_today),
        updated_at = now()
    where member_id = p_member_id
      and is_deleted = false
      and is_active = true
      and (end_date is null or end_date >= v_today)
      and start_date <= v_cutoff
      and (end_date is null or end_date > v_cutoff);
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_routines, '[]'::jsonb))
  loop
    v_clean := nullif(btrim(coalesce(v_item->>'text', '')), '');
    v_freq := v_item->>'frequency';
    v_ord := nullif(v_item->>'monthlyOrdinal', '')::integer;
    v_start := greatest(coalesce(nullif(v_item->>'startDate', '')::date, v_today), v_today);

    if v_clean is null or char_length(v_clean) > 200 then
      raise exception 'routine text must be 1 to 200 characters';
    end if;
    if v_freq not in ('weekly', 'biweekly', 'monthly', 'cycle') then
      raise exception 'invalid routine frequency';
    end if;

    if v_freq = 'cycle' then
      v_cycle_days := v_item->'cycleDays';
      if v_cycle_days is null or jsonb_typeof(v_cycle_days) <> 'array' or jsonb_array_length(v_cycle_days) < 1 or jsonb_array_length(v_cycle_days) > 90 then
        raise exception 'cycle routine must contain 1 to 90 days';
      end if;
      select jsonb_agg(to_jsonb(left(btrim(coalesce(elem, '')), 200)) order by ord),
             bool_or(btrim(coalesce(elem, '')) <> '')
        into v_cycle_days, v_has_non_empty
        from jsonb_array_elements_text(v_cycle_days) with ordinality as t(elem, ord);

      if not coalesce(v_has_non_empty, false) then
        raise exception 'cycle routine must contain at least one planned workout';
      end if;

      v_weekdays := array[]::integer[];
      v_ord := null;
      v_anchor := least(coalesce(nullif(v_item->>'anchorDate', '')::date, v_start), v_start);
    else
      v_cycle_days := null;
      v_anchor := null;

      select array(
        select distinct (x)::integer
        from jsonb_array_elements_text(coalesce(v_item->'weekdays', '[]'::jsonb)) as x
        where (x)::integer between 0 and 6
        order by 1
      ) into v_weekdays;

      if cardinality(v_weekdays) = 0 then
        raise exception 'select at least one weekday';
      end if;
      if v_freq = 'monthly' then
        if cardinality(v_weekdays) <> 1 then
          raise exception 'monthly routine must target one weekday';
        end if;
        if v_ord is null or v_ord not in (1, 2, 3, 4, -1) then
          raise exception 'invalid monthly position';
        end if;
      else
        v_ord := null;
      end if;
    end if;

    insert into plan_routines (
      member_id, text, frequency, weekdays, monthly_ordinal, start_date, end_date, cycle_days, anchor_date, is_active, is_deleted, created_at, updated_at
    )
    values (
      p_member_id, v_clean, v_freq, v_weekdays, v_ord,
      v_start, null, v_cycle_days, v_anchor, true, false, now(), now()
    );
  end loop;

  if cardinality(coalesce(p_redundant_dates, array[]::date[])) > 0 then
    delete from plans
    where member_id = p_member_id
      and plan_date = any(p_redundant_dates)
      and plan_date >= v_today
      and is_skip = false;
  end if;
end;
$$;

-- Helper for the 8pm Vercel reminder function (uses sender secret, same pattern as reminders.sql).
create or replace function public.get_reminder_planned_texts(p_secret text)
returns table (
  member_id uuid,
  planned_text text
)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_sender_secret(p_secret);
  return query
    with member_days as (
      select
        m.id as member_id,
        (now() at time zone m.time_zone)::date as local_today
      from members m
    ),
    overrides as (
      select md.member_id, p.text, p.is_skip
      from member_days md
      join plans p on p.member_id = md.member_id and p.plan_date = md.local_today
    ),
    routine_hits as (
      select
        md.member_id,
        r.created_at,
        r.id,
        routine_text_for_date(
          r.text,
          r.frequency,
          r.weekdays,
          r.monthly_ordinal,
          r.start_date,
          r.end_date,
          r.is_active,
          r.cycle_days,
          r.anchor_date,
          md.local_today
        ) as slot_text
      from member_days md
      join plan_routines r on r.member_id = md.member_id
      where not exists (select 1 from overrides o where o.member_id = md.member_id)
    ),
    routine_texts as (
      select
        rh.member_id,
        string_agg(rh.slot_text, ', ' order by rh.created_at, rh.id) as combined_text
      from routine_hits rh
      where rh.slot_text is not null
      group by rh.member_id
    )
    select o.member_id, o.text as planned_text
    from overrides o
    where o.is_skip = false
    union all
    select rt.member_id, rt.combined_text as planned_text
    from routine_texts rt
    where rt.combined_text is not null;
end;
$$;

grant execute on function public.get_plans(text, date, date) to anon;
grant execute on function public.set_plan(text, uuid, date, text, boolean) to anon;
grant execute on function public.get_plan_routines(text) to anon;
grant execute on function public.upsert_plan_routine(text, uuid, uuid, text, text, integer[], integer, date, jsonb, date) to anon;
grant execute on function public.delete_plan_routine(text, uuid, uuid) to anon;
grant execute on function public.set_plan_routine_active(text, uuid, uuid, boolean) to anon;
grant execute on function public.replace_member_routines(text, uuid, jsonb, boolean, date[]) to anon;
grant execute on function public.get_reminder_planned_texts(text) to anon;
