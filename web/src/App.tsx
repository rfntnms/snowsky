import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { BandTable } from "./components/BandTable";
import { Diagnostics } from "./components/Diagnostics";
import { EqChart } from "./components/EqChart";
import { Modal } from "./components/Modal";
import { UacControl } from "./components/UacControl";
import { VolumeControl } from "./components/VolumeControl";
import { useTinyDevice } from "./hooks/useTinyDevice";
import {
  EXPECTED_FIRMWARE,
  GAIN_MAX,
  GAIN_MIN,
  PRESET_FILE_VERSION,
  PRESET_NAME_MAX_LENGTH,
  buildPresetOptions,
  formatGain,
  presetLabel,
  sanitizePresetNameInput,
} from "./lib/tinyA";

type ModalState =
  | { kind: "switch-preset"; targetId: number }
  | { kind: "refresh" }
  | { kind: "disconnect" }
  | { kind: "save"; targetId: number }
  | { kind: "rename"; targetId: number; name: string }
  | { kind: "uac"; target: 0 | 1 }
  | null;

interface ActionModalCopy {
  title: string;
  description?: string;
  confirmLabel: string;
  tone: "primary" | "warning" | "danger";
  confirmDisabled: boolean;
  children?: ReactNode;
}

function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function App() {
  const {
    connection,
    deviceInfo,
    snapshot,
    draft,
    editTargetId,
    dirty,
    busy,
    error,
    notice,
    logs,
    canEdit,
    connect,
    disconnect,
    refresh,
    updateBand,
    updateGlobalGain,
    applyPeq,
    switchPreset,
    savePreset,
    renamePreset,
    importPresetFile,
    setVolume,
    setUac,
    clearLogs,
    clearMessages,
  } = useTinyDevice();

  const [modal, setModal] = useState<ModalState>(null);
  const [uacAcknowledged, setUacAcknowledged] = useState(false);
  const [activeBand, setActiveBand] = useState(0);
  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const squiglinkFileInputRef = useRef<HTMLInputElement>(null);
  const presetNameInputId = useId();
  const presetNameHintId = useId();

  useEffect(() => {
    if (connection !== "connected") setModal(null);
  }, [connection]);

  const presetOptions = useMemo(
    () => buildPresetOptions(snapshot?.presetNames ?? {}),
    [snapshot?.presetNames],
  );
  const effectivePresetId = editTargetId ?? snapshot?.activePreset ?? null;
  const unknownPreset =
    snapshot &&
    editTargetId === null &&
    !presetOptions.some((option) => option.id === snapshot.activePreset)
      ? {
          id: snapshot.activePreset,
          label: presetLabel(snapshot.activePreset, snapshot.presetNames),
        }
      : null;
  const factoryOptions = presetOptions.filter((option) => option.kind === "factory");
  const userOptions = presetOptions.filter((option) => option.kind === "user");
  const closeOptions = presetOptions.filter((option) => option.kind === "close");
  const currentPresetLabel =
    snapshot && effectivePresetId !== null
      ? presetLabel(effectivePresetId, snapshot.presetNames)
      : "Not available";
  const workingCopy =
    snapshot !== null && editTargetId !== null && snapshot.activePreset !== editTargetId;
  const activeIndex = draft ? Math.min(activeBand, Math.max(0, draft.bands.length - 1)) : 0;
  const editingDisabled = !canEdit || busy !== null;
  const globalGainFill = draft
    ? ((draft.globalGain - GAIN_MIN) / (GAIN_MAX - GAIN_MIN)) * 100
    : 50;
  const isConnected = connection === "connected";
  const connected = isConnected && snapshot !== null && draft !== null;
  const statusText =
    connection === "unsupported"
      ? "WebHID unavailable"
      : connection === "connected"
        ? "Connected"
        : connection === "connecting"
          ? "Connecting"
          : connection === "disconnected"
            ? "Disconnected"
            : "Not connected";

  const exportState = () => {
    if (!snapshot) return;
    downloadJson(`tiny-a-preset-${effectivePresetId ?? snapshot.activePreset}.json`, {
      app: "Tiny Control",
      schemaVersion: PRESET_FILE_VERSION,
      exportedAt: new Date().toISOString(),
      device: {
        name: deviceInfo?.productName ?? "SNOWSKY TINY A",
        vendorId: deviceInfo?.vendorId ?? 0x2972,
        productId: deviceInfo?.productId ?? 0x0147,
      },
      firmware: snapshot.firmwareLabel,
      activePreset: snapshot.activePreset,
      deviceActivePreset: snapshot.activePreset,
      editTargetId,
      activePresetLabel: currentPresetLabel,
      globalGain: snapshot.globalGain,
      bands: snapshot.bands,
      volume: snapshot.volume,
      uacVersion: snapshot.uacVersion,
      presetNames: snapshot.presetNames,
    });
  };

  const requestRefresh = () => {
    if (dirty) setModal({ kind: "refresh" });
    else void refresh();
  };

  const requestDisconnect = () => {
    if (dirty) setModal({ kind: "disconnect" });
    else void disconnect();
  };

  const requestPreset = (presetId: number) => {
    if (!snapshot || presetId === effectivePresetId) return;
    if (dirty) setModal({ kind: "switch-preset", targetId: presetId });
    else void switchPreset(presetId);
  };

  const requestUac = (target: 0 | 1) => {
    setUacAcknowledged(false);
    setModal({ kind: "uac", target });
  };

  const requestSave = () => {
    if (!snapshot || editTargetId === null) return;
    setModal({ kind: "save", targetId: editTargetId });
  };

  const requestRename = () => {
    if (!snapshot || editTargetId === null) return;
    setModal({
      kind: "rename",
      targetId: editTargetId,
      name: snapshot.presetNames[editTargetId] ?? "",
    });
  };

  const modalCopy: ActionModalCopy | null = (() => {
    if (!modal) return null;
    if (modal.kind === "switch-preset") {
      const targetLabel = presetLabel(modal.targetId, snapshot?.presetNames ?? {});
      return {
        title: `Switch to ${targetLabel}?`,
        description:
          "Switching presets reloads the stored preset from the dongle and will discard your unsaved PEQ edits.",
        confirmLabel: "Discard edits and switch",
        tone: "warning",
        confirmDisabled: false,
      };
    }
    if (modal.kind === "refresh") {
      return {
        title: "Reload from the device?",
        description:
          "Your unsaved PEQ edits will be discarded. The current preset and global gain will be read again.",
        confirmLabel: "Discard edits and reload",
        tone: "warning",
        confirmDisabled: false,
      };
    }
    if (modal.kind === "disconnect") {
      return {
        title: "Disconnect TINY A?",
        description: "Your unsaved PEQ edits will be lost. You can reconnect at any time.",
        confirmLabel: "Discard edits and disconnect",
        tone: "danger",
        confirmDisabled: false,
      };
    }
    if (modal.kind === "save") {
      const targetLabel = presetLabel(modal.targetId, snapshot?.presetNames ?? {});
      return {
        title: `Save ${targetLabel} to flash?`,
        description:
          "This writes the current applied RAM state to the selected user preset. Other presets are not touched. Wait a few seconds after saving, then replug the dongle to confirm persistence.",
        confirmLabel: "Save to flash",
        tone: "warning",
        confirmDisabled: false,
      };
    }
    if (modal.kind === "rename") {
      const targetLabel = presetLabel(modal.targetId, snapshot?.presetNames ?? {});
      const currentName = snapshot?.presetNames[modal.targetId] ?? "";
      const nextName = sanitizePresetNameInput(modal.name);
      return {
        title: `Rename ${targetLabel}?`,
        description:
          "The new name is written directly to the dongle. It does not change the EQ.",
        confirmLabel: "Rename preset",
        tone: "primary",
        confirmDisabled:
          nextName.length === 0 ||
          nextName === sanitizePresetNameInput(currentName),
        children: (
          <div className="field-group">
            <label htmlFor={presetNameInputId}>Preset name</label>
            <input
              id={presetNameInputId}
              data-modal-autofocus
              className="text-input"
              value={modal.name}
              maxLength={PRESET_NAME_MAX_LENGTH}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={presetNameHintId}
              onChange={(event) =>
                setModal({
                  kind: "rename",
                  targetId: modal.targetId,
                  name: event.target.value,
                })
              }
            />
            <p className="field-hint" id={presetNameHintId}>
              Letters, digits, and underscores. Up to 8 characters.
            </p>
          </div>
        ),
      };
    }
    const targetLabel = modal.target === 0 ? "UAC 1.0" : "UAC 2.0";
    return {
      title: `Switch to ${targetLabel}?`,
      description:
        "Switching re-enumerates the dongle. UAC 1.0 appears as USB PID 0x0146 and UAC 2.0 returns to 0x0147. Audio pauses and the app disconnects during the switch.",
      confirmLabel: `Switch to ${targetLabel}`,
      tone: "warning",
      confirmDisabled: !uacAcknowledged,
      children: (
        <>
          <div className="warning-box">
            <strong>Verified on firmware 1.3.0.</strong> The HID control channel
            stays available in both modes. Reconnect after the new PID appears. If
            the dongle does not come back, replug it; if it still fails, restore
            UAC 2.0 from the FiiO Android app.
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={uacAcknowledged}
              onChange={(event) => setUacAcknowledged(event.target.checked)}
            />
            <span>
              I understand that switching UAC re-enumerates the dongle, interrupts
              audio, and requires reconnecting.
            </span>
          </label>
        </>
      ),
    };
  })();

  const confirmModal = () => {
    if (!modal) return;
    if (modal.kind === "switch-preset") {
      const targetId = modal.targetId;
      setModal(null);
      void switchPreset(targetId);
      return;
    }
    if (modal.kind === "refresh") {
      setModal(null);
      void refresh();
      return;
    }
    if (modal.kind === "disconnect") {
      setModal(null);
      void disconnect();
      return;
    }
    if (modal.kind === "save") {
      setModal(null);
      void savePreset();
      return;
    }
    if (modal.kind === "rename") {
      const { targetId, name } = modal;
      setModal(null);
      void renamePreset(targetId, name);
      return;
    }
    if (!uacAcknowledged) return;
    const target = modal.target;
    setModal(null);
    setUacAcknowledged(false);
    void setUac(target);
  };

  const cancelModal = () => {
    setModal(null);
    setUacAcknowledged(false);
  };

  const vendorId = (deviceInfo?.vendorId ?? 0x2972).toString(16).padStart(4, "0");
  const productId = (deviceInfo?.productId ?? 0x0147).toString(16).padStart(4, "0");

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <header className="topbar">
        <div className="brand">
          <span className="brand-name">Tiny Control</span>
          <span className="version">v0.1</span>
        </div>
        <div className="topbar-right">
          <span className={`connection-state connection-${connection}`}>
            <span className="state-dot" aria-hidden="true" />
            {statusText}
          </span>
          {isConnected ? (
            <button
              type="button"
              className="button ghost"
              onClick={requestDisconnect}
              disabled={busy !== null}
            >
              Disconnect
            </button>
          ) : null}
        </div>
      </header>

      {busy ? (
        <div className="busy-strip" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <span>{busy}</span>
        </div>
      ) : null}

      {error ? (
        <div className="banner banner-error" role="alert">
          <p>
            <strong>Error.</strong> {error}
          </p>
          <button
            type="button"
            className="banner-dismiss"
            onClick={clearMessages}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      ) : null}
      {notice ? (
        <div className="banner banner-notice" role="status">
          <p>
            <strong>Device note.</strong> {notice}
          </p>
          <button
            type="button"
            className="banner-dismiss"
            onClick={clearMessages}
            aria-label="Dismiss note"
          >
            ×
          </button>
        </div>
      ) : null}

      <main className="main" id="main">
        {connection === "unsupported" ? (
          <section className="cover cover-plain" aria-labelledby="unsupported-title">
            <div className="cover-copy">
              <h1 id="unsupported-title">Tiny Control needs WebHID.</h1>
              <p className="cover-lead">
                This browser does not expose WebHID. Open this page in desktop Chrome
                or Edge over HTTPS or localhost, with the TINY A connected over USB-C.
              </p>
              <ol className="steps">
                <li>Open this page in desktop Chrome 89 or newer, or desktop Edge.</li>
                <li>Connect the TINY A with USB-C.</li>
                <li>Return here and choose Connect TINY A.</li>
              </ol>
            </div>
          </section>
        ) : !isConnected ? (
          <section className="cover" aria-labelledby="welcome-title">
            <div className="cover-copy">
              <h1 id="welcome-title">
                Tune the <em>TINY A</em> from this browser.
              </h1>
              <p className="cover-lead">
                Tiny Control reads and edits the dongle over USB HID. Shape its
                10-band PEQ, set hardware volume, and save changes to a user preset.
                No account or FiiO backend is involved.
              </p>
              <div className="cover-actions">
                <button
                  type="button"
                  className="button primary large"
                  onClick={() => void connect()}
                  disabled={busy !== null || connection === "connecting"}
                >
                  {connection === "connecting" ? "Looking for TINY A…" : "Connect TINY A"}
                </button>
              </div>
              <p className="cover-note">
                Desktop Chrome or Edge. Close FiiO Control and any other tab using the
                dongle first.
              </p>
              {connection === "disconnected" ? (
                <p className="cover-warning">
                  The dongle disconnected. Reconnect when it is ready.
                </p>
              ) : null}
              <dl className="spec-list">
                <div>
                  <dt>Equalizer</dt>
                  <dd>10 PEQ bands, 7 filter types</dd>
                </div>
                <div>
                  <dt>Output</dt>
                  <dd>Hardware volume 0 to 60</dd>
                </div>
                <div>
                  <dt>Connection</dt>
                  <dd>USB HID, Report ID 7</dd>
                </div>
              </dl>
            </div>
            <figure className="device-plate">
              <img
                src="/tiny-a.png"
                alt="SNOWSKY TINY A USB DAC and headphone amplifier"
                width={222}
                height={151}
                fetchPriority="high"
              />
              <figcaption>
                <strong>SNOWSKY TINY A</strong>
                <span>USB-C DAC and headphone amplifier</span>
              </figcaption>
            </figure>
          </section>
        ) : !connected ? (
          <section className="state-panel" aria-labelledby="unread-title">
            <h1 id="unread-title">Device connected, state unavailable.</h1>
            <p>
              Tiny Control could not finish reading the EQ and output state. Close
              FiiO Control or another HID tab, then read the state again.
            </p>
            <button
              type="button"
              className="button primary"
              onClick={requestRefresh}
              disabled={busy !== null}
            >
              Read state again
            </button>
          </section>
        ) : (
          <>
            <section className="device-head" aria-labelledby="device-title">
              <h1 id="device-title">{deviceInfo?.productName ?? "SNOWSKY TINY A"}</h1>
              <p className="device-meta">
                USB {vendorId}:{productId} · HID Report 7 · Firmware{" "}
                {snapshot.firmwareLabel}{" "}
                {snapshot.firmwareLabel === EXPECTED_FIRMWARE
                  ? "(tested baseline)"
                  : `(built for ${EXPECTED_FIRMWARE})`}
              </p>
            </section>

            <div className="workspace">
              <section className="panel peq-panel" aria-labelledby="peq-title">
                <div className="panel-head">
                  <div className="panel-intro">
                    <h2 id="peq-title">Parametric EQ</h2>
                    <p className={`edit-state ${canEdit ? "is-editing" : "is-locked"}`}>
                      {canEdit ? (
                        <>
                          <strong>Editing {currentPresetLabel}.</strong> Changes go to
                          RAM first. Run Apply changes, then Save to flash. Applied
                          changes survive preset switches. Replug to discard them or
                          confirm they were saved.
                          {workingCopy
                            ? ` The dongle reports preset ${snapshot.activePreset} as its working context.`
                            : ""}
                        </>
                      ) : (
                        <>
                          <strong>Read-only preset.</strong> Editing is available only
                          for User 1, User 2, and User 3. Choose a user preset to unlock
                          the bands.
                        </>
                      )}
                    </p>
                  </div>
                  <div className="preset-picker">
                    <label htmlFor="preset-select">Preset</label>
                    <select
                      id="preset-select"
                      className="select"
                      value={effectivePresetId ?? snapshot.activePreset}
                      disabled={busy !== null}
                      onChange={(event) => requestPreset(Number(event.target.value))}
                    >
                      {unknownPreset ? (
                        <option value={unknownPreset.id}>{unknownPreset.label}</option>
                      ) : null}
                      <optgroup label="Factory presets">
                        {factoryOptions.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.label}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="User presets">
                        {userOptions.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.label}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Bypass">
                        {closeOptions.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.label}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                </div>

                <EqChart
                  bands={draft.bands}
                  globalGain={draft.globalGain}
                  activeBand={activeIndex}
                />

                <div className="peq-action-bar">
                  <div className="global-gain">
                    <div className="gain-heading">
                      <label htmlFor="global-gain">Global gain</label>
                      <output className="value-readout" htmlFor="global-gain">
                        {formatGain(draft.globalGain)}
                      </output>
                    </div>
                    <div className="gain-slider-row">
                      <span className="range-end">−12</span>
                      <input
                        id="global-gain"
                        className="range"
                        type="range"
                        min={GAIN_MIN}
                        max={GAIN_MAX}
                        step={0.1}
                        value={draft.globalGain}
                        style={{ "--gain-pct": `${globalGainFill}%` } as CSSProperties}
                        disabled={editingDisabled}
                        onChange={(event) =>
                          updateGlobalGain(Number(event.target.value))
                        }
                      />
                      <span className="range-end">+12</span>
                    </div>
                  </div>
                  <div className="peq-buttons">
                    <span className={`sync-state ${dirty ? "is-dirty" : ""}`}>
                      {dirty
                        ? "Unsaved changes. Apply before saving."
                        : "In sync with the dongle."}
                    </span>
                    <button
                      type="button"
                      className="button small ghost"
                      onClick={requestRename}
                      disabled={!canEdit || busy !== null}
                      title="Rename the selected user preset."
                    >
                      Rename preset
                    </button>
                    <button
                      type="button"
                      className="button small ghost"
                      onClick={() => jsonFileInputRef.current?.click()}
                      disabled={!canEdit || dirty || busy !== null}
                      title={
                        dirty
                          ? "Apply or discard your current edits before importing."
                          : "Load a Tiny Control JSON export into the draft."
                      }
                    >
                      Import JSON
                    </button>
                    <button
                      type="button"
                      className="button small ghost"
                      onClick={() => squiglinkFileInputRef.current?.click()}
                      disabled={!canEdit || dirty || busy !== null}
                      title={
                        dirty
                          ? "Apply or discard your current edits before importing."
                          : "Load a SquigLink parametric filter text file into the draft."
                      }
                    >
                      Import SquigLink
                    </button>
                    <button
                      type="button"
                      className="button small ghost"
                      onClick={exportState}
                    >
                      Export JSON
                    </button>
                    <button
                      type="button"
                      className="button small ghost"
                      onClick={requestRefresh}
                      disabled={busy !== null}
                    >
                      Reload
                    </button>
                    <button
                      type="button"
                      className={`button small ${dirty ? "primary" : "ghost"}`}
                      onClick={() => void applyPeq()}
                      disabled={!canEdit || !dirty || busy !== null}
                    >
                      Apply changes
                    </button>
                    <button
                      type="button"
                      className={`button small ${
                        canEdit && !dirty ? "primary" : "ghost"
                      }`}
                      onClick={requestSave}
                      disabled={!canEdit || dirty || busy !== null}
                      title={
                        dirty
                          ? "Apply changes to the dongle before saving to flash."
                          : "Save the applied state to the selected user preset."
                      }
                    >
                      Save to flash
                    </button>
                  </div>
                </div>
                <input
                  ref={jsonFileInputRef}
                  type="file"
                  accept="application/json,.json"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void importPresetFile(file, "json");
                  }}
                />
                <input
                  ref={squiglinkFileInputRef}
                  type="file"
                  accept="text/plain,.txt"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void importPresetFile(file, "squiglink");
                  }}
                />

                <BandTable
                  bands={draft.bands}
                  activeBand={activeIndex}
                  disabled={editingDisabled}
                  onSelectBand={setActiveBand}
                  onBandChange={updateBand}
                />
              </section>

              <aside className="side-panel panel" aria-label="Output settings">
                <VolumeControl
                  value={snapshot.volume}
                  busy={busy !== null}
                  onApply={(value) => void setVolume(value)}
                />
                <UacControl
                  value={snapshot.uacVersion}
                  busy={busy !== null}
                  onRequestSwitch={requestUac}
                />
              </aside>
            </div>

            <Diagnostics
              logs={logs}
              firmwareLabel={snapshot.firmwareLabel}
              onClear={clearLogs}
            />
          </>
        )}
      </main>

      <footer className="footer">
        <span>Tiny Control v0.1</span>
        <span>Built for SNOWSKY TINY A firmware {EXPECTED_FIRMWARE}</span>
      </footer>

      <Modal
        open={modal !== null}
        title={modalCopy?.title ?? ""}
        description={modalCopy?.description}
        confirmLabel={modalCopy?.confirmLabel ?? "Confirm"}
        confirmDisabled={modalCopy?.confirmDisabled ?? false}
        busy={busy !== null}
        tone={modalCopy?.tone ?? "primary"}
        onConfirm={confirmModal}
        onCancel={cancelModal}
      >
        {modalCopy?.children}
      </Modal>
    </div>
  );
}
