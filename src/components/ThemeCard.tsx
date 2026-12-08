import { THEME_OPTIONS, type ThemeId } from '../lib/themes';
import { CheckIcon } from './Icons';

interface ThemeCardProps {
  theme: ThemeId;
  onSelectTheme: (theme: ThemeId) => void;
}

export function ThemeCard({ theme, onSelectTheme }: ThemeCardProps) {
  return (
    <section className="settings-card" aria-label="Theme settings">
      <h2 className="settings-card-title">Theme</h2>

      <div className="settings-section-body">
        <p className="settings-subtext">
          Choose how the app looks on this device.
        </p>

        <div className="theme-options-list" role="radiogroup" aria-label="Color theme">
          {THEME_OPTIONS.map((option) => {
            const isActive = option.id === theme;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isActive}
                className={`theme-option-btn ${isActive ? 'is-active' : ''}`}
                onClick={() => onSelectTheme(option.id)}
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
          })}
        </div>
      </div>
    </section>
  );
}
