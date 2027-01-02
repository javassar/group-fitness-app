import { useCallback, useEffect, useState } from 'react';
import type { DataClient, Goal, MemberPause, MemberPauseInput } from '../data/types';
import { isMockMode } from '../data';
import { describeGoal, GOALS_START_YEAR } from '../lib/goals';
import { computeMemberPauseSummary } from '../lib/pauses';
import { isIOS, isPushSupported, isStandalone } from '../lib/platform';
import {
  extractSubscriptionKeys,
  getExistingSubscription,
  sendTestNotification,
  subscribeToPush,
  syncPushSubscriptionForMember,
} from '../lib/push';
import { getReminderUiState, type ReminderUiState } from '../lib/reminderState';
import { RemindersCard } from '../components/RemindersCard';
import { PauseCard } from '../components/PauseCard';
import { SmallWinsCard } from '../components/SmallWinsCard';
import { ThemeCard } from '../components/ThemeCard';
import { VacationPauseCard } from '../components/VacationPauseCard';
import type { SmallWinsMode } from '../lib/storage';
import type { ThemeId } from '../lib/themes';

interface SettingsScreenProps {
  client: DataClient;
  signedInMemberId: string;
  signedInMemberName?: string;
  isBirthdayThemeActive?: boolean;
  passcode: string;
  todayDate: string;
  theme: ThemeId;
  onSelectTheme: (theme: ThemeId) => void;
  smallWinsMode?: SmallWinsMode;
  onSelectSmallWinsMode?: (mode: SmallWinsMode) => void;
  isDemo?: boolean;
  currentGoal?: Goal | null;
  currentYear?: number;
  nextYearGoal?: Goal | null;
  showNextYearGoalPrompt?: boolean;
  memberPauses?: MemberPause[];
  onToggleMemberPause?: () => Promise<void>;
  onSaveMemberPause?: (input: MemberPauseInput) => Promise<void>;
  onDeleteMemberPause?: (pauseId: number) => Promise<void>;
  onChangeGoal?: () => void;
  onSetCurrentGoal?: () => void;
  onConfigureNextYearGoal?: () => void;
  wrappedEntry?: {
    year: number;
    isPreview: boolean;
  } | null;
  onOpenWrapped?: () => void;
  quarterEntry?: {
    label: 'Q1' | 'Q2' | 'Q3';
    rangeLabel: string;
    year: number;
    isPreview: boolean;
  } | null;
  onOpenQuarterCheckIn?: () => void;
}

