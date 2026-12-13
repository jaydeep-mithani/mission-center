import { useEffect, useRef, type ReactNode } from "react";

/**
 * A modal sheet on the native <dialog>, which brings focus trapping, Escape to close and the
 * backdrop for free. Mount it to open it; unmount it to close it.
 */
export function Sheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label={label}
      className="sheet"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // A click on the dialog itself, rather than its contents, is a click on the backdrop.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92dvh] overflow-y-auto">{children}</div>
    </dialog>
  );
}
