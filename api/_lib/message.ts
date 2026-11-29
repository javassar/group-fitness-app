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
