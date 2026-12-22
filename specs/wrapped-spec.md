# Fitness Tracker: Year Wrapped Spec

## Overview & Eligibility

- An annual end-of-year Spotify-style Wrapped story built into the app, generalizing cleanly to every year (`year` = completed year, `nextYear = year + 1`).
- **Eligibility:** Only members with **1 or more `worked_out` logs** in the target year receive a Wrapped. Members with **0 workouts** receive no Wrapped and are excluded from group totals, solo missions, and group awards (since they likely set up their account ahead of the new year).

## Release, Visibility, and Timing

- Wrapped opens on **January 1** (`year + 1`) in each member's local time zone and covers **January 1 to December 31** of `year`.
- **On-page visibility:**
  - Auto-opens once on initial load in January for eligible members.
  - Shows a banner card on the **Today** tab throughout **January** with a **`Dismiss`** option (which hides it from Today while leaving it available in Settings).
  - Remains accessible in **Settings** throughout **Q1 (`Jan 1–Mar 31`)**.
- **December 31 grace updates:** Logging or editing December 31 on January 1 (within the Jan 1–7 backlog window) updates Wrapped stats and awards dynamically.
- **Private Preview & Testing:**
  - `?wrappedPreview=1` previews the current/target year's Wrapped (with real or demo data) and displays a read-only **`Rules table`** diagnostics button detailing each active member's metrics, Personality, `Same-Day` logs, `Plan Kept` follow-through, and Award.
  - Demo mode supports `?demo=1&wrappedPreview=1`, `?demo=1&demoDate=YYYY-MM-DD` (e.g., `2027-01-01` or `2026-12-31`), and `?demo=1&demoPreset=high` (seeded with all 7 members at `>= 35%` and at least 2 at `>= 75%`) to test date-sensitive Wrapped and New Year goal flows safely without touching live data.

## Shared Definitions

- A workout is a day with status `worked_out`. Both `no_workout` and unlogged days count as no workout.
- Paused days are excluded from workout percentages, active day counts, weekday rates, weekly rhythm metrics, Bestie correlations, and `Master Plan Keeper` follow-through.
- Workout percentage = `workouts ÷ nonPausedDays` in the year.
- Each member's tracking period starts at their **first log date (including `no_workout` rest logs)** (`firstLogDate`). Pairwise Bestie comparisons use only days when both members were tracking and neither was paused.

## Story Structure & Interactive Flow

Wrapped presents an open-canvas, full-viewport story experience with drifting radial ambient glow and gentle background particles (keeping modal overlays only for the Custom goal editor and editorial poster styling on the Screenshot Roundup slide), organized across three chaptered phases and respecting `prefers-reduced-motion`:

1. **Cover (`cover`):** `{Member}'s {year}` over an oversized translucent `{year}` watermark, orbital line-art rings, sparkles, minimalist kettlebell emblem, and centered **`Start Wrapped →`** pill button (hides footer `Next` on Slide 1).
2. **Part One · Your Year (`phase_personal`):** Oversized translucent `01` chapter watermark with `"Your Year"` and `"A look back at your workouts, habits, and highlights from {year}."` (no redundant `"TAP TO CONTINUE"` label):
   - **The Big Picture (`totals`):** White `THE BIG PICTURE` eyebrow, gold count-up total workouts paired with gold `workouts in {year}`, and springing floating kettlebell SVGs for workout `%` and `days / wk`.
   - **Your Rhythm (`rhythm`):** Open crosshair quadrants with a two-step tap-to-reveal veil and pure **magnitude-based steady detection** (never triggered by tie count alone):
     - **Months:** If `maxMonthCount - minMonthCount <= 3`, shows **`Monthly rhythm` → `Steady all year`** (`"{min}–{max} workouts a month"`, or singular/exact count if equal) and suppresses `Quietest month(s)` on the flip side. If `> 3`, shows **`Best month(s)`** and **`Quietest month(s)`**.
     - **Weekdays:** If `maxWeekdayRate - minWeekdayRate <= 0.08` (8 percentage points), shows **`Weekly rhythm` → `Any day works`** (`"{minPct}%–{maxPct}% across the week"`, or single `%` if equal) and suppresses `Rest-leaning day(s)` on the flip side. If `> 0.08`, shows **`Power day(s)`** and **`Rest-leaning day(s)`**.
     - **Dynamic Flip-Side Veil:** Hidden completely if both months and weekdays are steady (`Next >` advances directly); updates its subtext to name only the remaining hidden stat when one side is steady.
     - **Many-Tie Formatting:** Abbreviates 3+ tied months/weekdays (`Apr, Aug, Sep & Dec`); steps down font size slightly with extra bottom padding when 4+ items tie and anchors the horizontal crosshair to the bottom row so subtext never collides with the divider.
     - **Longest On-Track Streak (`longestOnTrackRun`):** Standalone tap-to-reveal pill underneath the crosshair grid (when a goal was set). Streaks of **`>= 100` days** or spanning **all active days of the year** trigger an animated fire reveal (`ON TRACK ALL YEAR` when full-year, `LONGEST ON-TRACK STREAK` when `>= 100` days under a full year) with layered flames/embers behind a dark high-contrast badge.
   - **Workout Personality (`personality`):** Two-step flow separating the ~7-second `"Reading your personality..."` suspense meter from the revealed archetype slide (with bespoke animated SVG line-art doodle), so tapping `Next` past the suspense beat lands on the reveal instead of skipping it. One archetype per person, checked in order:
     1. **Weekend Warrior:** `>= 40%` of workouts on Saturday or Sunday.
     2. **Metronome:** population standard deviation of weekly workout counts (across tracked non-paused weeks) `<= 1.0`.
     3. **Streaker:** `>= 50%` of workouts belong to consecutive runs of 4+ days.
     4. **Comeback Kid:** at least 2 breaks of `7+` days each followed by `5+` workouts within 14 days (starting on the day the break ends).
     5. **Just Getting Started:** `< 20` total workouts.
     6. **All-Rounder:** none of the above.
   - **Your `{year}` Goal (`goal`, skipped if no goal was set that year):** Animated SVG progress ring highlighting goal completion (`You reached / {N}% / of your goal / {workouts} / {target} days`, quietly appending `· {pct}%` inside the ring when an unchanged percent goal is active), followed by post-ring staggered milestone (`GOAL MET ON` + date, `STATUS · MET EARLY`, or `SHORT BY {N} DAYS`) and a single connected journey sentence folding the final target (`%` or `days`) into `changeLine` when the goal changed:
     1. Missed final goal, met earlier goal: `"Along the way, you hit your Y goal on [date] before aiming for Z."`
     2. Met earlier goal, raised it, met final goal: `"You cleared your Y goal, raised the bar to Z, and cleared that too."`
     3. Missed final goal, finished above starting goal: `"You started with a Y goal, raised it to Z, and still beat your starting pace."`
     4. Final goal higher than start: `"You started with a Y goal and raised it to Z."`
     5. Final goal lower than start: `"You started with a Y goal and adjusted to Z along the way."`
     6. Returned to starting value / equivalent target: `"Your goal took a detour and settled at Z."`
   - **Year in Dots (`dots`):** 12-month × 365/366-day matrix differentiating worked-out, paused, and rest/unlogged days.
