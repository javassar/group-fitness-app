import { useState } from 'react';
import type { GoalChange, GoalHistoryEntry } from '../data/types';
import { parseDateParts } from '../lib/dates';
import { describeGoalShort } from '../lib/goals';
import { collapseGoalHistoryWithin24h } from '../lib/goalStatus';

interface GoalChangesListProps {
  changes: GoalChange[];
  goalHistory?: GoalHistoryEntry[];
  members?: ReadonlyArray<{ memberId: string; name: string }>;
}

export function GoalChangesList({
  changes,
  goalHistory = [],
  members = [],
}: GoalChangesListProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (changes.length === 0 && goalHistory.length === 0) {
    return null;
  }

  const memberNameById = new Map<string, string>();
  for (const m of members) {
    memberNameById.set(m.memberId, m.name);
  }
  for (const c of changes) {
    memberNameById.set(c.memberId, c.memberName);
  }

  const historyByMember = new Map<string, GoalHistoryEntry[]>();
  for (const entry of goalHistory) {
    const list = historyByMember.get(entry.memberId);
    if (list) list.push(entry);
    else historyByMember.set(entry.memberId, [entry]);
  }

  // Collapse rapid 24h goal edits/reverts so the feed matches Wrapped & Leaderboard counts
  const displayedChanges: GoalChange[] = [];
  if (historyByMember.size > 0) {
    for (const [memberId, memberEntries] of historyByMember.entries()) {
      const memberName = memberNameById.get(memberId);
      if (!memberName) continue;
      for (const collapsed of collapseGoalHistoryWithin24h(memberEntries)) {
        if (collapsed.oldGoal !== null) {
          displayedChanges.push({
            memberId,
            memberName,
            oldGoal: collapsed.oldGoal,
            newGoal: collapsed.newGoal,
            changedAt: collapsed.changedAt,
          });
        }
      }
    }
    displayedChanges.sort((a, b) => b.changedAt.localeCompare(a.changedAt));
  } else {
    displayedChanges.push(...changes);
  }

  if (displayedChanges.length === 0) {
    return null;
  }

  const effectiveDateByKey = new Map<string, string>();
  for (const entry of goalHistory) {
    effectiveDateByKey.set(`${entry.memberId}:${entry.changedAt}`, entry.effectiveDate);
  }

  const formatChangeDate = (change: GoalChange) => {
    const effectiveDate = effectiveDateByKey.get(`${change.memberId}:${change.changedAt}`);
    if (effectiveDate) {
      const { year, month, day } = parseDateParts(effectiveDate);
      return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', {
        timeZone: 'UTC',
        month: 'short',
        day: 'numeric',
      });
    }
    const d = new Date(change.changedAt);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <section className="goal-changes-section" aria-label="Goal changes history">
      <div className="goal-changes-header">
        <h2 className="goal-changes-title">Goal changes</h2>
        <button
          type="button"
          className="btn-text-link goal-changes-toggle"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
        >
          {isOpen ? 'Hide' : 'Show'}
        </button>
      </div>

      {isOpen && (
        <ul className="goal-changes-list">
          {displayedChanges.map((c, index) => (
            <li
              key={`${c.memberId}-${c.changedAt}-${index}`}
              className="goal-change-item"
            >
              <span className="goal-change-name">{c.memberName}</span> changed their
              goal from{' '}
              <span className="goal-change-val">{describeGoalShort(c.oldGoal)}</span>{' '}
              to{' '}
              <span className="goal-change-val">{describeGoalShort(c.newGoal)}</span>{' '}
              on {formatChangeDate(c)}.
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
