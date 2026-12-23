import { useState } from 'react';
import type { GoalChange, GoalHistoryEntry } from '../data/types';
import { parseDateParts } from '../lib/dates';
import { describeGoalShort } from '../lib/goals';

interface GoalChangesListProps {
  changes: GoalChange[];
  goalHistory?: GoalHistoryEntry[];
}

export function GoalChangesList({ changes, goalHistory = [] }: GoalChangesListProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (changes.length === 0) {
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
          {changes.map((c, index) => (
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
