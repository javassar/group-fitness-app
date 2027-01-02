// Data types and interfaces matching SPEC section 6.1

export type DayStatus = 'worked_out' | 'no_workout';

export interface Member {
  id: string;
  name: string;
  timeZone: string;
}

export interface DayLog {
  date: string; // YYYY-MM-DD
  status: DayStatus;
  note: string | null;
}

export interface GroupStatsRow {
  memberId: string;
  name: string;
  timeZone: string;
  memberToday: string; // member's local date, YYYY-MM-DD
  workedOutBeforeToday: number; // worked_out days in the year before memberToday
  todayStatus: DayStatus | null; // null if today is unlogged or memberToday is outside the year
}

export type GoalType = 'days' | 'percent';
export interface Goal { type: GoalType; value: number }
export interface MemberGoal { memberId: string; goal: Goal; changeCount: number }
export interface GoalChange {
  memberId: string;
  memberName: string;
  oldGoal: Goal;
  newGoal: Goal;
  changedAt: string; // ISO timestamp
}

export interface MemberWorkedOutDate {
  memberId: string;
  logDate: string; // YYYY-MM-DD
}

export interface GroupYearLogEntry {
  memberId: string;
  logDate: string; // YYYY-MM-DD
  status: DayStatus;
  loggedSameDay?: boolean;
  loggedLocalAt?: string | null; // YYYY-MM-DDTHH:MM:SS(.SSSSSS) in member local time
}

export interface WrappedNoteStatus {
  incomingNote: string | null;
  hasNextYearNote: boolean;
}

export interface GoalHistoryEntry {
  memberId: string;
  oldGoal: Goal | null;
  newGoal: Goal;
  changedAt: string; // ISO timestamp
  effectiveDate: string; // YYYY-MM-DD in member's local time zone
}

export interface MemberPause {
  id?: number;
  memberId: string;
  year: number;
  startDate: string; // YYYY-MM-DD
  endDate: string | null; // null if currently active
}

export interface MemberPauseInput {
  id?: number | null;
  startDate: string; // YYYY-MM-DD
  endDate: string | null;
}

export interface Plan {
  memberId: string;
  date: string; // YYYY-MM-DD
  text: string;
  isSkip?: boolean;
  updatedAt: string; // ISO timestamp
}

export type RoutineFrequency = 'weekly' | 'biweekly' | 'monthly' | 'cycle';

export type MonthlyOrdinal = 1 | 2 | 3 | 4 | -1;

export interface PlanRoutine {
  id: string;
  memberId: string;
  text: string;
  frequency: RoutineFrequency;
  weekdays: number[]; // 0 (Sun) .. 6 (Sat)
  monthlyOrdinal: MonthlyOrdinal | null;
  startDate: string; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD inclusive cutoff when ended after startDate
  cycleDays?: string[] | null; // Ordered slot texts ('' = planned rest) when frequency === 'cycle'
  anchorDate?: string | null; // YYYY-MM-DD Day-0 anchor for cycle modulo (<= startDate)
  isActive?: boolean; // false when explicitly terminated / turned off
  isDeleted?: boolean; // true when permanently removed or superseded by edit/reactivation
  createdAt: string;
  updatedAt: string;
}

export interface PlanRoutineInput {
  id?: string | null;
  text: string;
  frequency: RoutineFrequency;
  weekdays: number[];
  monthlyOrdinal: MonthlyOrdinal | null;
  startDate: string; // YYYY-MM-DD
  cycleDays?: string[] | null;
  anchorDate?: string | null;
}

export interface ReminderSettings {
  pausedUntil: string | null;
  streakReminderEnabled: boolean;
}

export interface DataClient {
  checkPasscode(passcode: string): Promise<boolean>;
  listMembers(): Promise<Member[]>;
  setMemberTimeZone(memberId: string, timeZone: string): Promise<void>;
  getGroupStats(year: number): Promise<GroupStatsRow[]>;
  getMemberLogs(memberId: string, year: number): Promise<DayLog[]>;
  setDayLog(memberId: string, date: string, status: DayStatus, note: string | null): Promise<void>;
  clearDayLog(memberId: string, date: string): Promise<void>;
  savePushSubscription(memberId: string, sub: { endpoint: string; p256dh: string; auth: string }): Promise<void>;
  removePushSubscription(endpoint: string): Promise<void>;
  getReminderSettings(memberId: string): Promise<ReminderSettings>;
  setRemindersPausedUntil(memberId: string, date: string | null): Promise<void>;
  setStreakReminderEnabled(memberId: string, enabled: boolean): Promise<void>;
  getGoals(year: number): Promise<MemberGoal[]>;
  setGoal(memberId: string, year: number, goal: Goal): Promise<void>;
  getGoalChanges(year: number): Promise<GoalChange[]>;
  getGroupWorkedOutDates(year: number): Promise<MemberWorkedOutDate[]>;
  getGoalHistory(year: number): Promise<GoalHistoryEntry[]>;
  getMemberPauses(year: number): Promise<MemberPause[]>;
  setMemberPause(memberId: string, year: number, isPaused: boolean): Promise<void>;
  saveMemberPause(memberId: string, year: number, input: MemberPauseInput): Promise<void>;
  deleteMemberPause(memberId: string, year: number, pauseId: number): Promise<void>;
  getPlans(startDate: string, endDate: string): Promise<Plan[]>;
  setPlan(memberId: string, date: string, text: string, isSkip?: boolean): Promise<void>;
  getPlanRoutines(): Promise<PlanRoutine[]>;
  upsertPlanRoutine(memberId: string, routine: PlanRoutineInput): Promise<string>;
  deletePlanRoutine(memberId: string, routineId: string): Promise<void>;
  setPlanRoutineActive(memberId: string, routineId: string, isActive: boolean): Promise<void>;
  replaceMemberRoutines(
    memberId: string,
    routines: PlanRoutineInput[],
    replaceExisting: boolean,
    redundantDates?: string[]
  ): Promise<void>;
  getGroupYearLogs(year: number): Promise<GroupYearLogEntry[]>;
  getWrappedNoteStatus(memberId: string, wrappedYear: number): Promise<WrappedNoteStatus>;
  setWrappedNote(memberId: string, targetWrappedYear: number, note: string | null): Promise<void>;
}
