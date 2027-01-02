import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  DataClient,
  DayLog,
  DayStatus,
  Goal,
  GoalChange,
  GoalHistoryEntry,
  GoalType,
  GroupStatsRow,
  GroupYearLogEntry,
  Member,
  MemberGoal,
  MemberPause,
  MemberPauseInput,
  MemberWorkedOutDate,
  MonthlyOrdinal,
  Plan,
  PlanRoutine,
  PlanRoutineInput,
  ReminderSettings,
  RoutineFrequency,
  WrappedNoteStatus,
} from './types';

interface MemberRow {
  id: string;
  name: string;
  time_zone: string;
}

interface GroupStatsDbRow {
  member_id: string;
  name: string;
  time_zone: string;
  member_today: string;
  worked_out_before_today: number;
  today_status: string | null;
}

interface MemberLogDbRow {
  log_date: string;
  status: string;
  note: string | null;
}

// Module-level singleton to avoid creating multiple GoTrueClient instances
let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

function getSupabaseClient(url: string, key: string): SupabaseClient {
  const cacheKey = `${url}:${key}`;
  if (cachedClient && cachedKey === cacheKey) {
    return cachedClient;
  }
  cachedClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  cachedKey = cacheKey;
  return cachedClient;
}

export class SupabaseDataClient implements DataClient {
  private client: SupabaseClient;
  private passcode: string;

  constructor(supabaseUrl: string, supabaseAnonKey: string, passcode: string) {
    this.passcode = passcode;
    // Auth is not used; sessions are disabled per SPEC section 6.3
    this.client = getSupabaseClient(supabaseUrl, supabaseAnonKey);
  }

  private async fetchAllRpcRows<T>(
    fnName: string,
    params: Record<string, unknown>,
    pageSize = 500
  ): Promise<T[]> {
    const allRows: T[] = [];
    let offset = 0;
    const maxPages = 50;
    for (let page = 0; page < maxPages; page += 1) {
      const { data, error } = await this.client
        .rpc(fnName, params)
        .range(offset, offset + pageSize - 1);
      if (error) {
        throw new Error(error.message);
      }
      const batch = (data as T[]) || [];
      allRows.push(...batch);
      if (batch.length < pageSize) {
        break;
      }
      offset += batch.length;
    }
    return allRows;
  }

  async checkPasscode(passcode: string): Promise<boolean> {
    const { data, error } = await this.client.rpc('check_passcode', {
      p_passcode: passcode,
    });
    if (error) {
      throw new Error(error.message);
    }
    return Boolean(data);
  }

  async listMembers(): Promise<Member[]> {
    const { data, error } = await this.client.rpc('list_members', {
      p_passcode: this.passcode,
    });
    if (error) {
      throw new Error(error.message);
    }
    return ((data as MemberRow[]) || []).map((row) => ({
      id: row.id,
      name: row.name,
      timeZone: row.time_zone,
    }));
  }

