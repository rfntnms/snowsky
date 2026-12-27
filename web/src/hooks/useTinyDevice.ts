import { useCallback, useEffect, useRef, useState } from "react";
import { TinyAController, type LogEntry } from "../lib/tinyAController";
import {
  bandsEquivalent,
  formatGain,
  isUserPresetId,
  parsePresetFile,
  parseSquiglinkText,
  presetLabel,
  presetKind,
  sanitizePresetNameInput,
  type EqBand,
  type EqDraft,
  type TinyADeviceInfo,
  type TinyASnapshot,
} from "../lib/tinyA";

export type ConnectionState =
  | "unsupported"
  | "idle"
  | "connecting"
  | "connected"
  | "disconnected";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function cloneDraft(snapshot: TinyASnapshot): EqDraft {
  return {
    bands: snapshot.bands.map((band) => ({ ...band })),
    globalGain: snapshot.globalGain,
  };
}

export function useTinyDevice() {
  const controllerRef = useRef<TinyAController | null>(null);
  const [connection, setConnection] = useState<ConnectionState>(() =>
    typeof navigator !== "undefined" && "hid" in navigator ? "idle" : "unsupported",
  );
  const [deviceInfo, setDeviceInfo] = useState<TinyADeviceInfo | null>(null);
  const [snapshot, setSnapshot] = useState<TinyASnapshot | null>(null);
  const [draft, setDraft] = useState<EqDraft | null>(null);
  const [editTargetId, setEditTargetId] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const handleUnexpectedDisconnect = useCallback(() => {
    setConnection("disconnected");
    setSnapshot(null);
    setDraft(null);
    setEditTargetId(null);
    setDirty(false);
    setBusy(null);
    setError("The TINY A disconnected. Reconnect to continue.");
  }, []);

  const loadSnapshot = useCallback(async (): Promise<TinyASnapshot> => {
    const controller = controllerRef.current;
    if (!controller) throw new Error("WebHID controller is unavailable.");
    const next = await controller.readSnapshot();
    setSnapshot(next);
    setDraft(cloneDraft(next));
    setEditTargetId((current) => {
      if (isUserPresetId(next.activePreset)) return next.activePreset;
      if (presetKind(next.activePreset) !== "unknown") return null;
      // Preset 10 is the device's working-copy context after a band write.
      // Keep the user preset that the working copy came from.
      return current;
    });
    setDirty(false);
    return next;
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("hid" in navigator)) {
      setConnection("unsupported");
      return undefined;
    }

    let disposed = false;
    const controller = new TinyAController({
      onLog: (entry) => {
        if (disposed) return;
        setLogs((previous) => [...previous.slice(-299), entry]);
      },
      onDisconnect: () => {
        if (!disposed) handleUnexpectedDisconnect();
      },
    });
    controllerRef.current = controller;

    (async () => {
      setConnection("connecting");
      setBusy("Looking for a previously granted Tiny A…");
      try {
        const info = await controller.connectPreviouslyGranted();
        if (disposed) return;
        if (!info) {
          setConnection("idle");
          return;
        }
        setDeviceInfo(info);
        setConnection("connected");
        setEditTargetId(null);
        setBusy("Reading device state…");
        try {
          await loadSnapshot();
        } catch (readError) {
          if (!disposed) {
            setError(
              `Connected, but could not read the device state: ${errorMessage(readError)}`,
            );
          }
        }
      } catch (connectError) {
        if (disposed) return;
        setConnection("idle");
        setError(errorMessage(connectError));
      } finally {
        if (!disposed) setBusy(null);
      }
    })();

    return () => {
      disposed = true;
      void controller.disconnect();
      controllerRef.current = null;
    };
  }, [handleUnexpectedDisconnect, loadSnapshot]);

  const connect = useCallback(async () => {
    const controller = controllerRef.current;
    if (!controller) return;
    setBusy("Opening the browser device chooser…");
    setError(null);
    setNotice(null);
    try {
      const info = await controller.connectNew();
      setDeviceInfo(info);
      setConnection("connected");
      setEditTargetId(null);
      setBusy("Reading device state…");
      try {
        await loadSnapshot();
      } catch (readError) {
        setError(`Connected, but could not read the device state: ${errorMessage(readError)}`);
      }
    } catch (connectError) {
      if (connectError instanceof DOMException && connectError.name === "NotFoundError") {
        setNotice("No device was selected.");
      } else {
        setError(errorMessage(connectError));
      }
      setConnection(controller.isConnected ? "connected" : "idle");
    } finally {
      setBusy(null);
    }
  }, [loadSnapshot]);

  const disconnect = useCallback(async () => {
    const controller = controllerRef.current;
    if (!controller) return;
    setBusy("Disconnecting…");
    try {
      await controller.disconnect();
    } catch (disconnectError) {
      setError(errorMessage(disconnectError));
    } finally {
      setDeviceInfo(null);
      setSnapshot(null);
      setDraft(null);
      setEditTargetId(null);
      setDirty(false);
      setError(null);
      setNotice(null);
      setConnection("idle");
      setBusy(null);
    }
  }, []);

  const refresh = useCallback(async () => {
    const controller = controllerRef.current;
    if (!controller || !controller.isConnected) return;
    setBusy("Reading device state…");
    setError(null);
    setNotice(null);
    try {
      await loadSnapshot();
      setNotice("Device state reloaded.");
    } catch (readError) {
      if (controller.isConnected) setError(errorMessage(readError));
    } finally {
      setBusy(null);
    }
  }, [loadSnapshot]);

  const updateBand = useCallback((index: number, patch: Partial<EqBand>) => {
    setDraft((previous) => {
      if (!previous) return previous;
      const bands = previous.bands.map((band, bandIndex) =>
        bandIndex === index ? { ...band, ...patch, position: band.position } : band,
      );
      return { ...previous, bands };
    });
    setDirty(true);
    setNotice(null);
    setError(null);
  }, []);

  const updateGlobalGain = useCallback((globalGain: number) => {
    setDraft((previous) => (previous ? { ...previous, globalGain } : previous));
    setDirty(true);
    setNotice(null);
    setError(null);
  }, []);

  const applyPeq = useCallback(async () => {
    const controller = controllerRef.current;
    if (!controller || !controller.isConnected || !snapshot || !draft) return;
    if (editTargetId === null) {
      setError(
        "Editing is locked for this preset. Select User 1, User 2, or User 3 before applying PEQ changes.",
      );
      return;
    }
    setBusy("Applying PEQ changes…");
    setError(null);
    setNotice(null);
    try {
      const changedBands = draft.bands.filter((band, index) => {
        const original = snapshot.bands[index];
        return !original || !bandsEquivalent(band, original);
      });
      const gainChanged = Math.abs(draft.globalGain - snapshot.globalGain) > 0.001;
      if (changedBands.length === 0 && !gainChanged) {
        setNotice("There are no unsaved changes to apply.");
        return;
      }
      if (changedBands.length > 0) {
        const bandResult = await controller.writeBands(changedBands);
        if (bandResult.mismatches.length > 0) {
          throw new Error(
            `Readback mismatch on ${bandResult.mismatches.length} band(s). The device did not accept every value; press Reload to see its current state.`,
          );
        }
      }
      if (gainChanged) {
        const gainResult = await controller.writeGlobalGain(draft.globalGain);
        if (!gainResult.matches) {
          throw new Error(
            `Global gain readback was ${formatGain(gainResult.readBack)}, expected ${formatGain(draft.globalGain)}.`,
          );
        }
      }
      await loadSnapshot();
      setNotice("PEQ changes applied to the current user preset in RAM. Use Save to persist them.");
    } catch (applyError) {
      if (controller.isConnected) setError(errorMessage(applyError));
    } finally {
      setBusy(null);
    }
  }, [draft, editTargetId, loadSnapshot, snapshot]);

  const switchPreset = useCallback(
    async (presetId: number) => {
      const controller = controllerRef.current;
      if (!controller || !controller.isConnected) return;
      setBusy(`Switching to ${presetLabel(presetId, snapshot?.presetNames ?? {})}…`);
      setError(null);
      setNotice(null);
      try {
        const result = await controller.setPreset(presetId);
        if (!controller.isConnected) return;
        await loadSnapshot();
        setDirty(false);
        if (result.confirmed) {
          setNotice(`Switched to ${presetLabel(presetId, snapshot?.presetNames ?? {})}.`);
        } else if (result.acknowledged) {
          setNotice(
            "The preset change was acknowledged, but the device has not reported the new preset yet. Press Reload to check again.",
          );
        } else {
          setNotice("The preset change was sent without an acknowledgement. Press Reload to check the device state.");
        }
      } catch (switchError) {
        if (controller.isConnected) setError(errorMessage(switchError));
      } finally {
        setBusy(null);
      }
    },
    [loadSnapshot, snapshot?.presetNames],
  );

  const setVolume = useCallback(async (value: number) => {
    const controller = controllerRef.current;
    if (!controller || !controller.isConnected) return;
    setBusy(`Setting volume to ${value}…`);
    setError(null);
    setNotice(null);
    try {
      const result = await controller.setVolume(value);
      setSnapshot((previous) =>
        previous ? { ...previous, volume: result.readBack ?? previous.volume } : previous,
      );
      if (result.confirmed) {
        setNotice(`Volume set to ${value} / 60.`);
      } else {
        setError(
          result.readBack === null
            ? "Volume was sent, but the device did not return a readable value."
            : `Volume readback was ${result.readBack}, expected ${value}.`,
        );
      }
    } catch (volumeError) {
      if (controller.isConnected) setError(errorMessage(volumeError));
    } finally {
      setBusy(null);
    }
  }, []);

  const setUac = useCallback(async (value: 0 | 1) => {
    const controller = controllerRef.current;
    if (!controller || !controller.isConnected) return;
    setBusy(`Requesting ${value === 0 ? "UAC 1.0" : "UAC 2.0"}…`);
    setError(null);
    setNotice(null);
    try {
      const result = await controller.setUacVersion(value);
      setSnapshot((previous) =>
        previous ? { ...previous, uacVersion: result.readBack ?? previous.uacVersion } : previous,
      );
      if (result.confirmed) {
        setNotice(`Device reports ${value === 0 ? "UAC 1.0" : "UAC 2.0"} now.`);
      } else {
        setNotice(
          "The UAC switch was sent. If the dongle re-enumerated, reconnect to the new USB PID (UAC 1.0: 0x0146, UAC 2.0: 0x0147).",
        );
      }
    } catch (uacError) {
      setError(errorMessage(uacError));
    } finally {
      setBusy(null);
    }
  }, []);

  const savePreset = useCallback(async () => {
    const controller = controllerRef.current;
    if (!controller || !controller.isConnected || !snapshot) return;
    if (editTargetId === null) {
      setError("Saving is only allowed in a recognized user preset.");
      return;
    }
    if (dirty) {
      setError("Apply the pending PEQ changes to the dongle before saving.");
      return;
    }
    setBusy("Saving user preset to flash…");
    setError(null);
    setNotice(null);
    try {
      const result = await controller.savePreset(editTargetId);
      const label = presetLabel(editTargetId, snapshot.presetNames);
      setNotice(
        result.acknowledged
          ? `Save acknowledged for ${label}. Wait a few seconds, then replug the dongle to confirm persistence.`
          : `Save was sent for ${label} without an acknowledgement. Wait a few seconds, then replug and check the preset.`,
      );
    } catch (saveError) {
      if (controller.isConnected) setError(errorMessage(saveError));
    } finally {
      setBusy(null);
    }
  }, [dirty, editTargetId, snapshot]);

  const renamePreset = useCallback(async (presetId: number, rawName: string) => {
    const controller = controllerRef.current;
    if (!controller || !controller.isConnected) return;
    if (!isUserPresetId(presetId)) {
      setError("Only User 1, User 2, and User 3 can be renamed.");
      return;
    }
    const name = sanitizePresetNameInput(rawName);
    if (!name) {
      setError("Preset name needs at least one letter, digit, or underscore.");
      return;
    }
    setBusy("Renaming preset…");
    setError(null);
    setNotice(null);
    try {
      await controller.setPresetName(presetId, name);
      const readBack = await controller.getPresetName(presetId);
      if (readBack !== name) {
        setError(`Name readback was "${readBack}". The device did not store ${name}.`);
        return;
      }
      setSnapshot((previous) =>
        previous
          ? {
              ...previous,
              presetNames: { ...previous.presetNames, [presetId]: readBack },
            }
          : previous,
      );
      setNotice(`Preset name set to ${readBack}.`);
    } catch (renameError) {
      if (controller.isConnected) setError(errorMessage(renameError));
    } finally {
      setBusy(null);
    }
  }, []);

  const importPresetFile = useCallback(
    async (file: File, format: "json" | "squiglink") => {
      if (!snapshot) return;
      if (editTargetId === null) {
        setError("Select User 1, User 2, or User 3 before importing a preset.");
        return;
      }
      let text: string;
      try {
        text = await file.text();
      } catch {
        setError("The selected file could not be read.");
        return;
      }
      if (!controllerRef.current?.isConnected) return;
      try {
        const imported =
          format === "json"
            ? parsePresetFile(text, snapshot.eqCount)
            : parseSquiglinkText(text, snapshot.eqCount);
        setDraft(imported);
        setDirty(true);
        setError(null);
        setNotice(
          `Imported ${imported.bands.length} bands into the draft. Review the values, then Apply changes.`,
        );
      } catch (importError) {
        setError(errorMessage(importError));
      }
    },
    [editTargetId, snapshot],
  );

  const clearLogs = useCallback(() => setLogs([]), []);
  const clearMessages = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);

  const canEdit = snapshot !== null && editTargetId !== null;

  return {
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
    setVolume,
    setUac,
    savePreset,
    renamePreset,
    importPresetFile,
    clearLogs,
    clearMessages,
  };
}
