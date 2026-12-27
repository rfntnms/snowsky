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
        <span className="output-state">Write verified</span>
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
        <strong>Switching is verified on firmware 1.3.0.</strong> UAC 1.0
        re-enumerates the dongle as USB PID <code>0x0146</code>; UAC 2.0 returns
        it to <code>0x0147</code>. Audio pauses and the app disconnects during the
        switch. Reconnect after the new mode appears. If the dongle does not come
        back, replug it; if it still fails, restore UAC 2.0 from the FiiO Android
        app.
      </div>
    </section>
  );
}
