interface UacControlProps {
  value: number | null;
  busy: boolean;
  onRequestSwitch: (value: 0 | 1) => void;
}

export function UacControl({ value, busy, onRequestSwitch }: UacControlProps) {
  return (
    <section className="output-block" aria-labelledby="uac-title">
      <div className="output-heading">
        <h2 className="output-title" id="uac-title">
          UAC mode
        </h2>
        <span className="output-state">Write unverified</span>
      </div>
      <p className="output-copy">
        UAC 2.0 is the normal desktop mode. UAC 1.0 is for consoles and older hosts.
      </p>
      <div className="segmented" role="group" aria-labelledby="uac-title">
        <button
          type="button"
          className={`segment ${value === 0 ? "is-current" : ""}`}
          aria-pressed={value === 0}
          disabled={busy || value === 0}
          onClick={() => onRequestSwitch(0)}
        >
          <span className="segment-label">UAC 1.0</span>
          <span className="segment-note">
            {value === 0 ? "Current mode" : "Console compatibility"}
          </span>
        </button>
        <button
          type="button"
          className={`segment ${value === 1 ? "is-current" : ""}`}
          aria-pressed={value === 1}
          disabled={busy || value === 1}
          onClick={() => onRequestSwitch(1)}
        >
          <span className="segment-label">UAC 2.0</span>
          <span className="segment-note">
            {value === 1 ? "Current mode" : "Standard desktop mode"}
          </span>
        </button>
      </div>
      {value === null ? (
        <p className="inline-warning">The UAC status query did not return a value.</p>
      ) : null}
      <div className="warning-box">
        <strong>Read verified, write unverified.</strong> Switching sends command{" "}
        <code>0x20</code>, which the official web client uses for other FiiO models.
        On firmware 1.3.0 it may re-enumerate the dongle and remove the HID control
        channel. Keep the cable handy: if the device disappears, replug it and
        reconnect; if HID stays unavailable, use the FiiO Android app to restore
        UAC 2.0.
      </div>
    </section>
  );
}