3. **Part Two · Your Group (`phase_group`, chapter divider shown when group slides apply):** Oversized translucent `02` watermark with `"Your Group"`:
   - **You and the Group (`group`):** Animated combined group workout total (`"Together you logged N workouts."` + years-of-daily-workouts equivalent, without showing individual percentage shares) plus **Solo Missions** (days only one member trained, sized cleanly to show crew rows with minimal scrolling and a crown on the leader(s)).
   - **Your Workout Bestie (`bestie`):** Skipped cleanly for members with `< 20` workouts. Uses the same ~7-second suspense-then-reveal step split as Personality. Among members with `>= 20` workouts:
     - Compute the phi coefficient over shared tracked, non-paused days (hidden from UI).
     - Highest phi `>= 0.1` → **schedule match**: `"You and [name] tend to work out on the same days. You both worked out on [number] days."`
     - Otherwise → closest workout percentage (**total match**): `"You and [name] put in almost the same amount this year."` (recap summarizes `"Both X% active"` or `"X% vs your Y%"` rather than `"0 shared days"`).
     - Shows an **`It's mutual!`** badge when mutual.
   - **Group Awards (`awards`):** Opens with a brief `"Time for Group Awards"` intro beat, then steps through individual full-screen **spotlight reveals** (crew first, signed-in member's award as the finale), each paired with a minimal animated gold/cream SVG line-art doodle (`Most Ripped` hinged-elbow curl, `Goal Crusher` comic cupped hands crushing a kettlebell into shards, `Track Star` glowing track lane, etc.), plus a **`View all`** corner toggle for the full crew awards list (with scroll-fade mask when overflowing).
4. **Part Three · What's Next (`phase_next`):** Oversized translucent `03` watermark with `"What's Next"` and `"Lock in your {nextYear} pace and optionally seal a note for your future self."`:
   - **Set Your `{nextYear}` Goal (`next_goal`):**
     - Sleek open list reserving crisp gold borders strictly for the selected target, with dark charcoal text on gold badges/buttons (`✓ CURRENT`) for high contrast.
     - Based on `year`'s workout percentage (rounded to whole percents, capped at 100%): **`I like where I am`** (`base%`), **`Let's kick it up a notch`** (`+5%`), **`Let's kill it`** (`+10%`), plus **`Edit ›`** opening a compact dark-and-gold **Custom** modal sheet (`16px` input font size, `%` or `days`). For 0-workout cases or no preset room, falls back to Custom.
     - Pre-set December goal-setters see **`Stick with my goal`** prominently highlighted at the top with a short `"You already have a {nextYear} goal set."` note.
     - Selecting any preset or custom target saves immediately and shows an inline warm gold/cream **`Updated to ... · Undo`** pill toast instead of a blocking confirmation modal.
     - If no goal is set yet for `nextYear`, **`Skip — no {nextYear} goal for now`** lets the member opt out without triggering a blocking prompt on Jan 2. Members who already set a goal cannot clear/drop it.
     - **Jan 1 window & goal gates:** All `nextYear` goal setups and changes remain penalty-free (`changeCount = 0`) through **11:59 PM on January 1** (`set_goal` in `supabase/goals.sql` and `MockDataClient`). On Jan 1, Wrapped opens first without `GoalSetupScreen` or `EarlyGoalConfirmModal` in front of it; if the member **closes Wrapped without setting, confirming, or skipping** their `nextYear` goal, the appropriate prompt (`GoalSetupScreen` or `EarlyGoalConfirmModal`) appears immediately on Jan 1. After Jan 1 (in Q1), this slide becomes read-only and directs goal edits to Settings.
   - **Note to Next Year (`note`):**
     - Keepsake stationery aesthetic with envelope emblem, single-line **`A note to future you`** headline, oversized translucent `{nextYear}` watermark, **`TO: {nextYear} ME`** card stamp inside the `16px` textarea (`"Drop a thought, goal, or reminder..."`), and one-line privacy note (`"Shared passcode, keep it light, nothing sensitive."`). Stored in `public.wrapped_notes` (`supabase/wrapped.sql`) without an extra per-user PIN; unlocks on `Jan 1` of `nextYear` in a **`FROM YOUR PAST SELF`** box.
     - Primary **`Save note →`** gold pill button paired with an understated centered **`Skip for now`** text link underneath.
     - Once saved, there is no **`Replace note`** option: the letter seals and animates flying upward off the page (`Sending to {nextYear}...` → `Sealed for {nextYear}`), and users proceed via standard slide navigation (`Next >`, swipe, or tap).
   - **Outro Beat (`wrap_outro`):** Dedicated `"That's a wrap. Same time next year?"` interlude before the summary poster so users don't skip past the final recap.
   - **Screenshot Roundup (`recap`):** Airier editorial poster summarizing `{year} WRAPPED`, member name, total workouts, workout `%`, avg days/wk, Archetype, Group Award (or Solo Missions), Best Month / Steady Rhythm, Workout Bestie (or Power Day / Weekly Rhythm), and `{nextYear}` / `{year}` goal, paired with bottom **`Finish`** as the single exit control.

## Group Awards Rules

- **Special Guest Appearance:** Awarded to any active member with **1–19 workouts** (`isBackup = false`, exception allowing multiple recipients).
- **Primary Categories (`>= 20` workouts pool, evaluated strictly in order):**
  1. **Most Ripped:** Highest workout percentage (no extra minimum).
  2. **Most Consistent:** Lowest weekly standard deviation (minimum: `<= 1.5`).
  3. **Best Comeback:** Most workouts in the 14 days following their longest break (minimum: break `>= 10` days and `>= 5` workouts).
  4. **Solo Adventurer:** Most solo mission days (minimum: `>= 5` solo days).
  5. **Goal Crusher:** Highest `totalWorkouts / finalGoalTarget` ratio (minimum: `>= 110%` of goal).
  6. **Track Star:** Longest consecutive `on_track` goal streak from status history (`longestOnTrackRun`, requires an active goal with `finalGoalTarget > 0`; minimum: `>= 14` days).
  7. **On the Rise:** Largest H1 → H2 workout percentage gain (minimum: `>= +10` percentage points).
  8. **Weekend Champion:** Highest share of workouts on Saturday/Sunday (minimum: `>= 40%`).
  9. **Favorite Bestie:** Picked as Bestie by the most peers (minimum: `>= 3` picks).
  10. **Master Plan Keeper:** Highest planned-day workout follow-through rate (`keptPlannedDays / plannedDays` across tracked non-paused days using `resolvePlanForDate(...).text !== null`, minimum: `plannedDays >= 20` and rate `>= 70%`; rate ties broken by higher `keptPlannedDays`).
  11. **Real-Time Regular:** Most calendar days logged on the exact day being logged (`worked_out` or `no_workout` with same-day `updated_at` in the member's local timezone; minimum: `>= 10` same-day logs).
  12. **Goal Shapeshifter:** Most collapsed goal changes (minimum: `>= 3` changes after 24h collapsing).
- **Allocation & Tie-Breaking:** Each primary category selects the global #1 leader(s) in the pool. If the true leader fails the minimum or already holds a higher-tier award, the category is **skipped** (never handed down to 2nd place). Remaining ties among unassigned leaders prefer lower overall workout percentage, then alphabetical order (`memberName`).
- **Step 4 Personal Backups:** Any `>= 20`-workout member still unassigned receives a unique personal backup award walking ranked `[Weekday] Specialist` → ranked `[Month] MVP`, skipping any title already assigned in the group.

## Not Included

Notes stats, biggest comeback stat, most popular day, longest workout streak, best 30 days, bounce-back time, summer comparison, goal rollercoaster chart, guess before the reveal, crown timeline, photo finish, milestones (built separately), holiday report, momentum, fresh starts, typical week, December energy, and your power day vs. the group's.
