-- Planner feature: daily workout plans. Safe to run once in the Supabase SQL Editor.

create table if not exists public.plans (
  member_id uuid not null references public.members (id) on delete cascade,
  plan_date date not null,
  text text not null check (char_length(btrim(text)) > 0 and char_length(text) <= 200),
  updated_at timestamptz not null default now(),
  primary key (member_id, plan_date)
);

-- Row level security with no policies: all access goes through the functions below.
alter table public.plans enable row level security;

create or replace function public.get_plans(
  p_passcode text,
  p_start_date date,
  p_end_date date
)
returns table (
  member_id uuid,
  plan_date date,
  text text,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform assert_passcode(p_passcode);
  return query
    select p.member_id, p.plan_date, p.text, p.updated_at
    from plans p
    where p.plan_date between p_start_date and p_end_date
    order by p.member_id, p.plan_date;
end;
$$;

create or replace function public.set_plan(
  p_passcode text,
  p_member_id uuid,
  p_plan_date date,
  p_text text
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

  v_clean := nullif(btrim(coalesce(p_text, '')), '');

  if v_clean is null then
    delete from plans
    where member_id = p_member_id and plan_date = p_plan_date;
  else
    if char_length(v_clean) > 200 then
      raise exception 'plan text exceeds 200 characters';
    end if;

    insert into plans (member_id, plan_date, text, updated_at)
    values (p_member_id, p_plan_date, v_clean, now())
    on conflict (member_id, plan_date)
    do update set text = excluded.text,
                  updated_at = now();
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
    select p.member_id, p.text
    from plans p
    join members m on m.id = p.member_id
    where p.plan_date = (now() at time zone m.time_zone)::date;
end;
$$;

grant execute on function public.get_plans(text, date, date) to anon;
grant execute on function public.set_plan(text, uuid, date, text) to anon;
grant execute on function public.get_reminder_planned_texts(text) to anon;
