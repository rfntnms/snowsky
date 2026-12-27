import { useEffect, useId, useRef, type ReactNode } from "react";

interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  confirmDisabled?: boolean;
  busy?: boolean;
  tone?: "primary" | "warning" | "danger";
  onConfirm: () => void;
  onCancel: () => void;
}

export function Modal({
  open,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel = "Cancel",
  confirmDisabled = false,
  busy = false,
  tone = "primary",
  onConfirm,
  onCancel,
}: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>("[data-modal-cancel]")?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div className="modal-head">
        <div>
          <h2 id={titleId}>{title}</h2>
          {description ? (
            <p className="modal-description" id={descriptionId}>
              {description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={onCancel}
          disabled={busy}
          aria-label="Close dialog"
        >
          ×
        </button>
      </div>
      {children ? <div className="modal-body">{children}</div> : null}
      <div className="modal-actions">
        <button
          type="button"
          className="button ghost"
          onClick={onCancel}
          disabled={busy}
          data-modal-cancel
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`button ${tone === "primary" ? "primary" : tone}`}
          onClick={onConfirm}
          disabled={confirmDisabled || busy}
        >
          {busy ? "Working…" : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
