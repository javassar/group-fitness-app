# Fitness Tracker: 2026 Wrapped spec

## Instructions for Antigravity

Build an end-of-year Wrapped, similar to Spotify Wrapped, inside the existing app. This should play every year, but I used 2026 (current year) and 2027 for ease of communication. Wrapped should only play in 2027 for people who have data in 2026. If they don't have any workouts logged, then don't give them a wrapped because they're probably a new user who just set up their account ahead of the new year. If you see any additional nuances that should be added to any of the decisions or commands in this document, please let me know; feel free to autonomously make the decision where appropriate or ask me to decide for you, but either way, please let me know in what ways you deviated from/added to the decisions in this document.


## Release and timing

- Wrapped opens on January 1, 2027, and covers January 1 to December 31, 2026.
- "This year" always means 2026 and "next year" means 2027, even though Wrapped is viewed in 2027.
- Confirm that people can still log December 31 on January 1. Stats should update if they do.
- Use each member's time zone for the opening time.
- Give me a private preview so I can test it before January 1. I am one of just two users who are actively using the app in 2026, so the wrapped may not work super well for the group stats; if it makes more sense to have me use the demo, let me know. 

## Shared definitions

- A workout is a day with status `worked_out`. A `no_workout` day and an unlogged day both count as no workout.
- Paused days are left out of percentages and comparisons.
- Workout percentage = workouts ÷ days in the year that were not paused.
- A member's tracking period starts at their first log. Comparisons between two people use only days when both were tracking and neither was paused.

## Your year

- **Totals:** total workouts, workout percentage, and average days per week.
- **Best and quietest month:** Rank months by days worked out, even though that allows a month with paused days to penalize the user (in the case of 'best month'), since it would be unfair, for example, to tell a user their best month was the month when they were on vacation for two weeks. Show ties.
- **Power day and weakest weekday:** The weekdays with the highest and lowest workout percentage. Show ties.
- **Workout personality:** one per person. Definitions, checked in this order:
  - Weekend Warrior: at least 40% of workouts fall on Saturday or Sunday.
  - Metronome: the standard deviation of weekly workout counts is 1 or less.
  - Streaker: at least half of workouts are in runs of 4 or more consecutive days.
  - Comeback Kid: at least two breaks of 7+ days, each followed by 5+ workouts in the next two weeks (where the 'two weeks' start when the break is broken by a workout).
  - Just Getting Started: fewer than 20 workouts.
  - All-Rounder: none of the above.
Using real 2026 data, read-only, print a table of each member, the numbers behind every personality and award rule, and what each person gets. Don't change the rules until I approve.

## Your goal

- **Goal met:** The headline uses the goal in effect on December 31. If several goal changes happened within 24 hours, count only the last one.

If met: "You hit your goal of X on [date]." If they already had enough workouts when they set it: "You'd already done enough for your goal of X when you set it."

If missed: "You finished at N days, K short of your goal of X."

If the goal changed, add the first line that applies:
1. Missed the final goal but met an earlier one: "Along the way, you hit your goal of Y on [date]."
2. Met an earlier goal, raised it, and met the new one: "You cleared Y, raised the bar, and cleared that too."
3. Missed the final goal but passed the starting one: "You still finished above your starting goal of Y."
4. Final goal higher than the starting one: "You started at Y and aimed higher."
5. Final goal lower: "You started at Y and adjusted along the way."
6. Same as the start: "Your goal took a detour and came back."

- **Longest on-track run:** the most consecutive days on track, using the existing status history logic.
- People with no 2026 goal skip the two cards above.

### 2027 goal recommendation

This is based only on the 2026 workout percentage, regardless of the 2026 goal. Offer four choices:

1. "I like where I am": the same percentage as 2026.
2. "Let's kick it up a notch": that percentage plus 5 percentage points.
3. "Let's kill it": that percentage plus 10 percentage points.
4. "Custom": the person enters their own.

Example: someone at 31% sees 31%, 36% and 41%.

