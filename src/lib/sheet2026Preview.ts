import sheet2026CsvRaw from '../../2026_Fit_Tracker_Dec26.csv?raw';
import type {
  GoalHistoryEntry,
  GroupYearLogEntry,
  Member,
  MemberGoal,
  MemberPause,
} from '../data/types';

export const SHEET_2026_PREVIEW_CUTOFF_DATE = '2026-12-26';
export const SHEET_2026_PAUSE_START = '2026-01-01';
export const SHEET_2026_PAUSE_END = '2026-02-01';

const SHEET_2026_IMPORT_NAMES = new Set(['jack', 'audrey', 'jan', 'gray']);
const APP_2026_LIVE_NAMES = new Set(['jackie', 'jeannie']);

const SHEET_2026_GOALS_BY_NAME: Readonly<Record<string, number | null>> = {
  audrey: 40,
  gray: 75,
  jan: 70,
  jack: null,
};

const MONTHS_BY_ABBR: Readonly<Record<string, number>> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (raw[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function parseSheet2026DateLabel(label: string): string | null {
  const match = label
    .trim()
    .match(/^[A-Za-z]+,\s*([A-Za-z]{3})\s+(\d{1,2})$/);
  if (!match) return null;

  const month = MONTHS_BY_ABBR[match[1].toLowerCase()];
  const day = Number.parseInt(match[2], 10);
  if (!month || !Number.isFinite(day) || day < 1 || day > 31) {
    return null;
  }

  return `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Parses the Dec 26, 2026 Google Sheet CSV into 2026 Wrapped logs for
 * Jack, Audrey, Jan, and Gray through `maxDate` (ignoring pre-filled Dec 27-31 rows
 * and excluding Joie's Nov 18+ rows).
 */
export function parseSheet2026CsvLogs(
  csvText: string,
  members: ReadonlyArray<Pick<Member, 'id' | 'name'>>,
  maxDate: string = SHEET_2026_PREVIEW_CUTOFF_DATE
): GroupYearLogEntry[] {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) return [];

  const header = rows[0];
  const memberByLowerName = new Map<string, string>();
  for (const m of members) {
    memberByLowerName.set(m.name.trim().toLowerCase(), m.id);
  }

  const colTargets: Array<{ colIndex: number; memberId: string }> = [];
  for (let col = 1; col < header.length; col += 1) {
    const lowerName = header[col].trim().toLowerCase();
    if (!SHEET_2026_IMPORT_NAMES.has(lowerName)) continue;
    const memberId = memberByLowerName.get(lowerName);
    if (memberId) {
      colTargets.push({ colIndex: col, memberId });
    }
  }

  if (colTargets.length === 0) return [];

  const entries: GroupYearLogEntry[] = [];
  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    if (!row || row.length === 0) continue;
    const dateStr = parseSheet2026DateLabel(row[0] ?? '');
    if (!dateStr || dateStr > maxDate) continue;

    for (const target of colTargets) {
      const cell = (row[target.colIndex] ?? '').trim().toUpperCase();
      if (cell === 'TRUE') {
        entries.push({
          memberId: target.memberId,
          logDate: dateStr,
          status: 'worked_out',
          loggedSameDay: false,
        });
      } else if (cell === 'FALSE') {
        entries.push({
          memberId: target.memberId,
          logDate: dateStr,
          status: 'no_workout',
          loggedSameDay: false,
        });
      }
    }
  }

  return entries;
}

/**
 * Isolated read-only overlay for testing 2026 Wrapped (`?wrappedPreview=1&sheetDec26=1`):
 * preserves live app logs for Jackie & Jeannie, applies the Dec 26 Google Sheet CSV
 * for Jack/Audrey/Jan/Gray, and excludes Joie from 2026 Wrapped.
 * Strictly a no-op for any year other than 2026.
 */
export function applySheet2026PreviewLogs({
  year,
  members,
  liveLogs,
  csvText = sheet2026CsvRaw,
  maxDate = SHEET_2026_PREVIEW_CUTOFF_DATE,
}: {
  year: number;
  members: ReadonlyArray<Pick<Member, 'id' | 'name'>>;
  liveLogs: ReadonlyArray<GroupYearLogEntry>;
  csvText?: string;
  maxDate?: string;
}): GroupYearLogEntry[] {
  if (year !== 2026) {
    return [...liveLogs];
  }

  const liveKeepIds = new Set<string>();
  for (const m of members) {
    if (APP_2026_LIVE_NAMES.has(m.name.trim().toLowerCase())) {
      liveKeepIds.add(m.id);
    }
  }

  const keptLiveLogs = liveLogs.filter(
    (entry) => liveKeepIds.has(entry.memberId) && entry.logDate <= maxDate
  );
  const sheetLogs = parseSheet2026CsvLogs(csvText, members, maxDate);
  return [...keptLiveLogs, ...sheetLogs];
}

/**
 * Adds a 2026-01-01 .. 2026-02-01 pause for Google Sheet members (Jan, Gray, Audrey, Jack)
 * so the empty pre-Feb-2 calendar days do not depress percentages or on-track streaks.
 * Leaves Jackie and Jeannie untouched and no-ops for any year !== 2026.
 */
export function applySheet2026PreviewPauses({
  year,
  members,
  livePauses,
}: {
  year: number;
  members: ReadonlyArray<Pick<Member, 'id' | 'name'>>;
  livePauses: ReadonlyArray<MemberPause>;
}): MemberPause[] {
  if (year !== 2026) {
    return [...livePauses];
  }

  const sheetIds = new Set<string>();
  for (const m of members) {
    if (SHEET_2026_IMPORT_NAMES.has(m.name.trim().toLowerCase())) {
      sheetIds.add(m.id);
    }
  }

  const result = [...livePauses];
  for (const memberId of sheetIds) {
    const alreadyCovered = result.some(
      (p) =>
        p.memberId === memberId &&
        p.year === 2026 &&
        p.startDate <= SHEET_2026_PAUSE_START &&
        (p.endDate === null || p.endDate >= SHEET_2026_PAUSE_END)
    );
    if (!alreadyCovered) {
      result.push({
        memberId,
        year: 2026,
        startDate: SHEET_2026_PAUSE_START,
        endDate: SHEET_2026_PAUSE_END,
      });
    }
  }

  return result;
}

/**
 * Applies the 2026 sheet group's goals in preview mode (Audrey 40%, Gray 75%, Jan 70%,
 * Jack none) anchored to 2026-01-01 while preserving live goals/history for Jackie & Jeannie.
 * Strictly a no-op for any year !== 2026.
 */
export function applySheet2026PreviewGoals({
  year,
  members,
  liveGoals,
  liveGoalHistory,
}: {
  year: number;
  members: ReadonlyArray<Pick<Member, 'id' | 'name'>>;
  liveGoals: ReadonlyArray<MemberGoal>;
  liveGoalHistory: ReadonlyArray<GoalHistoryEntry>;
}): { goals: MemberGoal[]; goalHistory: GoalHistoryEntry[] } {
  if (year !== 2026) {
    return {
      goals: [...liveGoals],
      goalHistory: [...liveGoalHistory],
    };
  }

  const sheetGoalIds = new Set<string>();
  const goalsToAdd: MemberGoal[] = [];
  const historyToAdd: GoalHistoryEntry[] = [];

  for (const m of members) {
    const lower = m.name.trim().toLowerCase();
    if (!(lower in SHEET_2026_GOALS_BY_NAME)) continue;
    sheetGoalIds.add(m.id);
    const pct = SHEET_2026_GOALS_BY_NAME[lower];
    if (pct !== null) {
      const goal = { type: 'percent' as const, value: pct };
      goalsToAdd.push({
        memberId: m.id,
        goal,
        changeCount: 0,
      });
      historyToAdd.push({
        memberId: m.id,
        oldGoal: null,
        newGoal: goal,
        changedAt: '2026-01-01T12:00:00.000Z',
        effectiveDate: '2026-01-01',
      });
    }
  }

  return {
    goals: [...liveGoals.filter((g) => !sheetGoalIds.has(g.memberId)), ...goalsToAdd],
    goalHistory: [
      ...liveGoalHistory.filter((h) => !sheetGoalIds.has(h.memberId)),
      ...historyToAdd,
    ],
  };
}
