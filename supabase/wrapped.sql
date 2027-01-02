-- Stage 5: Year Wrapped group logs + Note to next year. Safe to run more than once.
-- Run in the Supabase SQL Editor.

create table if not exists public.wrapped_notes (
  member_id uuid not null references public.members (id) on delete cascade,
  target_wrapped_year int not null check (target_wrapped_year between 2000 and 2100),
  note text not null check (char_length(btrim(note)) > 0 and char_length(note) <= 500),
  updated_at timestamptz not null default now(),
  primary key (member_id, target_wrapped_year)
);

alter table public.wrapped_notes enable row level security;

-- Ensure logged_same_day and first_logged_at exist if day_logs predates them.
alter table if exists public.day_logs add column if not exists logged_same_day boolean;
alter table if exists public.day_logs add column if not exists first_logged_at timestamptz;

-- Preserve timestamps already recorded from 2027-01-01 onward before first_logged_at was added.
update public.day_logs
   set first_logged_at = updated_at
 where first_logged_at is null
   and log_date >= date '2027-01-01';

-- Fetches all day_logs (worked_out and no_workout, without notes) for all members in a year
-- so Wrapped can compute tracking start dates, Bestie phi, Solo missions, same-day logging, local timing awards, and Awards.
drop function if exists public.get_group_year_logs(text, int);

create or replace function public.get_group_year_logs(
  p_passcode text,
  p_year int
)
returns table (
  member_id uuid,
  log_date date,
  status text,
  logged_same_day boolean,
  logged_local_at text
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
        ((coalesce(l.first_logged_at, l.updated_at) at time zone m.time_zone)::date = l.log_date)
      ) as logged_same_day,
      case
        when p_year >= 2027 and coalesce(l.first_logged_at, l.updated_at) is not null
          then to_char(
            (coalesce(l.first_logged_at, l.updated_at) at time zone m.time_zone),
            'YYYY-MM-DD"T"HH24:MI:SS.US'
          )
        else null::text
      end as logged_local_at
    from day_logs l
    join members m on m.id = l.member_id
    where l.log_date between make_date(p_year, 1, 1) and make_date(p_year, 12, 31)
    order by l.member_id, l.log_date;
end;
$$;

-- Returns any unlocked incoming note addressed to `p_wrapped_year` (revealed once that
-- year's Wrapped opens on Jan 1 of `p_wrapped_year + 1`), plus whether the member has
-- already saved a note for `p_wrapped_year + 1`.
create or replace function public.get_wrapped_note_status(
  p_passcode text,
  p_member_id uuid,
  p_wrapped_year int
)
returns table (
  incoming_note text,
  has_next_year_note boolean
)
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

  return query
    select
      case
        when v_today >= make_date(p_wrapped_year + 1, 1, 1) then (
          select n.note
          from wrapped_notes n
          where n.member_id = p_member_id
            and n.target_wrapped_year = p_wrapped_year
        )
        else null::text
      end as incoming_note,
      exists (
        select 1
        from wrapped_notes n2
        where n2.member_id = p_member_id
          and n2.target_wrapped_year = p_wrapped_year + 1
      ) as has_next_year_note;
end;
$$;

create or replace function public.set_wrapped_note(
  p_passcode text,
  p_member_id uuid,
  p_target_wrapped_year int,
  p_note text
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_clean text;
begin
  perform assert_passcode(p_passcode);
  if not exists (select 1 from members where id = p_member_id) then
    raise exception 'unknown member';
  end if;
  v_clean := left(btrim(coalesce(p_note, '')), 500);
  if char_length(v_clean) = 0 then
    delete from wrapped_notes
    where member_id = p_member_id
      and target_wrapped_year = p_target_wrapped_year;
    return;
  end if;

  insert into wrapped_notes (member_id, target_wrapped_year, note, updated_at)
  values (p_member_id, p_target_wrapped_year, v_clean, now())
  on conflict (member_id, target_wrapped_year)
  do update set note = excluded.note,
                updated_at = now();
end;
$$;

grant execute on function public.get_group_year_logs(text, int) to anon;
grant execute on function public.get_wrapped_note_status(text, uuid, int) to anon;
grant execute on function public.set_wrapped_note(text, uuid, int, text) to anon;
