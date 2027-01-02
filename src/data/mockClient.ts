import type {
  DataClient,
  DayLog,
  DayStatus,
  Goal,
  GoalChange,
  GoalHistoryEntry,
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
  WrappedNoteStatus,
} from './types';
import {
  deviceTimeZone,
  getBacklogMinDate,
  getDateRangeDescending,
  getYesterday,
  todayLocal,
} from '../lib/dates';
import { isLastTwoWeeksOfYear } from '../lib/goals';
import { addDays, getEffectiveRoutineStartDate, getPlannerWeekDates } from '../lib/plans';

function nowLocalIsoTimestamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  const ms = String(now.getMilliseconds()).padStart(3, '0');
  return `${y}-${mo}-${d}T${h}:${mi}:${s}.${ms}000`;
}

// Simple deterministic Linear Congruential Generator (LCG) pseudo-random function.
// Using a fixed seed guarantees identical fake data on every reload.
function createDeterministicRandom(seed: number) {
  let current = seed;
  return function (): number {
    current = (current * 9301 + 49297) % 233280;
    return current / 233280;
  };
}

const SAMPLE_NOTES_WORKOUT = ['run', 'lift', '5k run', 'yoga', 'walk', 'cycling', 'pilates', 'swim'];
const SAMPLE_NOTES_REST = ['rest day', 'sore', 'traveling', 'recovery'];

export const DEMO_DEFAULT_MEMBER_ID = 'm-jackie';

const FICTIONAL_MEMBER_NAMES: Record<string, string> = {
  'm-audrey': 'Alex',
  'm-gray': 'Sam',
  'm-jack': 'Jordan',
  'm-jackie': 'Taylor',
  'm-jan': 'Casey',
  'm-jeannie': 'Morgan',
  'm-joie': 'Riley',
};

export type DemoPreset = 'default' | 'high' | 'realistic';

export interface MockDataClientOptions {
  useFictionalNames?: boolean;
  preset?: DemoPreset;
}

export class MockDataClient implements DataClient {
  private passcode: string;
  private preset: DemoPreset;
  private members: Member[];
  // Key format: `${memberId}:${date}`
  private logs: Map<string, DayLog> = new Map();
  private sameDayLogKeys: Set<string> = new Set();
  private loggedLocalAtByKey: Map<string, string> = new Map();
  // Key format: `${memberId}:${year}`
  private memberGoals: Map<string, { goal: Goal; changeCount: number }> = new Map();
  private goalChanges: (GoalChange & { year: number })[] = [];
  private goalHistory: (GoalHistoryEntry & { year: number })[] = [];
  private memberPauses: MemberPause[] = [];
  private nextPauseId = 10;
  // Key format: `${memberId}:${date}`
  private plans: Map<string, Plan> = new Map();
  private planRoutines: PlanRoutine[] = [];
  private nextRoutineSeq = 1;

  constructor(passcode: string, options?: MockDataClientOptions) {
    this.passcode = passcode;
    this.preset = options?.preset ?? 'default';
    const tz = deviceTimeZone();

    // Seven members named as in supabase/seed.sql (optionally mapped to fictional names for public demos)
    const baseMembers: Member[] = [
      { id: 'm-audrey', name: 'Audrey', timeZone: tz },
      { id: 'm-gray', name: 'Gray', timeZone: tz },
      { id: 'm-jack', name: 'Jack', timeZone: tz },
      { id: 'm-jackie', name: 'Jackie', timeZone: tz },
      { id: 'm-jan', name: 'Jan', timeZone: tz },
      { id: 'm-jeannie', name: 'Jeannie', timeZone: tz },
      { id: 'm-joie', name: 'Joie', timeZone: tz },
    ];
    this.members = options?.useFictionalNames
      ? baseMembers.map((m) => ({
          ...m,
          name: FICTIONAL_MEMBER_NAMES[m.id] ?? m.name,
        }))
      : baseMembers;

    this.seedMockData();
  }

  private seedHistoryEntries(
    memberNameById: Map<string, string>,
    today: string,
    memberId: string,
    goalYear: number,
    entries: Array<{ date: string; goal: Goal }>,
    seedCurrentTarget = true
  ): void {
    const memberName = memberNameById.get(memberId) ?? memberId;
    const effectiveEntries =
      goalYear === 2026 ? entries : entries.filter((e) => e.date <= today);
    let prev: Goal | null = null;
    let changeCount = 0;
    for (const entry of effectiveEntries) {
      const changedAt = `${entry.date}T12:00:00.000Z`;
      this.goalHistory.push({
        memberId,
        oldGoal: prev,
        newGoal: { ...entry.goal },
        changedAt,
        effectiveDate: entry.date,
        year: goalYear,
      });
      if (prev !== null) {
        changeCount += 1;
        this.goalChanges.unshift({
          memberId,
          memberName,
          oldGoal: prev,
          newGoal: { ...entry.goal },
          changedAt,
          year: goalYear,
        });
      }
      prev = { ...entry.goal };
    }
    if (prev !== null && seedCurrentTarget) {
      this.memberGoals.set(`${memberId}:${goalYear}`, {
        goal: prev,
        changeCount,
      });
    }
  }

