import { getDismissedHolidayKey, getEarlyHolidayOptInKey } from '../lib/storage';
import {
  getGroupedThemeOptions,
  getHolidayThemeOverride,
  getUpcomingHolidayOffer,
  type ThemeId,
  type ThemeOption,
} from '../lib/themes';
import { CheckIcon } from './Icons';

interface ThemeCardProps {
  theme: ThemeId;
  onSelectTheme: (theme: ThemeId) => void;
  memberName?: string;
  isBirthdayActive?: boolean;
}

interface ThemeOptionButtonProps {
  option: ThemeOption;
  isActive: boolean;
  onSelect: (theme: ThemeId) => void;
}

function ThemeOptionButton({ option, isActive, onSelect }: ThemeOptionButtonProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={isActive}
      className={`theme-option-btn ${isActive ? 'is-active' : ''}`}
      onClick={() => onSelect(option.id)}
    >
      <span className="theme-option-header">
        <span
          className="theme-swatch-card"
          style={{ backgroundColor: option.preview.bg }}
          aria-hidden="true"
        >
          <span
            className="theme-swatch-inner"
            style={{ backgroundColor: option.preview.card }}
          >
            <span className="theme-swatch-top">
              <span
                className="theme-swatch-line"
                style={{ backgroundColor: option.preview.text }}
              />
              <span
                className="theme-swatch-dot"
                style={{ backgroundColor: option.preview.status }}
              />
            </span>
            <span
              className="theme-swatch-bar"
              style={{ backgroundColor: option.preview.accent }}
            />
          </span>
        </span>

        <span className="theme-option-check" aria-hidden="true">
          {isActive && <CheckIcon size={12} />}
        </span>
      </span>

      <span className="theme-option-text">
        <span className="theme-option-name">{option.name}</span>
        <span className="theme-option-desc">{option.description}</span>
      </span>
    </button>
  );
}

export function ThemeCard({
  theme,
  onSelectTheme,
  memberName,
  isBirthdayActive = false,
}: ThemeCardProps) {
  const { primary, seasonal } = getGroupedThemeOptions();
  const holidayOverride = getHolidayThemeOverride();
  const upcomingOffer = getUpcomingHolidayOffer();
  const isHolidayTakeoverActive =
    !isBirthdayActive &&
    holidayOverride !== null &&
    theme === holidayOverride.theme &&
    getDismissedHolidayKey() !== holidayOverride.key;
  const isEarlyOptInActive =
    !isBirthdayActive &&
    !isHolidayTakeoverActive &&
    upcomingOffer !== null &&
    theme === upcomingOffer.theme &&
    getEarlyHolidayOptInKey() === upcomingOffer.key;

  return (
    <section className="settings-card" aria-label="Theme settings">
      <h2 className="settings-card-title">Theme</h2>

      <div className="settings-section-body">
        <p className="settings-subtext">
          Choose how the app looks on this device.
        </p>
        {isBirthdayActive && (
          <p className="settings-subtext">
            Happy Birthday{memberName ? `, ${memberName}` : ''}! Today&apos;s Birthday
            Bash theme is active just on your device. Pick any theme below to switch
            back, or your previous theme will return automatically tomorrow.
          </p>
        )}
        {isHolidayTakeoverActive && (
          <p className="settings-subtext">
            Today&apos;s {holidayOverride.label} theme is active for everyone. Pick any theme to
            switch back, or your previous theme will return automatically afterward.
          </p>
        )}
        {isEarlyOptInActive && (
          <p className="settings-subtext">
            {upcomingOffer.theme === 'lavender'
              ? `${upcomingOffer.label} theme is active through ${upcomingOffer.endLabel}.`
              : `Early ${upcomingOffer.label} theme is active through ${upcomingOffer.endLabel}.`}{' '}
            Pick any theme anytime to switch back.
          </p>
        )}

        <div className="theme-groups" role="radiogroup" aria-label="Color theme">
          <div className="theme-options-list">
            {primary.map((option) => (
              <ThemeOptionButton
                key={option.id}
                option={option}
                isActive={option.id === theme}
                onSelect={onSelectTheme}
              />
            ))}
          </div>

          <div className="theme-section-divider">
            <h3 className="theme-section-subtitle">Seasonal</h3>
            <span className="theme-section-hint">Holidays &amp; winter</span>
          </div>

          <div className="theme-options-list">
            {seasonal.map((option) => (
              <ThemeOptionButton
                key={option.id}
                option={option}
                isActive={option.id === theme}
                onSelect={onSelectTheme}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