- Show this to everyone, including people who already set a 2027 goal. For them, add a box that says "Stick with my goal" 
- Ask for confirmation before replacing an existing goal.
- The normal goal-setting window will close at 12:00am on January 2 (or if it doesn't, change it so it does. people should be able to freely set their goal on jan 1 until the day is over), so allow setting or changing the 2027 goal from Wrapped for the rest of Jan 1. 
- Round to whole percentages, cap at 100%, and offer only Custom (and potentially the "Stick with my goal" feature if they already set their goal) to someone with no workouts.

## You and the group

### Bestie

- Make a daily list for each person: 1 = worked out, 0 = did not.
- For each pair, calculate the phi coefficient (the Pearson correlation of the two lists over their shared days).
- Only people with at least 20 workouts are included. If someone worked out less than 20 days, either skip Bestie in their wrapped or give them a kind/neutral message that they can't receive a Bestie (whichever decision makes more sense to you) because they didn't work out 20 or more days (keep in mind they probably don't know to expect a Bestie or know what a Bestie is in this context)
- If a person's highest phi is **0.1 or above**, that match is their bestie (**schedule match**). Card: "You and [name] tend to work out on the same days. You both worked out on [number] days."
- Otherwise, their bestie is the person with the closest workout percentage (**total match**). Card: "You and [name] put in almost the same amount this year."
- Besties do not have to be mutual. If two people pick each other, show an "It's mutual!" badge.
- Keep the phi number hidden.

### Combined total

- Add up every member's workouts. Show: "Together you worked out [total] times. That's about [total ÷ 365, one decimal] years of daily workouts."
- Do not show individual shares.

### Solo missions

- A solo mission is a day when exactly one member worked out.
- Show the count for every member and put a crown on the user with the most solo days.

### Awards

Every person gets one positive award, and no two people get the same one. Include a short little stat so users can understand why that person got that award (e.g., say something like how the "Most Ripped person worked out [x]% of days that year, higher than anyone else" or that the goal crusher "crushed their goal by 1[xx]%, exceeding their goal more than anyone else exceeded theirs" or something [but change up the language so it's not repetitive of course] )

Awards:

- Most Ripped: highest workout percentage.
- Most Consistent: smallest week-to-week variation.
- Best Comeback: most workouts in the two weeks after their longest break.
- Solo Adventurer: most solo missions.
- Goal Crusher: furthest above their goal.
- On the Rise: biggest increase from the first half of the year to the second.
- Weekend Champion: most weekend workouts.
- Favorite Bestie: picked as bestie by the most people (at least 2).
- Goal Shapeshifter: most goal changes (at least 3).
- Special Guest Appearance: for anyone with 1-19 workouts.

Assign Fresh Start first, then give each remaining person the unused award where they rank highest. Require 20 workouts for Most Consistent.

Suggested minimums for the awards list: Most Consistent, weekly standard deviation of 1.5 or less; Best Comeback, a break of 10+ days then 5+ workouts; Solo Adventurer, 5 missions; Goal Crusher, 110% of goal; On the Rise, up 10 points; Weekend Champion, 40% of workouts on weekends. For that last one, use the share of workouts, so it doesn't just go to whoever works out most. The idea behind suggested minimums is to ensure that someone isn't assigned something like "Weekend Warrior" just because all the other awards are taken, but if these minimums are unrealistic, they can be adjusted. 

Allocation procedure:
1. Give Fresh Start to anyone with no workouts.
2. Go down the list. Each award goes to the group's actual leader in that category, so "most" is always true.
3. Skip it if the leader misses the minimum or already has an award. On a tie, pick whoever has no award, then whoever has the lower workout percentage.
4. Anyone left gets a personal backup, which doesn't require leading the group: Goal Getter (met their goal), then [Weekday] Specialist (their power day), then [Month] MVP (their best month).

## Extras

- **Year in dots:** all 365 days in one grid, with workout days filled in, as a shareable final card. Mark paused days differently, perhaps with a different color?
- **Note to next year:** an optional message with a clear Skip button. It stays hidden until the 2027 Wrapped and should be visible only to its writer. This needs new storage. Tell me how private it can be, given that the app lets users switch members with "Not you?". If it can't be genuinely private to the user, then maybe skip this feature. Or, make users set a 4-digit PIN for the individual user so that others can't enter their account (they'd only have to enter a PIN on the first time they log in [like the group passcode] and when they try to switch into a different account. theoretically, if they never try to log into another user's account and if they never delete and redownload the app, they should only ever have to type their PIN once [the very first time they get the app]). Or if you have a better idea, I'd love to hear it. 

## Not included

Notes stats, biggest comeback stat, most popular day, longest workout streak, best 30 days, bounce-back time, summer comparison, goal rollercoaster chart, guess before the reveal, crown timeline, photo finish, milestones (built separately), holiday report, momentum, fresh starts, typical week, December energy, and your power day vs. the group's.
