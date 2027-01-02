import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSupabaseServerClient } from './_lib/supabase.js';
import { sendWebPush } from './_lib/push.js';
import { buildReminderMessage, buildStreakReminderMessage } from './_lib/message.js';
import {
  evaluateMorningStreakRisk,
  type GoalType,
  type StreakGoal,
  type StreakGoalHistoryEntry,
  type StreakPauseRange,
} from './_lib/streakRisk.js';

interface ReminderTargetRow {
  member_id: string;
  endpoint: string;
  p256dh_key: string;
  auth_key: string;
  logged_count: number;
  member_count: number;
}

interface StreakCandidateRow {
  member_id: string;
  member_name: string;
  local_today: string;
  endpoint: string;
  p256dh_key: string;
  auth_key: string;
}

interface StreakContextDbGoalRow {
  oldGoalType: GoalType | null;
  oldGoalValue: number | null;
  newGoalType: GoalType;
  newGoalValue: number;
  changedAt: string;
  effectiveDate: string;
}

interface StreakContextDbResponse {
  workedOutDates?: string[];
  goalHistory?: StreakContextDbGoalRow[];
  pauses?: StreakPauseRange[];
}

interface ReminderPlanRow {
  member_id: string;
  planned_text: string;
}

function toGoal(type: GoalType | null, value: number | null): StreakGoal | null {
  if (!type || value === null) return null;
  return { type, value: Number(value) };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return res.status(500).json({ error: 'Server misconfiguration: CRON_SECRET is missing.' });
  }

  // 1. Authorization header check
  const authHeader = req.headers.authorization;
  if (authHeader !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // 2. force query param
  const force = req.query.force === '1';

  const supabase = getSupabaseServerClient();

  // 3. Fetch evening reminder targets (~8pm local) and morning opt-in streak candidates (~8am local)
  const [targetsRes, streakCandidatesRes] = await Promise.all([
    supabase.rpc('get_reminder_targets', {
      p_secret: cronSecret,
      p_force: force,
    }),
    supabase.rpc('get_streak_reminder_candidates', {
      p_secret: cronSecret,
      p_force: force,
    }),
  ]);

  if (targetsRes.error) {
    return res.status(500).json({ error: targetsRes.error.message });
  }

  const targetList = (targetsRes.data || []) as ReminderTargetRow[];
  // Gracefully skip morning streak alerts if reminders.sql upgrade hasn't been applied yet
  const streakCandidateList =
    !streakCandidatesRes.error && Array.isArray(streakCandidatesRes.data)
      ? (streakCandidatesRes.data as StreakCandidateRow[])
      : [];

  // 3b. Evaluate which opted-in morning candidates will actually lose their streak if they rest today
  const memberRiskMap = new Map<string, { atRisk: boolean; currentStreakDays: number }>();
  if (streakCandidateList.length > 0) {
    const uniqueMemberDates = new Map<string, string>();
    for (const row of streakCandidateList) {
      if (!uniqueMemberDates.has(row.member_id)) {
        uniqueMemberDates.set(row.member_id, row.local_today);
      }
    }

    await Promise.all(
      Array.from(uniqueMemberDates.entries()).map(async ([memberId, localToday]) => {
        const year = parseInt(localToday.slice(0, 4), 10);
        const { data: ctxData, error: ctxError } = await supabase.rpc(
          'get_member_streak_context',
          {
            p_secret: cronSecret,
            p_member_id: memberId,
            p_year: year,
          }
        );
        if (ctxError || !ctxData || typeof ctxData !== 'object') {
          return;
        }
        const rawCtx = ctxData as StreakContextDbResponse;
        const goalHistory: StreakGoalHistoryEntry[] = (rawCtx.goalHistory ?? []).map((g) => ({
          oldGoal: toGoal(g.oldGoalType, g.oldGoalValue),
          newGoal: { type: g.newGoalType, value: Number(g.newGoalValue) },
          changedAt: g.changedAt,
          effectiveDate: g.effectiveDate,
        }));
        const risk = evaluateMorningStreakRisk({
          memberToday: localToday,
          workedOutDates: rawCtx.workedOutDates ?? [],
          goalHistory,
          pauses: rawCtx.pauses ?? [],
        });
        memberRiskMap.set(memberId, risk);
      })
    );
  }

  const streakTargets = streakCandidateList.filter(
    (row) => memberRiskMap.get(row.member_id)?.atRisk === true
  );

  // 3c. Fetch today's plans per member (gracefully skipped if plans SQL not yet run)
  const plannedByMember = new Map<string, string>();
  if (targetList.length > 0 || streakTargets.length > 0) {
    const { data: plannedRows, error: plannedError } = await supabase.rpc(
      'get_reminder_planned_texts',
      { p_secret: cronSecret }
    );
    if (!plannedError && Array.isArray(plannedRows)) {
      for (const p of plannedRows as ReminderPlanRow[]) {
        plannedByMember.set(p.member_id, p.planned_text);
      }
    }
  }

  // 4 & 5. Build messages and send in parallel
  const eveningTasks = targetList.map(async (row) => {
    const message = buildReminderMessage(
      row.logged_count,
      row.member_count,
      plannedByMember.get(row.member_id)
    );
    const payload = {
      title: message.title,
      body: message.body,
      tag: 'daily-reminder',
    };
    const result = await sendWebPush(row, payload, 3600);
    return {
      kind: 'evening' as const,
      memberId: row.member_id,
      ...result,
    };
  });

  const streakTasks = streakTargets.map(async (row) => {
    const risk = memberRiskMap.get(row.member_id)!;
    const message = buildStreakReminderMessage(
      risk.currentStreakDays,
      plannedByMember.get(row.member_id)
    );
    const payload = {
      title: message.title,
      body: message.body,
      tag: 'streak-reminder',
    };
    const result = await sendWebPush(row, payload, 3600);
    return {
      kind: 'streak' as const,
      memberId: row.member_id,
      ...result,
    };
  });

  const results = await Promise.allSettled([...eveningTasks, ...streakTasks]);

  let sent = 0;
  let failed = 0;
  let streakSent = 0;
  const sentMemberIds: string[] = [];
  const sentStreakMemberIds: string[] = [];
  const goneEndpoints: string[] = [];

  for (const item of results) {
    if (item.status === 'fulfilled') {
      const val = item.value;
      if (val.status === 'sent') {
        if (val.kind === 'evening') {
          sent++;
          sentMemberIds.push(val.memberId);
        } else {
          streakSent++;
          sentStreakMemberIds.push(val.memberId);
        }
      } else if (val.status === 'gone') {
        failed++;
        goneEndpoints.push(val.endpoint);
      } else {
        failed++;
      }
    } else {
      failed++;
    }
  }

  // 6. Unless force is true, mark members as reminded in their respective buckets
  if (!force) {
    const uniqueMemberIds = Array.from(new Set(sentMemberIds));
    if (uniqueMemberIds.length > 0) {
      const { error: markError } = await supabase.rpc('mark_reminded', {
        p_secret: cronSecret,
        p_member_ids: uniqueMemberIds,
      });
      if (markError) {
        return res.status(500).json({
          error: `Failed to record reminded state: ${markError.message}`,
          targeted: targetList.length,
          sent,
          failed,
          removed: goneEndpoints.length,
          streakTargeted: streakTargets.length,
          streakSent,
        });
      }
    }

    const uniqueStreakMemberIds = Array.from(new Set(sentStreakMemberIds));
    if (uniqueStreakMemberIds.length > 0) {
      const { error: markStreakError } = await supabase.rpc('mark_streak_reminded', {
        p_secret: cronSecret,
        p_member_ids: uniqueStreakMemberIds,
      });
      if (markStreakError) {
        console.error('Failed to record streak reminded state:', markStreakError.message);
      }
    }
  }

  // 7. Call delete_dead_subscriptions for gone endpoints
  if (goneEndpoints.length > 0) {
    const { error: deleteError } = await supabase.rpc('delete_dead_subscriptions', {
      p_secret: cronSecret,
      p_endpoints: goneEndpoints,
    });
    if (deleteError) {
      console.error('Failed to delete dead push subscriptions:', deleteError.message);
    }
  }

  // 8. Respond with JSON counts only
  return res.status(200).json({
    targeted: targetList.length,
    sent,
    failed,
    removed: goneEndpoints.length,
    streakTargeted: streakTargets.length,
    streakSent,
  });
}
