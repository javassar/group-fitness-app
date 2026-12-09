import { getThemeOption, type HolidayOffer } from '../lib/themes';

interface HolidayOfferModalProps {
  offer: HolidayOffer;
  enabled: boolean;
  onToggle: (nextEnabled: boolean) => void;
  onDismiss: () => void;
}

export function HolidayOfferModal({
  offer,
  enabled,
  onToggle,
  onDismiss,
}: HolidayOfferModalProps) {
  const option = getThemeOption(offer.theme);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="holiday-offer-title"
    >
      <div className="modal-card">
        <h2 id="holiday-offer-title" className="modal-title">
          Time for {offer.label}!
        </h2>

        <p className="modal-message">
          It&apos;s time to turn on the <strong>{option.name}</strong> theme. If
          you enable it now, it will stay on through {offer.endLabel}, then
          automatically return to your previous theme.
        </p>

        <div className="holiday-offer-toggle-row">
          <div className="holiday-offer-preview">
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

            <div className="holiday-offer-meta">
              <span className="holiday-offer-name">{option.name}</span>
              <span className="holiday-offer-desc">{option.description}</span>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label={`Turn on ${option.name} theme`}
            className={`holiday-switch ${enabled ? 'is-on' : ''}`}
            onClick={() => onToggle(!enabled)}
          >
            <span className="holiday-switch-thumb" aria-hidden="true" />
          </button>
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={onDismiss}
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
