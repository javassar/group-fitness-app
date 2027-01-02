import { describe, expect, it } from 'vitest';
import { buildReminderMessage, buildStreakReminderMessage } from './message.js';

describe('buildReminderMessage', () => {
  it('gives the Nobody text when loggedCount is 0 and memberCount is 5', () => {
    expect(buildReminderMessage(0, 5)).toEqual({
      title: 'Group Fitness',
      body: 'Nobody has logged today yet. Log yours.',
    });
  });

  it('gives the 2 of 5 text when loggedCount is 2 and memberCount is 5', () => {
    expect(buildReminderMessage(2, 5)).toEqual({
      title: 'Group Fitness',
      body: '2 of 5 have logged today. Log yours.',
    });
  });

  it('gives the Everyone else text when loggedCount is 4 and memberCount is 5', () => {
    expect(buildReminderMessage(4, 5)).toEqual({
      title: 'Group Fitness',
      body: 'Everyone else has logged today. Log yours.',
    });
  });

  it('gives the Nobody text when loggedCount is 0 and memberCount is 1', () => {
    expect(buildReminderMessage(0, 1)).toEqual({
      title: 'Group Fitness',
      body: 'Nobody has logged today yet. Log yours.',
    });
  });

  it('appends Planned today text when a plan is provided', () => {
    expect(buildReminderMessage(2, 5, '  run+lift  ')).toEqual({
      title: 'Group Fitness',
      body: '2 of 5 have logged today. Log yours. Planned today: run+lift',
    });
    expect(buildReminderMessage(0, 5, '   ')).toEqual({
      title: 'Group Fitness',
      body: 'Nobody has logged today yet. Log yours.',
    });
  });
});

describe('buildStreakReminderMessage', () => {
  it('shows streak length when >= 3 days and omits it for 1-2 day streaks', () => {
    expect(buildStreakReminderMessage(14)).toEqual({
      title: 'Group Fitness',
      body: "Don't break your 14-day streak — resting today puts you behind pace.",
    });
    expect(buildStreakReminderMessage(3)).toEqual({
      title: 'Group Fitness',
      body: "Don't break your 3-day streak — resting today puts you behind pace.",
    });
    expect(buildStreakReminderMessage(2)).toEqual({
      title: 'Group Fitness',
      body: 'Keep your streak alive — resting today puts you behind pace.',
    });
    expect(buildStreakReminderMessage(1, '  upper body  ')).toEqual({
      title: 'Group Fitness',
      body: 'Keep your streak alive — resting today puts you behind pace. Planned today: upper body',
    });
    expect(buildStreakReminderMessage(7, '  5k run  ')).toEqual({
      title: 'Group Fitness',
      body: "Don't break your 7-day streak — resting today puts you behind pace. Planned today: 5k run",
    });
  });
});
