export interface ReminderMessage {
  title: string;
  body: string;
}

export function buildReminderMessage(
  loggedCount: number,
  memberCount: number,
  plannedText?: string | null
): ReminderMessage {
  const title = 'Group Fitness';

  let baseBody: string;
  if (loggedCount === 0) {
    baseBody = 'Nobody has logged today yet. Log yours.';
  } else if (loggedCount >= memberCount - 1) {
    baseBody = 'Everyone else has logged today. Log yours.';
  } else {
    baseBody = `${loggedCount} of ${memberCount} have logged today. Log yours.`;
  }

  const trimmedPlan = plannedText ? plannedText.trim() : '';
  const body = trimmedPlan.length > 0 ? `${baseBody} Planned today: ${trimmedPlan}` : baseBody;

  return { title, body };
}

export function buildStreakReminderMessage(
  streakDays: number,
  plannedText?: string | null
): ReminderMessage {
  const safeDays = Math.max(1, Math.floor(streakDays));
  const lead =
    safeDays >= 3
      ? `Don't break your ${safeDays}-day streak`
      : 'Keep your streak alive';
  const baseBody = `${lead} — resting today puts you behind pace.`;
  const trimmedPlan = plannedText ? plannedText.trim() : '';
  const body = trimmedPlan.length > 0 ? `${baseBody} Planned today: ${trimmedPlan}` : baseBody;

  return {
    title: 'Group Fitness',
    body,
  };
}
