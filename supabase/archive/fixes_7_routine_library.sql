-- Upgrade plan_routines for inactive/terminated library support and status toggles.
-- Safe to run more than once in the Supabase SQL Editor.

alter table public.plan_routines add column if not exists is_active boolean not null default true;
alter table public.plan_routines add column if not exists is_deleted boolean not null default false;

-- Backfill is_active = false on any historically closed-out rows? Wait: keep existing historical
-- end_date rows untouched except ensuring deleted old rows don't suddenly resurrect as Not active
-- if someone only sees is_active = false; Wait: previously edited & deleted rows set end_date < today!
-- Mark any pre-migration rows already closed out (end_date < current_date) as is_deleted = true
-- on initial column creation? We can guard it cleanly: only update rows where is_active is still true
-- AND end_date is before today's UTC-adjusted date minus 1 if end_date was already closed.
-- Actually, leaving prior terminated routines untouched or marking pre-existing archived rows as
-- is_active = false, is_deleted = true only on first run avoids flooding the list with old pre-library edits!
do $$
begin
  if exists (
    select 1
    from public.plan_routines r
    join public.members m on m.id = r.member_id
    where r.end_date is not null
      and r.end_date < (now() at time zone m.time_zone)::date
      and r.is_active = true
      and r.is_deleted = false
  ) then
    update public.plan_routines r
    set is_active = false,
        is_deleted = true
    from public.members m
    where m.id = r.member_id
      and r.end_date is not null
      and r.end_date < (now() at time zone m.time_zone)::date
      and r.is_active = true
      and r.is_deleted = false;
  end if;
end
$$;

drop function if exists public.routine_matches_date(text, integer[], integer, date, date);
drop function if exists public.routine_matches_date(text, integer[], integer, date, date, date);
drop function if exists public.routine_matches_date(text, integer[], integer, date, date, boolean, date);

create or replace function public.routine_matches_date(
  p_frequency text,
  p_weekdays integer[],
  p_monthly_ordinal integer,
  p_start_date date,
  p_end_date date,
  p_is_active boolean,
  p_date date
)
returns boolean
language plpgsql
immutable
as $$
declare
  v_dow integer;
  v_target_sunday date;
  v_start_sunday date;
  v_nth integer;
begin
  if not coalesce(p_is_active, true) and p_end_date is null then
    return false;
  end if;

  if p_date < p_start_date then
    return false;
  end if;

  if p_end_date is not null and p_date > p_end_date then
    return false;
  end if;

  v_dow := extract(dow from p_date)::integer;
  if not (v_dow = any(p_weekdays)) then
    return false;
  end if;

  if p_frequency = 'weekly' then
    return true;
  end if;

  if p_frequency = 'biweekly' then
    v_target_sunday := p_date - v_dow;
    v_start_sunday := p_start_date - extract(dow from p_start_date)::integer;
    return ((v_target_sunday - v_start_sunday) % 14) = 0;
  end if;

  if p_frequency = 'monthly' then
    if p_monthly_ordinal = -1 then
      return extract(month from p_date) <> extract(month from (p_date + 7));
    end if;
    v_nth := ((extract(day from p_date)::integer - 1) / 7) + 1;
    return v_nth = p_monthly_ordinal;
  end if;

  return false;
end;
$$;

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
      r.is_active,
      r.is_deleted,
      r.created_at,
      r.updated_at
    from plan_routines r
    order by r.member_id, r.created_at, r.id;
end;
$$;

