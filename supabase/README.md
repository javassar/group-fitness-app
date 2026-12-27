# Supabase Database Scripts

## Canonical Setup / Upgrade Order

If setting up a fresh database or re-applying schema/RPC definitions, run these scripts in the Supabase SQL Editor in this exact order:

1. `schema.sql` — Core tables (`members`, `day_logs`, `group_settings`), passcode auth, member timezone & workout log RPCs.
2. `reminders.sql` — `push_subscriptions`, `member_pauses` table creation, and 8pm push reminder RPCs.
3. `pauses.sql` — Vacation / Injury Pause (`get_member_pauses`, `set_member_pause_state`) with cross-year rollover.
4. `goals.sql` — `member_goals`, `goal_changes`, and yearly goal / penalty-free change RPCs.
5. `status_history.sql` — `get_group_worked_out_dates` and `get_goal_history` (with `effective_date`).
6. `wrapped.sql` — `wrapped_notes`, `get_group_year_logs`, and Year Wrapped note RPCs.
7. `plans.sql` — `plans`, `plan_routines` (including multi-day repeating `cycle` routines), and reminder plan integration.
8. `seed.sql` (new group only) / `add_member_joie.sql` — Initial member rows.

## Destructive Reset Utilities (Use With Care)

- `reset_logs.sql` — Deletes all `day_logs` across all years.
- `reset_goals.sql` — Deletes `2026` goals and goal changes.

## Archive

- `archive/` contains superseded incremental `fixes_*.sql` patches from earlier development. **Do not run files in `archive/`**—their changes have already been folded into (and in the case of `plans.sql`, superseded by) the canonical scripts above.
