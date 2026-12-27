import { describe, expect, it } from 'vitest';
import type { GroupYearLogEntry, Member } from '../data/types';
import {
  applySheet2026PreviewGoals,
  applySheet2026PreviewLogs,
  applySheet2026PreviewPauses,
  parseSheet2026CsvLogs,
  SHEET_2026_PREVIEW_CUTOFF_DATE,
} from './sheet2026Preview';
import { computeYearWrapped } from './wrapped';

const MEMBERS: Member[] = [
  { id: 'm-jan', name: 'Jan', timeZone: 'America/Phoenix' },
  { id: 'm-jack', name: 'Jack', timeZone: 'America/Phoenix' },
  { id: 'm-audrey', name: 'Audrey', timeZone: 'America/Phoenix' },
  { id: 'm-gray', name: 'Gray', timeZone: 'America/Phoenix' },
  { id: 'm-jackie', name: 'Jackie', timeZone: 'America/Phoenix' },
  { id: 'm-jeannie', name: 'Jeannie', timeZone: 'America/Phoenix' },
  { id: 'm-joie', name: 'Joie', timeZone: 'America/Phoenix' },
];

describe('2026 Google Sheet Dec 26 preview overlay', () => {
  it('parses Jack, Audrey, Jan, and Gray through Dec 26 with exact counts and ignores Dec 27-31 and Joie', async () => {
    const { default: csvRaw } = await import('../../2026_Fit_Tracker_Dec26.csv?raw');
    const parsed = parseSheet2026CsvLogs(csvRaw, MEMBERS, SHEET_2026_PREVIEW_CUTOFF_DATE);

    expect(parsed.some((e) => e.logDate > '2026-12-26')).toBe(false);
    expect(parsed.some((e) => e.memberId === 'm-joie')).toBe(false);
    expect(parsed.every((e) => e.loggedSameDay === false)).toBe(true);

    const workoutCounts = new Map<string, number>();
    for (const entry of parsed) {
      if (entry.status === 'worked_out') {
        workoutCounts.set(entry.memberId, (workoutCounts.get(entry.memberId) ?? 0) + 1);
      }
    }

    expect(workoutCounts.get('m-jack')).toBe(162);
    expect(workoutCounts.get('m-audrey')).toBe(147);
    expect(workoutCounts.get('m-jan')).toBe(229);
    expect(workoutCounts.get('m-gray')).toBe(301);
  });

  it('keeps Jackie and Jeannie live logs, replaces sheet members, drops Joie, and never alters 2027+', () => {
    const liveLogs: GroupYearLogEntry[] = [
      { memberId: 'm-jackie', logDate: '2026-01-05', status: 'worked_out', loggedSameDay: true },
      { memberId: 'm-jeannie', logDate: '2026-01-05', status: 'worked_out', loggedSameDay: true },
      { memberId: 'm-joie', logDate: '2026-11-20', status: 'worked_out', loggedSameDay: true },
      { memberId: 'm-jack', logDate: '2026-12-26', status: 'worked_out', loggedSameDay: true },
    ];

    const overlaid = applySheet2026PreviewLogs({
      year: 2026,
      members: MEMBERS,
      liveLogs,
    });

    expect(
      overlaid.filter((l) => l.memberId === 'm-jackie' || l.memberId === 'm-jeannie')
    ).toEqual([
      { memberId: 'm-jackie', logDate: '2026-01-05', status: 'worked_out', loggedSameDay: true },
      { memberId: 'm-jeannie', logDate: '2026-01-05', status: 'worked_out', loggedSameDay: true },
    ]);
    expect(overlaid.some((l) => l.memberId === 'm-joie')).toBe(false);
    expect(
      overlaid.find((l) => l.memberId === 'm-jack' && l.logDate === '2026-12-26')
    ).toEqual({
      memberId: 'm-jack',
      logDate: '2026-12-26',
      status: 'no_workout',
      loggedSameDay: false,
    });

    // Strictly 2026-only: 2027 passes live logs straight through untouched.
    expect(
      applySheet2026PreviewLogs({
        year: 2027,
        members: MEMBERS,
        liveLogs,
      })
    ).toEqual(liveLogs);

    const wrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm-jackie',
      members: MEMBERS,
      yearLogs: overlaid,
      memberGoals: [],
      goalHistory: [],
      memberPauses: [],
      referenceDate: SHEET_2026_PREVIEW_CUTOFF_DATE,
    });
    expect(wrapped?.diagnostics).toHaveLength(6);
    expect(wrapped?.soloEntries.some((s) => s.memberId === 'm-joie')).toBe(false);
  });

  it('treats Jan 1 - Feb 1 as a pause for sheet members and sets Audrey 40%, Gray 75%, Jan 70%, Jack none', () => {
    const logs = applySheet2026PreviewLogs({
      year: 2026,
      members: MEMBERS,
      liveLogs: [
        { memberId: 'm-jackie', logDate: '2026-01-05', status: 'worked_out', loggedSameDay: true },
        { memberId: 'm-jeannie', logDate: '2026-01-05', status: 'worked_out', loggedSameDay: true },
      ],
    });
    const pauses = applySheet2026PreviewPauses({
      year: 2026,
      members: MEMBERS,
      livePauses: [],
    });
    const { goals, goalHistory } = applySheet2026PreviewGoals({
      year: 2026,
      members: MEMBERS,
      liveGoals: [
        { memberId: 'm-jackie', goal: { type: 'percent', value: 50 }, changeCount: 0 },
        { memberId: 'm-jack', goal: { type: 'percent', value: 50 }, changeCount: 0 },
      ],
      liveGoalHistory: [],
    });

    const janWrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm-jan',
      members: MEMBERS,
      yearLogs: logs,
      memberGoals: goals,
      goalHistory,
      memberPauses: pauses,
      referenceDate: SHEET_2026_PREVIEW_CUTOFF_DATE,
    });
    expect(janWrapped?.nonPausedDays).toBe(328);
    expect(janWrapped?.workoutPercent).toBe(70);
    expect(janWrapped?.goalSummary?.longestOnTrackRun).toBe(82);

    const grayWrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm-gray',
      members: MEMBERS,
      yearLogs: logs,
      memberGoals: goals,
      goalHistory,
      memberPauses: pauses,
      referenceDate: SHEET_2026_PREVIEW_CUTOFF_DATE,
    });
    expect(grayWrapped?.nonPausedDays).toBe(328);
    expect(grayWrapped?.workoutPercent).toBe(92);
    expect(grayWrapped?.goalSummary?.longestOnTrackRun).toBe(328);
    expect(grayWrapped?.goalSummary?.isFullYearOnTrackStreak).toBe(true);

    const audreyWrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm-audrey',
      members: MEMBERS,
      yearLogs: logs,
      memberGoals: goals,
      goalHistory,
      memberPauses: pauses,
      referenceDate: SHEET_2026_PREVIEW_CUTOFF_DATE,
    });
    expect(audreyWrapped?.nonPausedDays).toBe(328);
    expect(audreyWrapped?.workoutPercent).toBe(45);
    expect(audreyWrapped?.goalSummary?.longestOnTrackRun).toBe(328);
    expect(audreyWrapped?.goalSummary?.isFullYearOnTrackStreak).toBe(true);

    const jackWrapped = computeYearWrapped({
      year: 2026,
      signedInMemberId: 'm-jack',
      members: MEMBERS,
      yearLogs: logs,
      memberGoals: goals,
      goalHistory,
      memberPauses: pauses,
      referenceDate: SHEET_2026_PREVIEW_CUTOFF_DATE,
    });
    expect(jackWrapped?.nonPausedDays).toBe(328);
    expect(jackWrapped?.workoutPercent).toBe(49);
    expect(jackWrapped?.goalSummary).toBeNull();
  });
});