create or replace function public.upsert_plan_routine(
  p_passcode text,
  p_member_id uuid,
  p_routine_id uuid,
  p_text text,
  p_frequency text,
  p_weekdays integer[],
  p_monthly_ordinal integer,
  p_start_date date default null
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
  v_cutoff date;
  v_weekdays integer[];
  v_ordinal integer;
  v_existing_start date;
  v_existing_end date;
  v_existing_active boolean;
  v_existing_deleted boolean;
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

  if p_frequency not in ('weekly', 'biweekly', 'monthly') then
    raise exception 'invalid routine frequency';
  end if;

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

  if p_routine_id is null then
    insert into plan_routines (
      member_id, text, frequency, weekdays, monthly_ordinal, start_date, end_date, is_active, is_deleted, created_at, updated_at
    )
    values (
      p_member_id, v_clean, p_frequency, v_weekdays, v_ordinal, v_start, null, true, false, now(), now()
    )
    returning plan_routines.id into v_id;
  else
    select r.start_date, r.end_date, r.is_active, r.is_deleted
      into v_existing_start, v_existing_end, v_existing_active, v_existing_deleted
      from plan_routines r
      where r.id = p_routine_id
        and r.member_id = p_member_id;

    if v_existing_start is null then
      raise exception 'routine not found';
    end if;

    if v_existing_deleted or not coalesce(v_existing_active, true) or (v_existing_end is not null and v_existing_end < v_today) then
      raise exception 'archived routine cannot be edited';
    end if;

    if v_existing_start < v_today then
      v_cutoff := v_start - 1;
      update plan_routines
      set end_date = least(coalesce(end_date, v_cutoff), v_cutoff),
          is_active = false,
          is_deleted = true,
          updated_at = now()
      where plan_routines.id = p_routine_id
        and plan_routines.member_id = p_member_id;

      insert into plan_routines (
        member_id, text, frequency, weekdays, monthly_ordinal, start_date, end_date, is_active, is_deleted, created_at, updated_at
      )
      values (
        p_member_id, v_clean, p_frequency, v_weekdays, v_ordinal, v_start, null, true, false, now(), now()
      )
      returning plan_routines.id into v_id;
    else
      update plan_routines
      set text = v_clean,
          frequency = p_frequency,
          weekdays = v_weekdays,
          monthly_ordinal = v_ordinal,
          start_date = v_start,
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

  if v_row.end_date is not null and v_row.start_date < v_today then
    update plan_routines
    set is_active = false,
        is_deleted = true,
        updated_at = now()
    where id = p_routine_id and member_id = p_member_id;

    insert into plan_routines (
      member_id, text, frequency, weekdays, monthly_ordinal, start_date, end_date, is_active, is_deleted, created_at, updated_at
    )
    values (
      p_member_id, v_row.text, v_row.frequency, v_row.weekdays, v_row.monthly_ordinal, v_start, null, true, false, now(), now()
    );
  else
    update plan_routines
    set start_date = v_start,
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

    select array(
      select distinct (x)::integer
      from jsonb_array_elements_text(coalesce(v_item->'weekdays', '[]'::jsonb)) as x
      where (x)::integer between 0 and 6
      order by 1
    ) into v_weekdays;

    if v_clean is null or char_length(v_clean) > 200 then
      raise exception 'routine text must be 1 to 200 characters';
    end if;
    if v_freq not in ('weekly', 'biweekly', 'monthly') then
      raise exception 'invalid routine frequency';
    end if;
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
    end if;

    insert into plan_routines (
      member_id, text, frequency, weekdays, monthly_ordinal, start_date, end_date, is_active, is_deleted, created_at, updated_at
    )
    values (
      p_member_id, v_clean, v_freq, v_weekdays,
      case when v_freq = 'monthly' then v_ord else null end,
      v_start, null, true, false, now(), now()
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
    routine_texts as (
      select
        md.member_id,
        string_agg(r.text, ', ' order by r.created_at, r.id) as combined_text
      from member_days md
      join plan_routines r on r.member_id = md.member_id
      where not exists (select 1 from overrides o where o.member_id = md.member_id)
        and routine_matches_date(r.frequency, r.weekdays, r.monthly_ordinal, r.start_date, r.end_date, r.is_active, md.local_today)
      group by md.member_id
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

grant execute on function public.get_plan_routines(text) to anon;
grant execute on function public.upsert_plan_routine(text, uuid, uuid, text, text, integer[], integer, date) to anon;
grant execute on function public.delete_plan_routine(text, uuid, uuid) to anon;
grant execute on function public.set_plan_routine_active(text, uuid, uuid, boolean) to anon;
grant execute on function public.replace_member_routines(text, uuid, jsonb, boolean, date[]) to anon;
grant execute on function public.get_reminder_planned_texts(text) to anon;