  async setMemberTimeZone(memberId: string, timeZone: string): Promise<void> {
    const { error } = await this.client.rpc('set_member_time_zone', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_time_zone: timeZone,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async getGroupStats(year: number): Promise<GroupStatsRow[]> {
    const { data, error } = await this.client.rpc('get_group_stats', {
      p_passcode: this.passcode,
      p_year: year,
    });
    if (error) {
      throw new Error(error.message);
    }
    return ((data as GroupStatsDbRow[]) || []).map((row) => ({
      memberId: row.member_id,
      name: row.name,
      timeZone: row.time_zone,
      memberToday: row.member_today,
      workedOutBeforeToday: Number(row.worked_out_before_today),
      todayStatus: (row.today_status as DayStatus) || null,
    }));
  }

  async getMemberLogs(memberId: string, year: number): Promise<DayLog[]> {
    const { data, error } = await this.client.rpc('get_member_logs', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_year: year,
    });
    if (error) {
      throw new Error(error.message);
    }
    return ((data as MemberLogDbRow[]) || []).map((row) => ({
      date: row.log_date,
      status: row.status as DayStatus,
      note: row.note,
    }));
  }

  async setDayLog(
    memberId: string,
    date: string,
    status: DayStatus,
    note: string | null
  ): Promise<void> {
    const trimmedNote = note ? note.trim().slice(0, 200) : null;
    const { error } = await this.client.rpc('set_day_log', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_log_date: date,
      p_status: status,
      p_note: trimmedNote && trimmedNote.length > 0 ? trimmedNote : null,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async clearDayLog(memberId: string, date: string): Promise<void> {
    const { error } = await this.client.rpc('clear_day_log', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_log_date: date,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async savePushSubscription(
    memberId: string,
    sub: { endpoint: string; p256dh: string; auth: string }
  ): Promise<void> {
    const { error } = await this.client.rpc('save_push_subscription', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_endpoint: sub.endpoint,
      p_p256dh_key: sub.p256dh,
      p_auth_key: sub.auth,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async removePushSubscription(endpoint: string): Promise<void> {
    const { error } = await this.client.rpc('remove_push_subscription', {
      p_passcode: this.passcode,
      p_endpoint: endpoint,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async getReminderSettings(memberId: string): Promise<ReminderSettings> {
    const { data, error } = await this.client.rpc('get_reminder_settings', {
      p_passcode: this.passcode,
      p_member_id: memberId,
    });
    if (error) {
      throw new Error(error.message);
    }
    const row =
      Array.isArray(data) && data.length > 0
        ? (data[0] as {
            paused_until: string | null;
            streak_reminder_enabled?: boolean | null;
          })
        : null;
    return {
      pausedUntil: row?.paused_until ?? null,
      streakReminderEnabled: row?.streak_reminder_enabled === true,
    };
  }

  async setRemindersPausedUntil(memberId: string, date: string | null): Promise<void> {
    const { error } = await this.client.rpc('set_reminders_paused_until', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_paused_until: date,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async setStreakReminderEnabled(memberId: string, enabled: boolean): Promise<void> {
    const { error } = await this.client.rpc('set_streak_reminder_enabled', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_enabled: enabled,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async getGoals(year: number): Promise<MemberGoal[]> {
    const { data, error } = await this.client.rpc('get_goals', {
      p_passcode: this.passcode,
      p_year: year,
    });
    if (error) {
      throw new Error(error.message);
    }
    interface GoalDbRow {
      member_id: string;
      goal_type: GoalType;
      goal_value: number;
      change_count: number;
    }
    return ((data as GoalDbRow[]) || []).map((row) => ({
      memberId: row.member_id,
      goal: {
        type: row.goal_type,
        value: Number(row.goal_value),
      },
      changeCount: Number(row.change_count),
    }));
  }

  async setGoal(memberId: string, year: number, goal: Goal): Promise<void> {
    const { error } = await this.client.rpc('set_goal', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_year: year,
      p_goal_type: goal.type,
      p_goal_value: goal.value,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async getGoalChanges(year: number): Promise<GoalChange[]> {
    const { data, error } = await this.client.rpc('get_goal_changes', {
      p_passcode: this.passcode,
      p_year: year,
      p_limit: 100,
    });
    if (error) {
      throw new Error(error.message);
    }
    interface GoalChangeDbRow {
      member_id: string;
      member_name: string;
      old_goal_type: GoalType;
      old_goal_value: number;
      new_goal_type: GoalType;
      new_goal_value: number;
      changed_at: string;
    }
    return ((data as GoalChangeDbRow[]) || []).map((row) => ({
      memberId: row.member_id,
      memberName: row.member_name,
      oldGoal: {
        type: row.old_goal_type,
        value: Number(row.old_goal_value),
      },
      newGoal: {
        type: row.new_goal_type,
        value: Number(row.new_goal_value),
      },
      changedAt: row.changed_at,
    }));
  }

  async getGroupWorkedOutDates(year: number): Promise<MemberWorkedOutDate[]> {
    interface WorkedOutDateDbRow {
      member_id: string;
      log_date: string;
    }
    const rows = await this.fetchAllRpcRows<WorkedOutDateDbRow>(
      'get_group_worked_out_dates',
      {
        p_passcode: this.passcode,
        p_year: year,
      }
    );
    return rows.map((row) => ({
      memberId: row.member_id,
      logDate: row.log_date,
    }));
  }

  async getGoalHistory(year: number): Promise<GoalHistoryEntry[]> {
    interface GoalHistoryDbRow {
      member_id: string;
      old_goal_type: GoalType | null;
      old_goal_value: number | null;
      new_goal_type: GoalType;
      new_goal_value: number;
      changed_at: string;
      effective_date: string;
    }
    const rows = await this.fetchAllRpcRows<GoalHistoryDbRow>('get_goal_history', {
      p_passcode: this.passcode,
      p_year: year,
    });
    return rows.map((row) => ({
      memberId: row.member_id,
      oldGoal:
        row.old_goal_type !== null && row.old_goal_value !== null
          ? { type: row.old_goal_type, value: Number(row.old_goal_value) }
          : null,
      newGoal: {
        type: row.new_goal_type,
        value: Number(row.new_goal_value),
      },
      changedAt: row.changed_at,
      effectiveDate: row.effective_date,
    }));
  }

  async getMemberPauses(year: number): Promise<MemberPause[]> {
    const { data, error } = await this.client.rpc('get_member_pauses', {
      p_passcode: this.passcode,
      p_year: year,
    });
    if (error) {
      const msg = error.message ?? '';
      // Graceful fallback only if pauses SQL migration hasn't been run yet
      if (
        error.code === '42883' ||
        error.code === 'PGRST202' ||
        /could not find the function|does not exist/i.test(msg)
      ) {
        return [];
      }
      throw new Error(msg);
    }
    interface MemberPauseDbRow {
      id: number;
      member_id: string;
      year: number;
      start_date: string;
      end_date: string | null;
    }
    return ((data as MemberPauseDbRow[]) || []).map((row) => ({
      id: Number(row.id),
      memberId: row.member_id,
      year: Number(row.year),
      startDate: row.start_date,
      endDate: row.end_date,
    }));
  }

  async setMemberPause(memberId: string, year: number, isPaused: boolean): Promise<void> {
    const { error } = await this.client.rpc('set_member_pause_state', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_year: year,
      p_is_paused: isPaused,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async saveMemberPause(
    memberId: string,
    year: number,
    input: MemberPauseInput
  ): Promise<void> {
    const { error } = await this.client.rpc('save_member_pause', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_year: year,
      p_start_date: input.startDate,
      p_end_date: input.endDate,
      p_pause_id: input.id ?? null,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async deleteMemberPause(memberId: string, year: number, pauseId: number): Promise<void> {
    const { error } = await this.client.rpc('delete_member_pause', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_year: year,
      p_pause_id: pauseId,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async getPlans(startDate: string, endDate: string): Promise<Plan[]> {
    interface PlanDbRow {
      member_id: string;
      plan_date: string;
      text: string;
      is_skip: boolean;
      updated_at: string;
    }
    const rows = await this.fetchAllRpcRows<PlanDbRow>('get_plans', {
      p_passcode: this.passcode,
      p_start_date: startDate,
      p_end_date: endDate,
    });
    return rows.map((row) => ({
      memberId: row.member_id,
      date: row.plan_date,
      text: row.text,
      isSkip: Boolean(row.is_skip),
      updatedAt: row.updated_at,
    }));
  }

  async setPlan(
    memberId: string,
    date: string,
    text: string,
    isSkip = false
  ): Promise<void> {
    const cleaned = isSkip ? '' : text.trim().slice(0, 200);
    const { error } = await this.client.rpc('set_plan', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_plan_date: date,
      p_text: cleaned,
      p_is_skip: isSkip,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async getPlanRoutines(): Promise<PlanRoutine[]> {
    interface RoutineDbRow {
      id: string;
      member_id: string;
      text: string;
      frequency: RoutineFrequency;
      weekdays: number[];
      monthly_ordinal: number | null;
      start_date: string;
      end_date: string | null;
      cycle_days?: string[] | null;
      anchor_date?: string | null;
      is_active?: boolean | null;
      is_deleted?: boolean | null;
      created_at: string;
      updated_at: string;
    }
    const rows = await this.fetchAllRpcRows<RoutineDbRow>('get_plan_routines', {
      p_passcode: this.passcode,
    });
    return rows.map((row) => ({
      id: row.id,
      memberId: row.member_id,
      text: row.text,
      frequency: row.frequency,
      weekdays: (row.weekdays || []).map(Number),
      monthlyOrdinal:
        row.monthly_ordinal === null ? null : (Number(row.monthly_ordinal) as MonthlyOrdinal),
      startDate: row.start_date,
      endDate: row.end_date ?? null,
      cycleDays: Array.isArray(row.cycle_days)
        ? row.cycle_days.map((item) => (typeof item === 'string' ? item : ''))
        : null,
      anchorDate: row.anchor_date ?? null,
      isActive: row.is_active ?? true,
      isDeleted: row.is_deleted ?? false,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  async upsertPlanRoutine(memberId: string, routine: PlanRoutineInput): Promise<string> {
    const isCycle = routine.frequency === 'cycle';
    const { data, error } = await this.client.rpc('upsert_plan_routine', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_routine_id: routine.id ?? null,
      p_text: routine.text.trim().slice(0, 200),
      p_frequency: routine.frequency,
      p_weekdays: isCycle ? [] : routine.weekdays,
      p_monthly_ordinal: routine.frequency === 'monthly' ? routine.monthlyOrdinal : null,
      p_start_date: routine.startDate,
      p_cycle_days: isCycle
        ? (routine.cycleDays ?? []).map((item) => item.trim().slice(0, 200))
        : null,
      p_anchor_date: isCycle ? (routine.anchorDate ?? routine.startDate) : null,
    });
    if (error) {
      throw new Error(error.message);
    }
    return String(data);
  }

  async deletePlanRoutine(memberId: string, routineId: string): Promise<void> {
    const { error } = await this.client.rpc('delete_plan_routine', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_routine_id: routineId,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async setPlanRoutineActive(
    memberId: string,
    routineId: string,
    isActive: boolean
  ): Promise<void> {
    const { error } = await this.client.rpc('set_plan_routine_active', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_routine_id: routineId,
      p_is_active: isActive,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async replaceMemberRoutines(
    memberId: string,
    routines: PlanRoutineInput[],
    replaceExisting: boolean,
    redundantDates: string[] = []
  ): Promise<void> {
    const payload = routines.map((r) => ({
      text: r.text.trim().slice(0, 200),
      frequency: r.frequency,
      weekdays: r.frequency === 'cycle' ? [] : r.weekdays,
      monthlyOrdinal: r.frequency === 'monthly' ? r.monthlyOrdinal : null,
      startDate: r.startDate,
      cycleDays:
        r.frequency === 'cycle'
          ? (r.cycleDays ?? []).map((item) => item.trim().slice(0, 200))
          : null,
      anchorDate: r.frequency === 'cycle' ? (r.anchorDate ?? r.startDate) : null,
    }));
    const { error } = await this.client.rpc('replace_member_routines', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_routines: payload,
      p_replace_existing: replaceExisting,
      p_redundant_dates: redundantDates,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async getGroupYearLogs(year: number): Promise<GroupYearLogEntry[]> {
    interface GroupYearLogDbRow {
      member_id: string;
      log_date: string;
      status: DayStatus;
      logged_same_day?: boolean;
      logged_local_at?: string | null;
    }
    const rows = await this.fetchAllRpcRows<GroupYearLogDbRow>(
      'get_group_year_logs',
      {
        p_passcode: this.passcode,
        p_year: year,
      }
    );
    return rows.map((row) => ({
      memberId: row.member_id,
      logDate: row.log_date,
      status: row.status,
      loggedSameDay: Boolean(row.logged_same_day),
      loggedLocalAt: row.logged_local_at ?? null,
    }));
  }

  async getWrappedNoteStatus(
    memberId: string,
    wrappedYear: number
  ): Promise<WrappedNoteStatus> {
    const { data, error } = await this.client.rpc('get_wrapped_note_status', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_wrapped_year: wrappedYear,
    });
    if (error) {
      throw new Error(error.message);
    }
    interface NoteStatusRow {
      incoming_note: string | null;
      has_next_year_note: boolean;
    }
    const row = Array.isArray(data)
      ? (data[0] as NoteStatusRow | undefined)
      : (data as NoteStatusRow | undefined);
    return {
      incomingNote: row?.incoming_note ?? null,
      hasNextYearNote: Boolean(row?.has_next_year_note),
    };
  }

  async setWrappedNote(
    memberId: string,
    targetWrappedYear: number,
    note: string | null
  ): Promise<void> {
    const trimmed = note ? note.trim().slice(0, 500) : null;
    const { error } = await this.client.rpc('set_wrapped_note', {
      p_passcode: this.passcode,
      p_member_id: memberId,
      p_target_wrapped_year: targetWrappedYear,
      p_note: trimmed && trimmed.length > 0 ? trimmed : null,
    });
    if (error) {
      throw new Error(error.message);
    }
  }
}
