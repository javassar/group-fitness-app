import { useState, type KeyboardEvent } from 'react';
import { formatDateShort } from '../lib/dates';
import {
  computePlanSaveAction,
  formatRoutineSourceCaption,
  type ResolvedDatePlan,
} from '../lib/plans';

interface PlanDayEditorProps {
  date: string;
  resolved: ResolvedDatePlan;
  draft?: string;
  onDraftChange?: (value: string) => void;
  onClearDraft?: () => void;
  onSavePlan: (date: string, text: string, isSkip?: boolean) => Promise<void>;
  onResetDay: (date: string) => Promise<void>;
  onSaveStatusChange?: (status: string | null) => void;
}

/**
 * Inline drawer editor for a single editable day inside the rolling planner ledger.
 */
export function PlanDayEditor({
  date,
  resolved,
  draft: draftProp,
  onDraftChange,
  onClearDraft,
  onSavePlan,
  onResetDay,
  onSaveStatusChange,
}: PlanDayEditorProps) {
  const propText = resolved.text ?? '';
  const [localDraft, setLocalDraft] = useState(propText);
  const [prevPropText, setPrevPropText] = useState(propText);
  const [isSaving, setIsSaving] = useState(false);

  if (propText !== prevPropText) {
    setPrevPropText(propText);
    setLocalDraft(propText);
  }

  const draft = draftProp !== undefined ? draftProp : localDraft;
  const updateDraft = (next: string) => {
    setLocalDraft(next);
    onDraftChange?.(next);
  };

  const saveAction = computePlanSaveAction(draft, resolved);
  const canSave = !isSaving && saveAction.kind === 'save';

  const handleSave = async () => {
    if (isSaving || saveAction.kind !== 'save') return;
    setIsSaving(true);
    onSaveStatusChange?.('Saving...');
    try {
      await onSavePlan(date, saveAction.text, saveAction.isSkip);
      setLocalDraft(saveAction.text);
      onClearDraft?.();
      onSaveStatusChange?.('Saved');
    } catch {
      onSaveStatusChange?.('Save failed');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSkipToday = async () => {
    if (isSaving) return;
    setIsSaving(true);
    onSaveStatusChange?.('Saving...');
    try {
      await onSavePlan(date, '', true);
      setLocalDraft('');
      onClearDraft?.();
      onSaveStatusChange?.('Saved');
    } catch {
      onSaveStatusChange?.('Save failed');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await onResetDay(date);
      onClearDraft?.();
    } finally {
      setIsSaving(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void handleSave();
    }
  };

  let saveButtonLabel = 'Save';
  let isSavedState = false;
  if (isSaving) {
    saveButtonLabel = 'Saving';
  } else if (saveAction.kind === 'noop' && propText.length > 0) {
    saveButtonLabel = 'Saved';
    isSavedState = true;
  }

  const hasRoutines = resolved.matchingRoutines.length > 0;
  const routineCaption =
    resolved.source === 'routine'
      ? formatRoutineSourceCaption(resolved.matchingRoutines)
      : resolved.source === 'override'
        ? 'This day only'
        : resolved.source === 'skip'
          ? 'Skipped'
          : null;

  return (
    <div className="day-editor" onClick={(e) => e.stopPropagation()}>
      <div className="note-input-container">
        <label htmlFor={`rolling-plan-input-${date}`} className="sr-only">
          Plan for {formatDateShort(date)}
        </label>
        <input
          id={`rolling-plan-input-${date}`}
          type="text"
          className="note-input inline-note-input"
          placeholder={
            resolved.source === 'skip' ? 'Skipped today' : "What's the plan?"
          }
          maxLength={200}
          value={draft}
          onChange={(e) => {
            updateDraft(e.target.value);
            onSaveStatusChange?.(null);
          }}
          onKeyDown={handleKeyDown}
          disabled={isSaving}
        />
        <button
          type="button"
          className={`btn-note-save ${isSavedState ? 'is-saved' : ''}`}
          onClick={() => {
            void handleSave();
          }}
          disabled={!canSave}
          aria-label={saveButtonLabel}
        >
          {saveButtonLabel}
        </button>
      </div>

      {(hasRoutines || propText.length > 0) && (
        <div className="day-editor-actions planner-rolling-editor-actions">
          {hasRoutines ? (
            <>
              {routineCaption && (
                <span className="planner-source-note">{routineCaption}</span>
              )}
              {resolved.source === 'routine' && (
                <button
                  type="button"
                  className="planner-reset-btn"
                  onClick={() => {
                    void handleSkipToday();
                  }}
                  disabled={isSaving}
                >
                  Skip today
                </button>
              )}
              {resolved.source === 'override' && (
                <button
                  type="button"
                  className="planner-reset-btn"
                  onClick={() => {
                    void handleReset();
                  }}
                  disabled={isSaving}
                >
                  Reset to routine
                </button>
              )}
              {resolved.source === 'skip' && (
                <button
                  type="button"
                  className="planner-reset-btn"
                  onClick={() => {
                    void handleReset();
                  }}
                  disabled={isSaving}
                >
                  Restore routine
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              className="btn-editor-action btn-editor-clear"
              onClick={() => {
                void handleReset();
              }}
              disabled={isSaving}
            >
              Clear plan
            </button>
          )}
        </div>
      )}
    </div>
  );
}
