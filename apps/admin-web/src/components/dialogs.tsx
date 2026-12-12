import { useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError } from "../api/client";
import { Button, ErrorBanner } from "./ui";

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Something went wrong. Please try again.";
}

/**
 * A modal dialog built on the native <dialog> element, which traps focus and
 * restores it on close. Mount it only while open.
 */
export function Modal({
  title,
  description,
  onClose,
  dismissible = true,
  wide = false,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  /** False for dialogs that must be completed (Esc and backdrop do nothing). */
  dismissible?: boolean;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-title"
      className={`m-auto w-[calc(100vw-2rem)] rounded-2xl bg-white p-0 shadow-xl ring-1 ring-slate-200 ${
        wide ? "max-w-2xl" : "max-w-lg"
      }`}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose();
      }}
    >
      <div className="max-h-[85vh] overflow-y-auto p-6">
        <h2 id="modal-title" className="text-lg font-semibold text-slate-900">
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-sm text-slate-600">{description}</p>
        )}
        <div className="mt-5">{children}</div>
      </div>
    </dialog>
  );
}

/** Confirmation for destructive actions; shows the server's error if it fails. */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal title={title} onClose={busy ? () => {} : onClose}>
      <div className="space-y-4">
        <div className="text-sm text-slate-600">{message}</div>
        {error && <ErrorBanner message={error} />}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="danger" onClick={confirm} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