  private seedHighActivityPreset(
    today: string,
    currentYear: number,
    memberNameById: Map<string, string>
  ): void {
    const rand = createDeterministicRandom(73);
    const sameDayRates: Record<string, number> = {
      'm-jack': 0.88,
      'm-jackie': 0.72,
      'm-jeannie': 0.62,
      'm-audrey': 0.58,
      'm-gray': 0.52,
      'm-joie': 0.48,
      'm-jan': 0.42,
    };

    const yearsToSeed = currentYear > 2026 ? [2026, currentYear] : [currentYear];

    for (const seedYear of yearsToSeed) {
      const endDate = seedYear < currentYear ? `${seedYear}-12-31` : today;
      const yearDates = getDateRangeDescending(`${seedYear}-01-01`, endDate).reverse();

      for (const member of this.members) {
        const sameDayRate = sameDayRates[member.id] ?? 0.5;
        let weekendIdx = 0;
        let weekdayIdx = 0;

        for (let i = 0; i < yearDates.length; i++) {
          const date = yearDates[i];
          // Leave today unlogged for the default signed-in demo member so Today buttons stay ready
          if (date === today && member.id === DEMO_DEFAULT_MEMBER_ID) {
            continue;
          }

          let workedOut = false;
          if (member.id === 'm-jeannie') {
            workedOut = (i * 82 + 5) % 100 < 82;
          } else if (member.id === 'm-jack') {
            workedOut = (i * 77 + 11) % 100 < 77;
          } else if (member.id === 'm-gray') {
            workedOut = (i * 64 + 7) % 100 < 64;
          } else if (member.id === 'm-jackie') {
            workedOut = (i * 54 + 19) % 100 < 54;
          } else if (member.id === 'm-jan') {
            const month = parseInt(date.slice(5, 7), 10);
            workedOut =
              month <= 6 ? (i * 41 + 3) % 100 < 41 : (i * 55 + 9) % 100 < 55;
          } else if (member.id === 'm-joie') {
            const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
            if (dow === 0 || dow === 6) {
              workedOut = (weekendIdx * 85 + 1) % 100 < 85;
              weekendIdx += 1;
            } else {
              workedOut = (weekdayIdx * 26 + 3) % 100 < 26;
              weekdayIdx += 1;
            }
          } else {
            workedOut = (i * 39 + 13) % 100 < 39;
          }

          const noteRoll = rand();
          if (workedOut) {
            const note =
              noteRoll < 0.25
                ? SAMPLE_NOTES_WORKOUT[Math.floor(rand() * SAMPLE_NOTES_WORKOUT.length)]
                : null;
            this.logs.set(`${member.id}:${date}`, {
              date,
              status: 'worked_out',
              note,
            });
            if (rand() < sameDayRate) {
              this.sameDayLogKeys.add(`${member.id}:${date}`);
            }
          } else if (rand() < 0.65) {
            const note =
              noteRoll < 0.18
                ? SAMPLE_NOTES_REST[Math.floor(rand() * SAMPLE_NOTES_REST.length)]
                : null;
            this.logs.set(`${member.id}:${date}`, {
              date,
              status: 'no_workout',
              note,
            });
            if (rand() < sameDayRate) {
              this.sameDayLogKeys.add(`${member.id}:${date}`);
            }
          }
        }
      }
    }

    if (currentYear >= 2026) {
      this.seedHistoryEntries(memberNameById, today, 'm-jeannie', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 75 } },
      ]);
      this.seedHistoryEntries(memberNameById, today, 'm-jack', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 65 } },
        { date: '2026-05-01', goal: { type: 'percent', value: 75 } },
      ]);
      this.seedHistoryEntries(memberNameById, today, 'm-gray', 2026, [
        { date: '2026-01-01', goal: { type: 'days', value: 200 } },
      ]);
      this.seedHistoryEntries(memberNameById, today, 'm-jackie', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 40 } },
        { date: '2026-05-01', goal: { type: 'percent', value: 55 } },
        { date: '2026-09-01', goal: { type: 'percent', value: 50 } },
      ]);
      this.seedHistoryEntries(memberNameById, today, 'm-jan', 2026, [
        { date: '2026-01-01', goal: { type: 'days', value: 185 } },
      ]);
      this.seedHistoryEntries(memberNameById, today, 'm-joie', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 40 } },
      ]);
      this.seedHistoryEntries(memberNameById, today, 'm-audrey', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 40 } },
        { date: '2026-06-01', goal: { type: 'percent', value: 35 } },
      ]);

      if (currentYear > 2026) {
        this.wrappedNotes.set(
          'm-jackie:2026',
          'Keep showing up on busy weeks — future you will be stoked!'
        );
        this.seedHistoryEntries(memberNameById, today, 'm-jeannie', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'percent', value: 75 } },
        ]);
        this.seedHistoryEntries(memberNameById, today, 'm-jack', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'percent', value: 75 } },
        ]);
        this.seedHistoryEntries(memberNameById, today, 'm-gray', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'days', value: 210 } },
        ]);
        this.seedHistoryEntries(memberNameById, today, 'm-jan', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'days', value: 170 } },
        ]);
        this.seedHistoryEntries(memberNameById, today, 'm-joie', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'percent', value: 40 } },
        ]);
        this.seedHistoryEntries(memberNameById, today, 'm-audrey', currentYear, [
          { date: '2026-12-20', goal: { type: 'percent', value: 35 } },
        ]);
      }
    }
  }

  private seedRealisticPreset(
    today: string,
    currentYear: number,
    memberNameById: Map<string, string>
  ): void {
    const rand = createDeterministicRandom(2026);
    const sameDayRates: Record<string, number> = {
      'm-jack': 0.92, // Real-Time Regular
      'm-jeannie': 0.82,
      'm-jackie': 0.74,
      'm-joie': 0.64,
      'm-gray': 0.56,
      'm-jan': 0.52,
      'm-audrey': 0.34, // Weekend backlogger
    };

    const realisticPauses: Array<{
      id: number;
      memberId: string;
      startDate: string;
      endDate: string;
    }> = [
      { id: 1, memberId: 'm-jeannie', startDate: '2026-04-12', endDate: '2026-04-16' },
      { id: 2, memberId: 'm-jackie', startDate: '2026-07-18', endDate: '2026-07-25' },
      { id: 3, memberId: 'm-audrey', startDate: '2026-10-05', endDate: '2026-10-10' },
    ];
    if (currentYear >= 2026) {
      for (const p of realisticPauses) {
        if (p.startDate <= today) {
          this.memberPauses.push({
            id: p.id,
            memberId: p.memberId,
            year: 2026,
            startDate: p.startDate,
            endDate: p.endDate <= today ? p.endDate : today,
          });
        }
      }
    }

    const isPausedDate = (memberId: string, date: string): boolean =>
      realisticPauses.some(
        (p) => p.memberId === memberId && date >= p.startDate && date <= p.endDate
      );

    const yearsToSeed = currentYear > 2026 ? [2026, currentYear] : [currentYear];
    const morganPlans = ['upper body lift', '5k run', 'leg day', 'tempo run', 'full body', 'long run'];
    const taylorPlans = ['yoga', 'run+lift', 'pilates', 'strength', 'cycling', 'trail walk'];

    for (const seedYear of yearsToSeed) {
      const endDate = seedYear < currentYear ? `${seedYear}-12-31` : today;
      const yearDates = getDateRangeDescending(`${seedYear}-01-01`, endDate).reverse();

      for (const member of this.members) {
        const sameDayRate = sameDayRates[member.id] ?? 0.55;

        for (let i = 0; i < yearDates.length; i++) {
          const date = yearDates[i];
          if (date === today && member.id === DEMO_DEFAULT_MEMBER_ID) {
            continue;
          }
          if (seedYear === 2026 && isPausedDate(member.id, date)) {
            continue;
          }

          const dUtc = new Date(`${date}T00:00:00Z`);
          const dow = dUtc.getUTCDay(); // 0=Sun..6=Sat
          const month = parseInt(date.slice(5, 7), 10);
          const dayOfMonth = parseInt(date.slice(8, 10), 10);
          const weekIndex = Math.floor(i / 7);
          const r1 = rand();
          const r2 = rand();

          let workedOut = false;
          if (member.id === 'm-jeannie') {
            // Morgan (~82%): trains Mon-Sat heavily + ~28% Sundays -> streaks + high consistency
            workedOut = dow === 0 ? r1 < 0.28 : r1 < 0.91;
          } else if (member.id === 'm-jack') {
            // Jordan (~77%): strong Mon-Fri weekday grinder (90% weekdays, 45% weekends)
            workedOut = dow === 0 || dow === 6 ? r1 < 0.45 : r1 < 0.90;
          } else if (member.id === 'm-jackie') {
            // Taylor (~58%): Tue/Thu/Sat/Sun + ~half Wed/Fri, dips slightly in busy October
            const coreDay = dow === 2 || dow === 4 || dow === 6 || dow === 0;
            const octFactor = month === 10 ? 0.85 : 1;
            workedOut = (coreDay ? r1 < 0.82 : r1 < 0.30) && r2 < octFactor + 0.05;
          } else if (member.id === 'm-gray') {
            // Sam (~53%): busy stretches + two real comebacks in 2026 (Mar 10-23 & Aug 10-20)
            const inSpringBreak = seedYear === 2026 && date >= '2026-03-10' && date <= '2026-03-23';
            const inSummerBreak = seedYear === 2026 && date >= '2026-08-10' && date <= '2026-08-20';
            const inComebackPush =
              seedYear === 2026 &&
              ((date >= '2026-03-24' && date <= '2026-04-06') ||
                (date >= '2026-08-21' && date <= '2026-09-03'));
            if (inSpringBreak || inSummerBreak) {
              workedOut = false;
            } else if (inComebackPush) {
              workedOut = r1 < 0.82;
            } else {
              workedOut = weekIndex % 2 === 0 ? r1 < 0.72 : r1 < 0.42;
            }
          } else if (member.id === 'm-jan') {
            // Casey (~47%): quiet H1 (~31%), strong H2 ramp-up (~63%) -> Late Bloomer / On the Rise
            workedOut = month <= 6 ? r1 < 0.31 : r1 < 0.63;
          } else if (member.id === 'm-joie') {
            // Riley (~42%): Weekend Warrior (~88% Sat/Sun, ~24% Mon-Fri)
            workedOut = dow === 0 || dow === 6 ? r1 < 0.88 : r1 < 0.24;
          } else {
            // Alex (~39%): steady ~39%, often trains Sun/Wed on quieter slots
            const soloBiasDay = dow === 0 || dow === 3;
            workedOut = soloBiasDay ? r1 < 0.56 : r1 < 0.33;
          }

          const noteRoll = rand();
          if (workedOut) {
            const note =
              noteRoll < 0.28
                ? SAMPLE_NOTES_WORKOUT[Math.floor(rand() * SAMPLE_NOTES_WORKOUT.length)]
                : null;
            this.logs.set(`${member.id}:${date}`, {
              date,
              status: 'worked_out',
              note,
            });
            if (rand() < sameDayRate) {
              this.sameDayLogKeys.add(`${member.id}:${date}`);
            }
          } else if (rand() < 0.70) {
            const note =
              noteRoll < 0.20
                ? SAMPLE_NOTES_REST[Math.floor(rand() * SAMPLE_NOTES_REST.length)]
                : null;
            this.logs.set(`${member.id}:${date}`, {
              date,
              status: 'no_workout',
              note,
            });
            if (rand() < sameDayRate) {
              this.sameDayLogKeys.add(`${member.id}:${date}`);
            }
          }

          // Heavy planner #1 (Morgan): plans ~80% of Mon-Sat across the year with high follow-through
          if (seedYear === 2026 && member.id === 'm-jeannie') {
            if (dow !== 0 && (workedOut ? r2 < 0.88 : dayOfMonth % 7 === 0)) {
              this.plans.set(`${member.id}:${date}`, {
                memberId: member.id,
                date,
                text: morganPlans[(i + dow) % morganPlans.length],
                updatedAt: `${date}T08:00:00.000Z`,
              });
            }
          }

          // Heavy planner #2 (Taylor): plans Tue/Thu/Sat/Sun + half Wed (~175+ planned days) with realistic follow-through
          if (seedYear === 2026 && member.id === 'm-jackie') {
            const taylorPlannedDay =
              dow === 2 || dow === 4 || dow === 6 || dow === 0 || (dow === 3 && weekIndex % 2 === 0);
            if (taylorPlannedDay && (workedOut ? r2 < 0.86 : dayOfMonth % 5 === 0)) {
              this.plans.set(`${member.id}:${date}`, {
                memberId: member.id,
                date,
                text: taylorPlans[(i + month) % taylorPlans.length],
                updatedAt: `${date}T09:00:00.000Z`,
              });
            }
          }
        }
      }
    }

    const thisWeek = getPlannerWeekDates(today, 'this');
    const nextWeek = getPlannerWeekDates(today, 'next');
    const putPlan = (memberId: string, date: string, text: string) => {
      if (!this.plans.has(`${memberId}:${date}`)) {
        this.plans.set(`${memberId}:${date}`, {
          memberId,
          date,
          text,
          updatedAt: `${date}T12:00:00.000Z`,
        });
      }
    };
    thisWeek.forEach((d, idx) => {
      if (idx > 0) putPlan('m-jeannie', d.date, morganPlans[idx % morganPlans.length]);
      if (idx % 2 === 0) putPlan('m-jackie', d.date, taylorPlans[idx % taylorPlans.length]);
    });
    nextWeek.forEach((d, idx) => {
      if (idx > 0) putPlan('m-jeannie', d.date, morganPlans[(idx + 1) % morganPlans.length]);
      if (idx === 1 || idx === 3 || idx === 5) putPlan('m-jackie', d.date, taylorPlans[idx % taylorPlans.length]);
    });
    putPlan('m-audrey', thisWeek[2].date, 'pilates');
    putPlan('m-audrey', nextWeek[0].date, 'pilates');

    const routineStamp = `${today}T12:00:00.000Z`;
    this.planRoutines.push(
      {
        id: `r-demo-${this.nextRoutineSeq++}`,
        memberId: 'm-jeannie',
        text: 'morning run + lift',
        frequency: 'weekly',
        weekdays: [1, 3, 5],
        monthlyOrdinal: null,
        startDate: today,
        endDate: null,
        createdAt: routineStamp,
        updatedAt: routineStamp,
      },
      {
        id: `r-demo-${this.nextRoutineSeq++}`,
        memberId: 'm-jackie',
        text: 'run',
        frequency: 'weekly',
        weekdays: [2, 4],
        monthlyOrdinal: null,
        startDate: today,
        endDate: null,
        createdAt: routineStamp,
        updatedAt: routineStamp,
      },
      {
        id: `r-demo-${this.nextRoutineSeq++}`,
        memberId: 'm-jackie',
        text: 'long run',
        frequency: 'biweekly',
        weekdays: [6],
        monthlyOrdinal: null,
        startDate: today,
        endDate: null,
        createdAt: routineStamp,
        updatedAt: routineStamp,
      }
    );

    if (currentYear >= 2026) {
      this.seedHistoryEntries(memberNameById, today, 'm-jeannie', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 75 } },
        { date: '2026-06-01', goal: { type: 'percent', value: 80 } },
      ]);
      this.seedHistoryEntries(memberNameById, today, 'm-jack', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 65 } },
        { date: '2026-05-01', goal: { type: 'percent', value: 75 } },
      ]);
      this.seedHistoryEntries(memberNameById, today, 'm-jackie', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 45 } },
        { date: '2026-04-01', goal: { type: 'percent', value: 60 } },
        { date: '2026-07-15', goal: { type: 'percent', value: 55 } },
      ]);
      this.seedHistoryEntries(memberNameById, today, 'm-gray', 2026, [
        { date: '2026-01-01', goal: { type: 'days', value: 180 } },
      ]);
      this.seedHistoryEntries(memberNameById, today, 'm-jan', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 42 } },
      ]);
      this.seedHistoryEntries(memberNameById, today, 'm-joie', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 35 } },
      ]);
      this.seedHistoryEntries(memberNameById, today, 'm-audrey', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 40 } },
        { date: '2026-06-15', goal: { type: 'percent', value: 35 } },
      ]);

      if (currentYear > 2026) {
        this.wrappedNotes.set(
          'm-jackie:2026',
          'Proud of sticking to the planner all year — keep the streak rolling!'
        );
        this.seedHistoryEntries(memberNameById, today, 'm-jeannie', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'percent', value: 80 } },
        ]);
        this.seedHistoryEntries(memberNameById, today, 'm-jack', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'percent', value: 75 } },
        ]);
        this.seedHistoryEntries(memberNameById, today, 'm-jackie', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'percent', value: 55 } },
        ]);
        this.seedHistoryEntries(memberNameById, today, 'm-gray', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'days', value: 185 } },
        ]);
        this.seedHistoryEntries(memberNameById, today, 'm-jan', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'percent', value: 50 } },
        ]);
        this.seedHistoryEntries(memberNameById, today, 'm-joie', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'percent', value: 40 } },
        ]);
        this.seedHistoryEntries(memberNameById, today, 'm-audrey', currentYear, [
          { date: '2026-12-20', goal: { type: 'percent', value: 35 } },
        ]);
      }
    }
  }

  private seedMockData(): void {
    const today = todayLocal();
    const currentYear = parseInt(today.slice(0, 4), 10);
    const yearStart = `${currentYear}-01-01`;
    const memberNameById = new Map(this.members.map((m) => [m.id, m.name]));

    // Newest first list of all days in the current year up to today
    const allDaysSoFar = getDateRangeDescending(yearStart, today);

    if (this.preset === 'high') {
      this.seedHighActivityPreset(today, currentYear, memberNameById);
      this.seedPlannerData(today);
      return;
    }

    if (this.preset === 'realistic') {
      this.seedRealisticPreset(today, currentYear, memberNameById);
      return;
    }

    // Cover the most recent 60 days or since January 1, whichever is shorter
    const daysToSeed = allDaysSoFar.slice(0, 60);

    const rand = createDeterministicRandom(42);

    for (const member of this.members) {
      if (member.id === 'm-joie') {
        // No initial data entered yet for new-member demo persona
        continue;
      }
      if (member.id === 'm-jeannie') {
        // Always keep Jeannie's exact 222-workout 2026 history (Jan 1 - Nov 1),
        // and seed proportional workouts in currentYear when currentYear > 2026.
        const seedJeannieSpan = (spanStart: string, spanEnd: string, restTarget: number) => {
          const spanDays = getDateRangeDescending(spanStart, spanEnd).reverse();
          const restIndices = new Set<number>();
          if (restTarget > 0 && spanDays.length > 0) {
            for (let k = 0; k < restTarget; k++) {
              const idx = Math.min(
                Math.round((k + 0.5) * (spanDays.length / restTarget)),
                spanDays.length - 1
              );
              restIndices.add(idx);
            }
          }
          for (let i = 0; i < spanDays.length; i++) {
            const date = spanDays[i];
            const isRest = restIndices.has(i);
            this.logs.set(`${member.id}:${date}`, {
              date,
              status: isRest ? 'no_workout' : 'worked_out',
              note: null,
            });
            if (i % 5 < 2) {
              this.sameDayLogKeys.add(`${member.id}:${date}`);
            }
          }
        };

        if (currentYear >= 2026) {
          const end2026 =
            currentYear === 2026 && today < '2026-11-01' ? today : '2026-11-01';
          const count2026 = getDateRangeDescending('2026-01-01', end2026).length;
          const rest2026 = end2026 === '2026-11-01' ? 83 : Math.floor(count2026 * 0.27);
          seedJeannieSpan('2026-01-01', end2026, rest2026);
        }
        if (currentYear > 2026) {
          const curCount = getDateRangeDescending(yearStart, today).length;
          seedJeannieSpan(yearStart, today, Math.floor(curCount * 0.27));
        }
        continue;
      }
      const sameDayRate =
        member.id === 'm-jack'
          ? 0.85
          : member.id === 'm-jackie'
          ? 0.72
          : member.id === 'm-audrey'
          ? 0.62
          : member.id === 'm-gray'
          ? 0.55
          : 0.45;
      for (const date of daysToSeed) {
        const roll = rand();
        if (roll < 0.55) {
          // ~55% worked_out
          const noteRoll = rand();
          const note =
            noteRoll < 0.3
              ? SAMPLE_NOTES_WORKOUT[Math.floor(rand() * SAMPLE_NOTES_WORKOUT.length)]
              : null;
          this.logs.set(`${member.id}:${date}`, {
            date,
            status: 'worked_out',
            note,
          });
          if (rand() < sameDayRate) {
            this.sameDayLogKeys.add(`${member.id}:${date}`);
          }
        } else if (roll < 0.8) {
          // ~25% no_workout
          const noteRoll = rand();
          const note =
            noteRoll < 0.2
              ? SAMPLE_NOTES_REST[Math.floor(rand() * SAMPLE_NOTES_REST.length)]
              : null;
          this.logs.set(`${member.id}:${date}`, {
            date,
            status: 'no_workout',
            note,
          });
          if (rand() < sameDayRate) {
            this.sameDayLogKeys.add(`${member.id}:${date}`);
          }
        }
        // Remaining ~20% are left unlogged (no entry in the map)
      }
    }

    if (currentYear >= 2026) {
      // Seed full 2026 logs & goals so 2026 Wrapped and Jan 2027 transitions work cleanly in Demo mode
      const days2026 = getDateRangeDescending(
        '2026-01-01',
        currentYear === 2026 ? today : '2026-12-31'
      ).reverse();
      const daysToSeedSet = new Set(daysToSeed);
      const earlierDays2026 = days2026.filter((d) => !daysToSeedSet.has(d));

      if (currentYear > 2026) {
        // Populate 2026 workouts/rest for active members (leaving m-joie / Riley at 0 workouts)
        for (const member of this.members) {
          if (member.id === 'm-joie' || member.id === 'm-jeannie') continue;
          if (member.id === 'm-jackie' || member.id === 'm-audrey') continue;
          for (const date of earlierDays2026) {
            const roll = rand();
            if (roll < 0.52) {
              this.logs.set(`${member.id}:${date}`, {
                date,
                status: 'worked_out',
                note: null,
              });
            } else if (roll < 0.8) {
              this.logs.set(`${member.id}:${date}`, {
                date,
                status: 'no_workout',
                note: null,
              });
            }
          }
        }
        // Sample incoming note from 2026 for Taylor (m-jackie) to preview past-self note reveal
        this.wrappedNotes.set(
          'm-jackie:2026',
          'Keep showing up on busy weeks — future you will be stoked!'
        );
      }

      for (let i = 0; i < earlierDays2026.length; i++) {
        const date = earlierDays2026[i];
        // Jackie / Taylor: ~48% workout rate across earlier 2026 days
        this.logs.set(`m-jackie:${date}`, {
          date,
          status: i % 25 < 12 ? 'worked_out' : 'no_workout',
          note: null,
        });
        // Audrey / Alex: ~36% workout rate across earlier 2026 days
        this.logs.set(`m-audrey:${date}`, {
          date,
          status: i % 11 < 4 ? 'worked_out' : 'no_workout',
          note: null,
        });
      }

      const seedHistory = (
        memberId: string,
        goalYear: number,
        entries: Array<{ date: string; goal: Goal }>,
        seedCurrentTarget = true
      ) =>
        this.seedHistoryEntries(
          memberNameById,
          today,
          memberId,
          goalYear,
          entries,
          seedCurrentTarget
        );

      // Seed 2026 goals & history
      seedHistory('m-gray', 2026, [
        { date: '2026-01-01', goal: { type: 'days', value: 20 } },
      ]);
      seedHistory('m-jackie', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 40 } },
        { date: '2026-05-01', goal: { type: 'percent', value: 55 } },
        { date: '2026-09-01', goal: { type: 'percent', value: 50 } },
      ]);
      seedHistory('m-audrey', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 40 } },
        { date: '2026-06-01', goal: { type: 'percent', value: 32 } },
      ]);
      seedHistory('m-jack', 2026, [
        { date: '2026-01-01', goal: { type: 'percent', value: 60 } },
        { date: '2026-04-01', goal: { type: 'percent', value: 50 } },
      ]);
      seedHistory('m-jan', 2026, [
        { date: '2026-01-01', goal: { type: 'days', value: 120 } },
        { date: '2026-03-15', goal: { type: 'days', value: 150 } },
      ]);

      // In 2027+ demo simulations:
      // - Jackie (Taylor): Wrapped-eligible, NO 2027 goal yet (tests post-Wrapped GoalSetupScreen)
      // - Audrey (Alex): Wrapped-eligible, pre-set Dec 2026 goal for 2027 (tests EarlyGoalConfirmModal)
      // - Joie (Riley): 0 workouts in 2026, NO 2027 goal (tests non-Wrapped Jan 1 flow)
      if (currentYear >= 2027) {
        seedHistory(currentYear > 2026 ? 'm-gray' : 'm-gray', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'days', value: 150 } },
        ]);
        seedHistory('m-audrey', currentYear, [
          { date: '2026-12-20', goal: { type: 'percent', value: 35 } },
        ]);
        seedHistory('m-jack', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'percent', value: 50 } },
        ]);
        seedHistory('m-jan', currentYear, [
          { date: `${currentYear}-01-01`, goal: { type: 'days', value: 140 } },
        ]);
      }
      // Jeannie (Morgan) and Joie (Riley) intentionally start with no goal
    }

    // Seed varied rolling 7-day dot patterns ending on today's date
    const rollingDatesUpToToday = allDaysSoFar.slice(0, 7).reverse();

    // Gray: full 7-day streak of workouts
    for (const date of rollingDatesUpToToday) {
      this.logs.set(`m-gray:${date}`, { date, status: 'worked_out', note: null });
    }

    // Jan: empty 7 days so far (past days rest, today unlogged)
    for (const date of rollingDatesUpToToday) {
      if (date < today) {
        this.logs.set(`m-jan:${date}`, { date, status: 'no_workout', note: null });
      } else {
        this.logs.delete(`m-jan:${date}`);
      }
    }

    // Jackie: partial 7-day window (alternating worked_out/no_workout before today, today unlogged)
    for (let i = 0; i < rollingDatesUpToToday.length; i++) {
      const date = rollingDatesUpToToday[i];
      if (date < today) {
        this.logs.set(`m-jackie:${date}`, {
          date,
          status: i % 2 === 0 ? 'worked_out' : 'no_workout',
          note: null,
        });
      } else {
        this.logs.delete(`m-jackie:${date}`);
      }
    }

    // Audrey: paused day within the rolling 7-day window
    if (rollingDatesUpToToday.length > 0) {
      const pausedIndex = rollingDatesUpToToday.length >= 2 ? 1 : 0;
      const pausedDate = rollingDatesUpToToday[pausedIndex];
      for (let i = 0; i < rollingDatesUpToToday.length; i++) {
        const date = rollingDatesUpToToday[i];
        if (i === pausedIndex) {
          this.logs.delete(`m-audrey:${date}`);
        } else if (date < today) {
          this.logs.set(`m-audrey:${date}`, {
            date,
            status: i === 0 || i % 2 === 0 ? 'worked_out' : 'no_workout',
            note: null,
          });
        }
      }
      if (pausedDate < today) {
        this.memberPauses.push({
          id: 1,
          memberId: 'm-audrey',
          year: currentYear,
          startDate: pausedDate,
          endDate: pausedDate,
        });
      }
    }

    this.seedPlannerData(today);
  }

  private seedPlannerData(today: string): void {
    const prevWeek = getPlannerWeekDates(today, 'prev');
    const thisWeek = getPlannerWeekDates(today, 'this');
    const nextWeek = getPlannerWeekDates(today, 'next');
    const putPlan = (memberId: string, date: string, text: string) => {
      this.plans.set(`${memberId}:${date}`, {
        memberId,
        date,
        text,
        updatedAt: `${date}T12:00:00.000Z`,
      });
    };

    // Jackie: plans in last week (for Copy last week), this week including today, and partial next week
    putPlan('m-jackie', prevWeek[0].date, 'yoga');
    putPlan('m-jackie', prevWeek[1].date, 'run+lift');
    putPlan('m-jackie', prevWeek[3].date, 'pilates');
    putPlan('m-jackie', prevWeek[5].date, '5k run');
    putPlan('m-jackie', thisWeek[0].date, 'yoga');
    putPlan('m-jackie', thisWeek[2].date, 'strength');
    putPlan('m-jackie', today, 'run+lift');
    putPlan('m-jackie', nextWeek[1].date, 'cycling');

    // Gray: full week planned
    const grayPlans = ['5k run', 'upper body lift', 'cycling', 'core+mobility', 'tempo run', 'leg day', 'long run'];
    thisWeek.forEach((d, idx) => putPlan('m-gray', d.date, grayPlans[idx]));
    nextWeek.forEach((d, idx) => putPlan('m-gray', d.date, grayPlans[idx]));

    // Audrey, Jack, Jan, Jeannie: varied plans (Joie left empty to show "No plans yet")
    putPlan('m-audrey', thisWeek[0].date, 'pilates');
    putPlan('m-audrey', thisWeek[2].date, 'walk');
    putPlan('m-audrey', thisWeek[4].date, 'yoga');
    putPlan('m-audrey', nextWeek[0].date, 'pilates');
    putPlan('m-jack', thisWeek[1].date, 'lift');
    putPlan('m-jack', thisWeek[4].date, 'run');
    putPlan('m-jan', thisWeek[2].date, 'spin');
    putPlan('m-jan', thisWeek[5].date, 'swim');
    putPlan('m-jeannie', thisWeek[0].date, 'walk+stretch');
    putPlan('m-jeannie', thisWeek[3].date, 'walk+stretch');

    // Sample live routines starting from today onward (so past weeks remain historical)
    const addDemoRoutine = (
      memberId: string,
      text: string,
      frequency: 'weekly' | 'biweekly' | 'monthly',
      weekdays: number[],
      monthlyOrdinal: MonthlyOrdinal | null = null
    ) => {
      const id = `r-demo-${this.nextRoutineSeq++}`;
      const stamp = `${today}T12:00:00.000Z`;
      this.planRoutines.push({
        id,
        memberId,
        text,
        frequency,
        weekdays,
        monthlyOrdinal,
        startDate: today,
        endDate: null,
        isActive: true,
        isDeleted: false,
        createdAt: stamp,
        updatedAt: stamp,
      });
    };

    addDemoRoutine('m-jackie', 'run', 'weekly', [1, 3, 5]);
    addDemoRoutine('m-jackie', 'long run', 'biweekly', [6]);
    addDemoRoutine('m-jackie', 'trail hike', 'monthly', [6], 1);
    addDemoRoutine('m-audrey', 'pilates', 'weekly', [0, 4]);
  }

  private assertPasscode(): void {
    if (this.passcode !== 'test') {
      throw new Error('invalid passcode');
    }
  }

  async checkPasscode(passcode: string): Promise<boolean> {
    return passcode === 'test';
  }

  async listMembers(): Promise<Member[]> {
    this.assertPasscode();
    return [...this.members].sort((a, b) => a.name.localeCompare(b.name));
  }

  async setMemberTimeZone(memberId: string, timeZone: string): Promise<void> {
    this.assertPasscode();
    const member = this.members.find((m) => m.id === memberId);
    if (!member) {
      throw new Error('unknown member');
    }
    member.timeZone = timeZone;
  }

  async getGroupStats(year: number): Promise<GroupStatsRow[]> {
    this.assertPasscode();
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;

    const rows: GroupStatsRow[] = this.members.map((member) => {
      const memberToday = todayLocal();

      let workedOutBeforeToday = 0;
      for (const [key, log] of this.logs.entries()) {
        if (!key.startsWith(`${member.id}:`)) continue;
        if (
          log.status === 'worked_out' &&
          log.date >= yearStart &&
          log.date <= yearEnd &&
          log.date < memberToday
        ) {
          workedOutBeforeToday++;
        }
      }

      let todayStatus: DayStatus | null = null;
      if (memberToday >= yearStart && memberToday <= yearEnd) {
        const todayLog = this.logs.get(`${member.id}:${memberToday}`);
        if (todayLog) {
          todayStatus = todayLog.status;
        }
      }

      return {
        memberId: member.id,
        name: member.name,
        timeZone: member.timeZone,
        memberToday,
        workedOutBeforeToday,
        todayStatus,
      };
    });

    return rows.sort((a, b) => a.name.localeCompare(b.name));
  }

  async getMemberLogs(memberId: string, year: number): Promise<DayLog[]> {
    this.assertPasscode();
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;

    const logs: DayLog[] = [];
    for (const [key, log] of this.logs.entries()) {
      if (key.startsWith(`${memberId}:`)) {
        if (log.date >= yearStart && log.date <= yearEnd) {
          logs.push({ ...log });
        }
      }
    }

    return logs.sort((a, b) => a.date.localeCompare(b.date));
  }

  async setDayLog(
    memberId: string,
    date: string,
    status: DayStatus,
    note: string | null
  ): Promise<void> {
    this.assertPasscode();
    const memberToday = todayLocal();
    const minDate = getBacklogMinDate(memberToday);

    if (date > memberToday || date < minDate) {
      throw new Error('date out of allowed range');
    }

    const trimmedNote = note ? note.trim().slice(0, 200) : null;
    const key = `${memberId}:${date}`;
    const existingLog = this.logs.get(key);
    const isNoteOnlyEdit = existingLog !== undefined && existingLog.status === status;

    this.logs.set(key, {
      date,
      status,
      note: trimmedNote && trimmedNote.length > 0 ? trimmedNote : null,
    });
    if (!isNoteOnlyEdit) {
      if (date === memberToday) {
        this.sameDayLogKeys.add(key);
      } else {
        this.sameDayLogKeys.delete(key);
      }
      this.loggedLocalAtByKey.set(key, nowLocalIsoTimestamp());
    } else if (!this.loggedLocalAtByKey.has(key)) {
      this.loggedLocalAtByKey.set(key, nowLocalIsoTimestamp());
    }
  }

  async clearDayLog(memberId: string, date: string): Promise<void> {
    this.assertPasscode();
    const member = this.members.find((m) => m.id === memberId);
    if (!member) {
      throw new Error('unknown member');
    }
    const memberToday = todayLocal();
    const minDate = getBacklogMinDate(memberToday);
    if (date > memberToday || date < minDate) {
      throw new Error('date out of allowed range');
    }
    const key = `${memberId}:${date}`;
    this.logs.delete(key);
    this.sameDayLogKeys.delete(key);
    this.loggedLocalAtByKey.delete(key);
  }

  private pausedDates: Map<string, string | null> = new Map();
  private streakReminderEnabledMap: Map<string, boolean> = new Map();

  async savePushSubscription(): Promise<void> {
    this.assertPasscode();
  }

  async removePushSubscription(): Promise<void> {
    this.assertPasscode();
  }

  async getReminderSettings(memberId: string): Promise<ReminderSettings> {
    this.assertPasscode();
    return {
      pausedUntil: this.pausedDates.get(memberId) ?? null,
      streakReminderEnabled: this.streakReminderEnabledMap.get(memberId) ?? false,
    };
  }

  async setRemindersPausedUntil(memberId: string, date: string | null): Promise<void> {
    this.assertPasscode();
    this.pausedDates.set(memberId, date);
  }

  async setStreakReminderEnabled(memberId: string, enabled: boolean): Promise<void> {
    this.assertPasscode();
    this.streakReminderEnabledMap.set(memberId, enabled);
  }

  async getGoals(year: number): Promise<MemberGoal[]> {
    this.assertPasscode();
    const results: MemberGoal[] = [];
    for (const member of this.members) {
      const stored = this.memberGoals.get(`${member.id}:${year}`);
      if (stored) {
        results.push({
          memberId: member.id,
          goal: { ...stored.goal },
          changeCount: stored.changeCount,
        });
      }
    }
    return results;
  }

  async setGoal(memberId: string, year: number, goal: Goal): Promise<void> {
    this.assertPasscode();
    const member = this.members.find((m) => m.id === memberId);
    if (!member) {
      throw new Error('unknown member');
    }

    const memberToday = todayLocal();
    const currentYear = parseInt(memberToday.slice(0, 4), 10);
    if (
      year !== currentYear &&
      !(year === currentYear + 1 && isLastTwoWeeksOfYear(memberToday, currentYear))
    ) {
      throw new Error('goals can only be set for the current year');
    }

    const key = `${memberId}:${year}`;
    const existing = this.memberGoals.get(key);
    const nowIso = new Date().toISOString();

    if (existing) {
      const initialEntry = this.goalHistory.find(
        (h) => h.memberId === memberId && h.year === year && h.oldGoal === null
      );
      const isPreYearGoal =
        year > currentYear ||
        memberToday === `${year}-01-01` ||
        (initialEntry !== undefined && initialEntry.effectiveDate < `${year}-01-01`);

      if (isPreYearGoal) {
        if (
          year > currentYear &&
          existing.goal.type === goal.type &&
          existing.goal.value === goal.value
        ) {
          return;
        }
        existing.goal = { ...goal };
        const effectiveStartDate =
          year === currentYear && memberToday > `${year}-01-01`
            ? `${year}-01-01`
            : memberToday;
        const effectiveChangedAt =
          year === currentYear && memberToday > `${year}-01-01`
            ? `${year}-01-01T12:00:00.000Z`
            : nowIso;
        if (initialEntry) {
          initialEntry.newGoal = { ...goal };
          initialEntry.changedAt = effectiveChangedAt;
          initialEntry.effectiveDate = effectiveStartDate;
        } else {
          this.goalHistory.push({
            memberId,
            oldGoal: null,
            newGoal: { ...goal },
            changedAt: effectiveChangedAt,
            effectiveDate: effectiveStartDate,
            year,
          });
        }
        return;
      }

      if (existing.goal.type === goal.type && existing.goal.value === goal.value) {
        return;
      }
      const oldGoal = { ...existing.goal };
      existing.goal = { ...goal };
      existing.changeCount += 1;

      this.goalChanges.unshift({
        memberId,
        memberName: member.name,
        oldGoal,
        newGoal: { ...goal },
        changedAt: nowIso,
        year,
      });
      this.goalHistory.push({
        memberId,
        oldGoal,
        newGoal: { ...goal },
        changedAt: nowIso,
        effectiveDate: memberToday,
        year,
      });
    } else {
      this.memberGoals.set(key, {
        goal: { ...goal },
        changeCount: 0,
      });
      this.goalHistory.push({
        memberId,
        oldGoal: null,
        newGoal: { ...goal },
        changedAt: nowIso,
        effectiveDate: memberToday,
        year,
      });
    }
  }

  async getGoalChanges(year: number): Promise<GoalChange[]> {
    this.assertPasscode();
    return this.goalChanges
      .filter((c) => c.year === year)
      .slice(0, 100)
      .map(({ year: _y, ...rest }) => rest);
  }

  async getGroupWorkedOutDates(year: number): Promise<MemberWorkedOutDate[]> {
    this.assertPasscode();
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;
    const rows: MemberWorkedOutDate[] = [];
    for (const [key, log] of this.logs.entries()) {
      if (
        log.status === 'worked_out' &&
        log.date >= yearStart &&
        log.date <= yearEnd
      ) {
        const memberId = key.split(':')[0];
        rows.push({ memberId, logDate: log.date });
      }
    }
    return rows.sort((a, b) =>
      a.memberId !== b.memberId
        ? a.memberId.localeCompare(b.memberId)
        : a.logDate.localeCompare(b.logDate)
    );
  }

  async getGoalHistory(year: number): Promise<GoalHistoryEntry[]> {
    this.assertPasscode();
    return this.goalHistory
      .filter((entry) => entry.year === year)
      .map(({ year: _y, ...rest }) => ({
        ...rest,
        oldGoal: rest.oldGoal ? { ...rest.oldGoal } : null,
        newGoal: { ...rest.newGoal },
      }))
      .sort((a, b) =>
        a.memberId !== b.memberId
          ? a.memberId.localeCompare(b.memberId)
          : a.changedAt.localeCompare(b.changedAt)
      );
  }

  async getMemberPauses(year: number): Promise<MemberPause[]> {
    this.assertPasscode();
    const results = this.memberPauses.filter((p) => p.year === year);
    const todayYear = parseInt(todayLocal().slice(0, 4), 10);
    if (todayYear < year) {
      return results;
    }

    for (const member of this.members) {
      const hasCurrentActive = results.some(
        (p) => p.memberId === member.id && p.endDate === null
      );
      if (hasCurrentActive) continue;

      const carried = this.memberPauses
        .filter((p) => p.memberId === member.id && p.year < year && p.endDate === null)
        .sort((a, b) =>
          a.year !== b.year ? b.year - a.year : b.startDate.localeCompare(a.startDate)
        )[0];
      if (carried) {
        results.push({
          id: carried.id,
          memberId: member.id,
          year,
          startDate: `${year}-01-01`,
          endDate: null,
        });
      }
    }
    return results;
  }

  async setMemberPause(memberId: string, year: number, isPaused: boolean): Promise<void> {
    this.assertPasscode();
    const today = todayLocal();
    const activePause = this.memberPauses.find(
      (p) => p.memberId === memberId && p.year === year && p.endDate === null
    );
    const carriedPauses = this.memberPauses.filter(
      (p) => p.memberId === memberId && p.year < year && p.endDate === null
    );
    const carryMinYear =
      carriedPauses.length > 0
        ? Math.min(...carriedPauses.map((p) => p.year))
        : null;

    if (carryMinYear !== null) {
      for (const oldPause of carriedPauses) {
        const yearEnd = `${oldPause.year}-12-31`;
        oldPause.endDate = oldPause.startDate > yearEnd ? oldPause.startDate : yearEnd;
      }
      for (let fillYear = carryMinYear + 1; fillYear < year; fillYear++) {
        if (
          !this.memberPauses.some((p) => p.memberId === memberId && p.year === fillYear)
        ) {
          this.memberPauses.push({
            id: this.nextPauseId++,
            memberId,
            year: fillYear,
            startDate: `${fillYear}-01-01`,
            endDate: `${fillYear}-12-31`,
          });
        }
      }
    }

    if (isPaused) {
      if (!activePause) {
        this.memberPauses.push({
          id: this.nextPauseId++,
          memberId,
          year,
          startDate: carryMinYear !== null ? `${year}-01-01` : today,
          endDate: null,
        });
      }
    } else {
      if (activePause) {
        if (today > activePause.startDate) {
          activePause.endDate = getYesterday(today);
        } else {
          const idx = this.memberPauses.indexOf(activePause);
          if (idx !== -1) {
            this.memberPauses.splice(idx, 1);
          }
        }
      } else if (carryMinYear !== null && today > `${year}-01-01`) {
        this.memberPauses.push({
          id: this.nextPauseId++,
          memberId,
          year,
          startDate: `${year}-01-01`,
          endDate: getYesterday(today),
        });
      }
    }
  }

  async saveMemberPause(
    memberId: string,
    year: number,
    input: MemberPauseInput
  ): Promise<void> {
    this.assertPasscode();
    const today = todayLocal();
    const currentYear = parseInt(today.slice(0, 4), 10);
    if (year !== currentYear) {
      throw new Error('pauses can only be modified for the current year');
    }
    const yearStart = `${year}-01-01`;
    if (!input.startDate || input.startDate < yearStart || input.startDate > today) {
      throw new Error('start date must be between Jan 1 and today');
    }
    if (input.endDate !== null) {
      if (input.endDate < input.startDate) {
        throw new Error('end date cannot be before start date');
      }
      if (input.endDate > today) {
        throw new Error('end date cannot be in the future');
      }
    }

    const pauseId = input.id ?? null;
    const existing =
      pauseId !== null
        ? this.memberPauses.find((p) => p.id === pauseId && p.memberId === memberId)
        : undefined;
    if (pauseId !== null) {
      if (!existing) {
        throw new Error('pause not found');
      }
      if (existing.year !== year && !(existing.year < year && existing.endDate === null)) {
        throw new Error('pauses from past years cannot be modified');
      }
    }

    const carriedPauses = this.memberPauses.filter(
      (p) => p.memberId === memberId && p.year < year && p.endDate === null
    );
    const carryMinYear =
      carriedPauses.length > 0 ? Math.min(...carriedPauses.map((p) => p.year)) : null;
    if (carryMinYear !== null) {
      for (const oldPause of carriedPauses) {
        const yearEnd = `${oldPause.year}-12-31`;
        oldPause.endDate = oldPause.startDate > yearEnd ? oldPause.startDate : yearEnd;
      }
      for (let fillYear = carryMinYear + 1; fillYear < year; fillYear++) {
        if (!this.memberPauses.some((p) => p.memberId === memberId && p.year === fillYear)) {
          this.memberPauses.push({
            id: this.nextPauseId++,
            memberId,
            year: fillYear,
            startDate: `${fillYear}-01-01`,
            endDate: `${fillYear}-12-31`,
          });
        }
      }
    }

    if (input.endDate === null) {
      const otherActive = this.memberPauses.find(
        (p) =>
          p.memberId === memberId &&
          p.year === year &&
          p.endDate === null &&
          (pauseId === null || p.id !== pauseId)
      );
      if (otherActive) {
        throw new Error(
          'an active pause already exists; set an end date on the other active pause first'
        );
      }
    }

    if (existing && existing.year === year) {
      existing.startDate = input.startDate;
      existing.endDate = input.endDate;
    } else {
      this.memberPauses.push({
        id: this.nextPauseId++,
        memberId,
        year,
        startDate: input.startDate,
        endDate: input.endDate,
      });
    }
  }

  async deleteMemberPause(memberId: string, year: number, pauseId: number): Promise<void> {
    this.assertPasscode();
    const today = todayLocal();
    const currentYear = parseInt(today.slice(0, 4), 10);
    if (year !== currentYear) {
      throw new Error('pauses can only be modified for the current year');
    }
    const idx = this.memberPauses.findIndex(
      (p) => p.id === pauseId && p.memberId === memberId
    );
    if (idx === -1) return;
    const existing = this.memberPauses[idx];
    if (existing.year === year) {
      this.memberPauses.splice(idx, 1);
      return;
    }
    if (existing.year < year && existing.endDate === null) {
      const carriedPauses = this.memberPauses.filter(
        (p) => p.memberId === memberId && p.year < year && p.endDate === null
      );
      const carryMinYear =
        carriedPauses.length > 0 ? Math.min(...carriedPauses.map((p) => p.year)) : null;
      for (const oldPause of carriedPauses) {
        const yearEnd = `${oldPause.year}-12-31`;
        oldPause.endDate = oldPause.startDate > yearEnd ? oldPause.startDate : yearEnd;
      }
      if (carryMinYear !== null) {
        for (let fillYear = carryMinYear + 1; fillYear < year; fillYear++) {
          if (!this.memberPauses.some((p) => p.memberId === memberId && p.year === fillYear)) {
            this.memberPauses.push({
              id: this.nextPauseId++,
              memberId,
              year: fillYear,
              startDate: `${fillYear}-01-01`,
              endDate: `${fillYear}-12-31`,
            });
          }
        }
      }
      return;
    }
    throw new Error('pauses from past years cannot be modified');
  }

  async getPlans(startDate: string, endDate: string): Promise<Plan[]> {
    this.assertPasscode();
    const results: Plan[] = [];
    for (const plan of this.plans.values()) {
      if (plan.date >= startDate && plan.date <= endDate) {
        results.push({ ...plan });
      }
    }
    return results.sort((a, b) =>
      a.memberId !== b.memberId
        ? a.memberId.localeCompare(b.memberId)
        : a.date.localeCompare(b.date)
    );
  }

  async setPlan(
    memberId: string,
    date: string,
    text: string,
    isSkip = false
  ): Promise<void> {
    this.assertPasscode();
    const member = this.members.find((m) => m.id === memberId);
    if (!member) {
      throw new Error('unknown member');
    }
    const today = todayLocal();
    if (date < today) {
      throw new Error('past plans cannot be edited');
    }
    const key = `${memberId}:${date}`;
    if (isSkip) {
      this.plans.set(key, {
        memberId,
        date,
        text: '',
        isSkip: true,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    const cleaned = text.trim().slice(0, 200);
    if (cleaned.length === 0) {
      this.plans.delete(key);
    } else {
      this.plans.set(key, {
        memberId,
        date,
        text: cleaned,
        isSkip: false,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  async getPlanRoutines(): Promise<PlanRoutine[]> {
    this.assertPasscode();
    return [...this.planRoutines]
      .sort(
        (a, b) =>
          a.memberId.localeCompare(b.memberId) ||
          a.createdAt.localeCompare(b.createdAt) ||
          a.id.localeCompare(b.id)
      )
      .map((r) => ({
        ...r,
        weekdays: [...r.weekdays],
        cycleDays: r.cycleDays ? [...r.cycleDays] : null,
        anchorDate: r.anchorDate ?? null,
      }));
  }

  async upsertPlanRoutine(memberId: string, routine: PlanRoutineInput): Promise<string> {
    this.assertPasscode();
    const member = this.members.find((m) => m.id === memberId);
    if (!member) {
      throw new Error('unknown member');
    }
    const today = todayLocal();
    const cleanText = routine.text.trim().slice(0, 200);
    if (!cleanText) {
      throw new Error('routine text must be 1 to 200 characters');
    }
    const isCycle = routine.frequency === 'cycle';
    const cycleDays = isCycle
      ? (routine.cycleDays ?? []).map((item) => item.trim().slice(0, 200))
      : null;
    if (isCycle) {
      if (!cycleDays || cycleDays.length < 1 || cycleDays.length > 90) {
        throw new Error('cycle routine must contain 1 to 90 days');
      }
      if (!cycleDays.some((s) => s.length > 0)) {
        throw new Error('cycle routine must contain at least one planned workout');
      }
    }

    const weekdays = isCycle
      ? []
      : Array.from(new Set(routine.weekdays.filter((d) => d >= 0 && d <= 6))).sort(
          (a, b) => a - b
        );
    if (!isCycle && weekdays.length === 0) {
      throw new Error('select at least one weekday');
    }

    const startDate = getEffectiveRoutineStartDate(
      routine.startDate,
      today,
      routine.frequency
    );
    const nowIso = new Date().toISOString();

    if (routine.id) {
      const existing = this.planRoutines.find(
        (r) => r.id === routine.id && r.memberId === memberId
      );
      if (!existing) {
        throw new Error('routine not found');
      }
      if (existing.isDeleted || existing.isActive === false || (existing.endDate !== null && existing.endDate < today)) {
        throw new Error('archived routine cannot be edited');
      }
      const nextAnchor = isCycle
        ? (() => {
            const candidate = routine.anchorDate ?? existing.anchorDate ?? startDate;
            return candidate <= startDate ? candidate : startDate;
          })()
        : null;

      if (existing.startDate < today) {
        const cutoff = addDays(startDate, -1);
        existing.endDate =
          existing.endDate !== null && existing.endDate < cutoff ? existing.endDate : cutoff;
        existing.isActive = false;
        existing.isDeleted = true;
        existing.updatedAt = nowIso;

        const id = `r-mock-${this.nextRoutineSeq++}`;
        this.planRoutines.push({
          id,
          memberId,
          text: cleanText,
          frequency: routine.frequency,
          weekdays,
          monthlyOrdinal:
            routine.frequency === 'monthly' ? (routine.monthlyOrdinal ?? 1) : null,
          startDate,
          endDate: null,
          cycleDays,
          anchorDate: nextAnchor,
          isActive: true,
          isDeleted: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        return id;
      } else {
        existing.text = cleanText;
        existing.frequency = routine.frequency;
        existing.weekdays = weekdays;
        existing.monthlyOrdinal =
          routine.frequency === 'monthly' ? (routine.monthlyOrdinal ?? 1) : null;
        existing.startDate = startDate;
        existing.cycleDays = cycleDays;
        existing.anchorDate = nextAnchor;
        existing.isActive = true;
        existing.isDeleted = false;
        existing.updatedAt = nowIso;
        return existing.id;
      }
    }

    const anchorDate = isCycle
      ? routine.anchorDate && routine.anchorDate <= startDate
        ? routine.anchorDate
        : startDate
      : null;

    const id = `r-mock-${this.nextRoutineSeq++}`;
    this.planRoutines.push({
      id,
      memberId,
      text: cleanText,
      frequency: routine.frequency,
      weekdays,
      monthlyOrdinal:
        routine.frequency === 'monthly' ? (routine.monthlyOrdinal ?? 1) : null,
      startDate,
      endDate: null,
      cycleDays,
      anchorDate,
      isActive: true,
      isDeleted: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    return id;
  }

  async deletePlanRoutine(memberId: string, routineId: string): Promise<void> {
    this.assertPasscode();
    const today = todayLocal();
    const existing = this.planRoutines.find(
      (r) => r.id === routineId && r.memberId === memberId
    );
    if (!existing) return;

    if (existing.startDate < today) {
      const cutoff = addDays(today, -1);
      existing.endDate =
        existing.endDate !== null && existing.endDate < cutoff ? existing.endDate : cutoff;
      existing.isActive = false;
      existing.isDeleted = true;
      existing.updatedAt = new Date().toISOString();
      return;
    }

    this.planRoutines = this.planRoutines.filter(
      (r) => !(r.id === routineId && r.memberId === memberId)
    );
  }

  async setPlanRoutineActive(
    memberId: string,
    routineId: string,
    isActive: boolean
  ): Promise<void> {
    this.assertPasscode();
    const member = this.members.find((m) => m.id === memberId);
    if (!member) {
      throw new Error('unknown member');
    }
    const today = todayLocal();
    const existing = this.planRoutines.find(
      (r) => r.id === routineId && r.memberId === memberId && !r.isDeleted
    );
    if (!existing) {
      throw new Error('routine not found');
    }
    const nowIso = new Date().toISOString();

    if (!isActive) {
      if (existing.startDate < today) {
        const cutoff = addDays(today, -1);
        existing.endDate =
          existing.endDate !== null && existing.endDate < cutoff ? existing.endDate : cutoff;
      } else {
        existing.endDate = null;
      }
      existing.isActive = false;
      existing.updatedAt = nowIso;
      return;
    }

    const nextStart = getEffectiveRoutineStartDate(
      existing.startDate,
      today,
      existing.frequency
    );
    const nextAnchor =
      existing.frequency === 'cycle'
        ? (existing.cycleDays?.length ?? 0) % 7 === 0
          ? (() => {
              const candidate = existing.anchorDate ?? existing.startDate;
              return candidate <= nextStart ? candidate : nextStart;
            })()
          : nextStart
        : null;

    if (existing.endDate !== null && existing.startDate < today) {
      // Keep the prior historical range for Wrapped/History and hide it from the popup.
      existing.isActive = false;
      existing.isDeleted = true;
      existing.updatedAt = nowIso;

      this.planRoutines.push({
        id: `r-mock-${this.nextRoutineSeq++}`,
        memberId,
        text: existing.text,
        frequency: existing.frequency,
        weekdays: [...existing.weekdays],
        monthlyOrdinal: existing.monthlyOrdinal,
        startDate: nextStart,
        endDate: null,
        cycleDays: existing.cycleDays ? [...existing.cycleDays] : null,
        anchorDate: nextAnchor,
        isActive: true,
        isDeleted: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    } else {
      existing.startDate = nextStart;
      existing.anchorDate = nextAnchor;
      existing.endDate = null;
      existing.isActive = true;
      existing.updatedAt = nowIso;
    }
  }

  async replaceMemberRoutines(
    memberId: string,
    routines: PlanRoutineInput[],
    replaceExisting: boolean,
    redundantDates: string[] = []
  ): Promise<void> {
    this.assertPasscode();
    const today = todayLocal();
    if (replaceExisting) {
      let minStart: string | null = null;
      for (const r of routines) {
        const eff = getEffectiveRoutineStartDate(r.startDate, today, r.frequency);
        if (minStart === null || eff < minStart) {
          minStart = eff;
        }
      }
      const cutoff = addDays(minStart ?? today, -1);
      const nowIso = new Date().toISOString();
      for (const r of this.planRoutines) {
        if (
          r.memberId !== memberId ||
          r.isDeleted ||
          r.isActive === false ||
          (r.endDate !== null && r.endDate < today)
        ) {
          continue;
        }
        if (r.startDate > cutoff) {
          r.isActive = false;
          r.updatedAt = nowIso;
        } else if (r.endDate === null || r.endDate > cutoff) {
          r.endDate = cutoff;
          r.isActive = cutoff >= today;
          r.updatedAt = nowIso;
        }
      }
    }
    for (const r of routines) {
      await this.upsertPlanRoutine(memberId, { ...r, id: null });
    }
    for (const date of redundantDates) {
      if (date < today) continue;
      const existing = this.plans.get(`${memberId}:${date}`);
      if (existing && !existing.isSkip) {
        this.plans.delete(`${memberId}:${date}`);
      }
    }
  }

  private wrappedNotes: Map<string, string> = new Map();

  // 2026-12-20 or earlier date: show full year logs in 2026 when currentYear === 2027
  async getGroupYearLogs(year: number): Promise<GroupYearLogEntry[]> {
    this.assertPasscode();
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;
    const entries: GroupYearLogEntry[] = [];
    for (const [key, log] of this.logs.entries()) {
      const colonIdx = key.indexOf(':');
      if (colonIdx <= 0) continue;
      const memberId = key.slice(0, colonIdx);
      if (log.date >= yearStart && log.date <= yearEnd) {
        entries.push({
          memberId,
          logDate: log.date,
          status: log.status,
          loggedSameDay: this.sameDayLogKeys.has(key),
          loggedLocalAt: this.loggedLocalAtByKey.get(key) ?? null,
        });
      }
    }
    return entries.sort((a, b) =>
      a.memberId === b.memberId
        ? a.logDate.localeCompare(b.logDate)
        : a.memberId.localeCompare(b.memberId)
    );
  }

  async getWrappedNoteStatus(
    memberId: string,
    wrappedYear: number
  ): Promise<WrappedNoteStatus> {
    this.assertPasscode();
    const today = todayLocal();
    const canRevealIncoming = today >= `${wrappedYear + 1}-01-01`;
    const incomingNote = canRevealIncoming
      ? (this.wrappedNotes.get(`${memberId}:${wrappedYear}`) ?? null)
      : null;
    const hasNextYearNote = this.wrappedNotes.has(`${memberId}:${wrappedYear + 1}`);
    return { incomingNote, hasNextYearNote };
  }

  async setWrappedNote(
    memberId: string,
    targetWrappedYear: number,
    note: string | null
  ): Promise<void> {
    this.assertPasscode();
    const trimmed = note ? note.trim().slice(0, 500) : '';
    const key = `${memberId}:${targetWrappedYear}`;
    if (!trimmed) {
      this.wrappedNotes.delete(key);
      return;
    }
    this.wrappedNotes.set(key, trimmed);
  }
}
