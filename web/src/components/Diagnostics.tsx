import { useEffect, useMemo, useRef, useState } from "react";
import type { LogEntry } from "../lib/tinyAController";

interface DiagnosticsProps {
  logs: LogEntry[];
  firmwareLabel: string | null;
  onClear: () => void;
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  const time = date.toLocaleTimeString("en-GB", { hour12: false });
  return `${time}.${String(date.getMilliseconds()).padStart(3, "0")}`;
}

function copyText(logs: LogEntry[], firmwareLabel: string | null): string {
  const header = [
    "Tiny Control diagnostics",
    `firmware: ${firmwareLabel ?? "unknown"}`,
    `captured: ${new Date().toISOString()}`,
    "",
  ];
  const rows = logs.map((entry) => {
    const hex = entry.hex ? `\n    ${entry.hex}` : "";
    return `${formatTime(entry.time)} [${entry.level.toUpperCase()}] ${entry.message}${hex}`;
  });
  return [...header, ...rows].join("\n");
}

export function Diagnostics({ logs, firmwareLabel, onClear }: DiagnosticsProps) {
  const [copied, setCopied] = useState<"idle" | "ok" | "failed">("idle");
  const timerRef = useRef<number | null>(null);
  const newestFirst = useMemo(() => [...logs].reverse(), [logs]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const copy = async () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    try {
      await navigator.clipboard.writeText(copyText(logs, firmwareLabel));
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
    timerRef.current = window.setTimeout(() => setCopied("idle"), 1800);
  };

  return (
    <details className="panel diagnostics">
      <summary>
        <span className="diagnostics-title">
          <span className="summary-mark" aria-hidden="true">
            +
          </span>
          HID log
        </span>
        <span className="summary-meta">
          {logs.length} frame{logs.length === 1 ? "" : "s"}
        </span>
      </summary>
      <div className="diagnostics-body">
        <div className="diagnostics-toolbar">
          <p>
            Every HID frame sent or received in this session, newest first. Copy the
            log when you need to report a problem.
          </p>
          <div className="toolbar-actions">
            <button
              type="button"
              className="button small ghost"
              onClick={copy}
              disabled={logs.length === 0}
            >
              {copied === "ok" ? "Copied" : copied === "failed" ? "Copy failed" : "Copy log"}
            </button>
            <button
              type="button"
              className="button small ghost"
              onClick={onClear}
              disabled={logs.length === 0}
            >
              Clear
            </button>
          </div>
        </div>
        <div className="log-list">
          {newestFirst.length === 0 ? (
            <p className="empty-note">
              No HID frames yet. Connect the TINY A to capture traffic.
            </p>
          ) : (
            newestFirst.map((entry) => (
              <div key={entry.id} className={`log-entry level-${entry.level}`}>
                <div className="log-head">
                  <span className="log-time">{formatTime(entry.time)}</span>
                  <span className="log-level">{entry.level}</span>
                  <span className="log-message">{entry.message}</span>
                </div>
                {entry.hex ? <code className="log-hex">{entry.hex}</code> : null}
              </div>
            ))
          )}
        </div>
      </div>
    </details>
  );
}