export function SettingsScreen({
  client,
  signedInMemberId,
  signedInMemberName,
  isBirthdayThemeActive = false,
  passcode,
  todayDate,
  theme,
  onSelectTheme,
  smallWinsMode = 'off',
  onSelectSmallWinsMode,
  isDemo: isDemoProp,
  currentGoal,
  currentYear,
  nextYearGoal = null,
  showNextYearGoalPrompt = false,
  memberPauses,
  onToggleMemberPause,
  onSaveMemberPause,
  onDeleteMemberPause,
  onChangeGoal,
  onSetCurrentGoal,
  onConfigureNextYearGoal,
  wrappedEntry = null,
  onOpenWrapped,
  quarterEntry = null,
  onOpenQuarterCheckIn,
}: SettingsScreenProps) {
  const isDemo = isDemoProp ?? isMockMode();
  const [reminderState, setReminderState] = useState<ReminderUiState>('off');
  const [pausedUntil, setPausedUntil] = useState<string | null>(null);
  const [streakReminderEnabled, setStreakReminderEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isTogglingStreakReminder, setIsTogglingStreakReminder] = useState(false);
  const [isTogglingPause, setIsTogglingPause] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testMessage, setTestMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

  // Resolve current permission and subscription state
  const refreshState = useCallback(async () => {
    const supported = isPushSupported();
    const ios = isIOS();
    const standalone = isStandalone();
    const permission = typeof Notification !== 'undefined' ? Notification.permission : null;

    let sub: PushSubscription | null = null;
    if (supported) {
      sub = await getExistingSubscription();
    }

    const state = getReminderUiState({
      supported,
      isIOS: ios,
      isStandalone: standalone,
      permission,
      hasSubscription: sub !== null,
    });
    setReminderState(state);

    // Silent upsert if permission granted and subscription exists
    if (!isDemo) {
      await syncPushSubscriptionForMember(client, signedInMemberId, {
        isSupported: () => supported,
        getPermission: () => permission,
        existingSub: sub,
      });
    }

    // Load pause & opt-in streak reminder settings
    if (!isDemo) {
      try {
        const settings = await client.getReminderSettings(signedInMemberId);
        setPausedUntil(settings.pausedUntil);
        setStreakReminderEnabled(settings.streakReminderEnabled);
      } catch {
        // Silently ignore
      }
    }
  }, [client, signedInMemberId, isDemo]);

  useEffect(() => {
    refreshState();
  }, [refreshState]);

  const handleTurnOn = async () => {
    if (!vapidPublicKey) {
      setErrorMessage('Missing public VAPID key in environment variables.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const sub = await subscribeToPush(vapidPublicKey);
      const keys = extractSubscriptionKeys(sub);
      await client.savePushSubscription(signedInMemberId, keys);
      await refreshState();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
      await refreshState();
    } finally {
      setIsLoading(false);
    }
  };

  const handleTurnOff = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    setTestMessage(null);
    try {
      const sub = await getExistingSubscription();
      if (sub) {
        await client.removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      await refreshState();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
      await refreshState();
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendTest = async () => {
    setIsSendingTest(true);
    setTestMessage(null);
    try {
      await sendTestNotification(passcode, signedInMemberId);
      setTestMessage({
        type: 'success',
        text: 'Sent. It should arrive in a few seconds.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setTestMessage({
        type: 'error',
        text: msg,
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleSetPausedUntil = async (date: string | null) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      await client.setRemindersPausedUntil(signedInMemberId, date);
      setPausedUntil(date);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleStreakReminder = async (enabled: boolean) => {
    setIsTogglingStreakReminder(true);
    setErrorMessage(null);
    setStreakReminderEnabled(enabled);
    try {
      await client.setStreakReminderEnabled(signedInMemberId, enabled);
    } catch (err) {
      setStreakReminderEnabled(!enabled);
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
    } finally {
      setIsTogglingStreakReminder(false);
    }
  };

  const effectiveYear = currentYear ?? parseInt(todayDate.slice(0, 4), 10);
  const pauseSummary = computeMemberPauseSummary(
    signedInMemberId,
    memberPauses ?? [],
    effectiveYear,
    todayDate
  );

  const handleTogglePause = async () => {
    if (!onToggleMemberPause) return;
    setIsTogglingPause(true);
    setErrorMessage(null);
    try {
      await onToggleMemberPause();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
    } finally {
      setIsTogglingPause(false);
    }
  };

  return (
    <div className="screen-content">
      <div className="settings-header">
        <h1 className="settings-title">Settings</h1>
      </div>

      {errorMessage && (
        <div className="toast-error" role="alert">
          <span>{errorMessage}</span>
          <button
            type="button"
            className="btn-text-link"
            onClick={() => setErrorMessage(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      <ThemeCard
        theme={theme}
        onSelectTheme={onSelectTheme}
        memberName={signedInMemberName}
        isBirthdayActive={isBirthdayThemeActive}
      />

      {currentYear !== undefined && currentYear >= GOALS_START_YEAR && (
        <section className="settings-card" aria-label="Yearly goal settings">
          <h2 className="settings-card-title">{currentYear} Goal</h2>
          <div className="settings-section-body">
            {currentGoal ? (
              <>
                <p className="settings-explanation">
                  Your goal is currently set to{' '}
                  <strong>{describeGoal(currentGoal, currentYear)}</strong>.
                </p>
                <div className="settings-btn-row">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={onChangeGoal}
                  >
                    Change Goal
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="settings-explanation">
                  No {currentYear} goal is set. You can track workouts without one or
                  set a goal anytime.
                </p>
                {onSetCurrentGoal && (
                  <div className="settings-btn-row">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={onSetCurrentGoal}
                    >
                      Set {currentYear} Goal
                    </button>
                  </div>
                )}
              </>
            )}
            {showNextYearGoalPrompt && onConfigureNextYearGoal && (
              <div className="settings-next-year-goal">
                <h3 className="settings-subsection-title">{currentYear + 1} Goal</h3>
                <p className="settings-explanation">
                  {nextYearGoal ? (
                    <>
                      Your {currentYear + 1} goal is set to{' '}
                      <strong>{describeGoal(nextYearGoal, currentYear + 1)}</strong>. Edits
                      before January 1 don&apos;t count as a goal change.
                    </>
                  ) : (
                    <>
                      Plan ahead for {currentYear + 1}. You can change it freely before
                      January 1 without penalty.
                    </>
                  )}
                </p>
                <div className="settings-btn-row">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={onConfigureNextYearGoal}
                  >
                    {nextYearGoal
                      ? `Edit ${currentYear + 1} Goal`
                      : `Set ${currentYear + 1} Goal`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {wrappedEntry && onOpenWrapped && (
        <section className="settings-card" aria-label="Year Wrapped">
          <h2 className="settings-card-title">
            {wrappedEntry.year} Wrapped{wrappedEntry.isPreview ? ' (Preview)' : ''}
          </h2>
          <div className="settings-section-body">
            <p className="settings-explanation">
              {wrappedEntry.isPreview
                ? `Test your ${wrappedEntry.year} Wrapped experience and inspect the full personality & award breakdown.`
                : `Revisit your ${wrappedEntry.year} stats, group awards, and year in dots anytime.`}
            </p>
            <div className="settings-btn-row">
              <button
                type="button"
                className="btn-secondary"
                onClick={onOpenWrapped}
              >
                {wrappedEntry.isPreview
                  ? `Preview ${wrappedEntry.year} Wrapped`
                  : `Open ${wrappedEntry.year} Wrapped`}
              </button>
            </div>
          </div>
        </section>
      )}

      {quarterEntry && onOpenQuarterCheckIn && (
        <section className="settings-card" aria-label={`${quarterEntry.label} Check-In`}>
          <h2 className="settings-card-title">
            {quarterEntry.label} Check-In{quarterEntry.isPreview ? ' (Preview)' : ''}
          </h2>
          <div className="settings-section-body">
            <p className="settings-explanation">
              {quarterEntry.isPreview
                ? `Preview your ${quarterEntry.label} (${quarterEntry.rangeLabel} ${quarterEntry.year}) snapshot, weekly pace graph, and habit insights.`
                : `Revisit your ${quarterEntry.label} (${quarterEntry.rangeLabel}) snapshot, goal pace, and exercise rhythm anytime.`}
            </p>
            <div className="settings-btn-row">
              <button
                type="button"
                className="btn-secondary"
                onClick={onOpenQuarterCheckIn}
              >
                {quarterEntry.isPreview
                  ? `Preview ${quarterEntry.label} Check-In`
                  : `Open ${quarterEntry.label} Check-In`}
              </button>
            </div>
          </div>
        </section>
      )}

      <VacationPauseCard
        year={effectiveYear}
        todayDate={todayDate}
        isPaused={pauseSummary.isPaused}
        pausedAt={pauseSummary.pausedAt}
        pausedDaysCount={pauseSummary.pausedDaysCount}
        pauses={(memberPauses ?? []).filter((p) => p.memberId === signedInMemberId)}
        isLoading={isTogglingPause}
        onTogglePause={handleTogglePause}
        onSavePause={onSaveMemberPause}
        onDeletePause={onDeleteMemberPause}
      />

      <RemindersCard
        state={reminderState}
        isDemo={isDemo}
        isLoading={isLoading}
        isSendingTest={isSendingTest}
        testMessage={testMessage}
        streakReminderEnabled={streakReminderEnabled}
        isTogglingStreakReminder={isTogglingStreakReminder}
        onToggleStreakReminder={handleToggleStreakReminder}
        onTurnOn={handleTurnOn}
        onTurnOff={handleTurnOff}
        onSendTest={handleSendTest}
      />

      <PauseCard
        pausedUntil={pausedUntil}
        todayDate={todayDate}
        isDemo={isDemo}
        isLoading={isLoading}
        onSetPausedUntil={handleSetPausedUntil}
      />

      {onSelectSmallWinsMode && (
        <SmallWinsCard mode={smallWinsMode} onSelectMode={onSelectSmallWinsMode} />
      )}
    </div>
  );
}
