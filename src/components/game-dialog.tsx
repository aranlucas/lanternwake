import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";

type GameDialogProps = {
  labelId: string;
  className?: string;
  onDismiss?: () => void;
  children: ReactNode;
};

export function GameDialog({
  labelId,
  className = "game-dialog",
  onDismiss,
  children,
}: GameDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();

    // Close while still mounted so the browser can restore focus to the opener.
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={className}
      aria-labelledby={labelId}
      onKeyDown={(event) => {
        if (event.key !== "Tab") {
          return;
        }

        const buttons = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
        );

        const first = buttons[0];
        const last = buttons.at(-1);

        if (!first || !last) {
          return;
        }

        // Native modality makes the background inert; explicit wrapping also keeps
        // Tab from moving into browser chrome at the end of this small button group.
        if (
          event.shiftKey &&
          (document.activeElement === first || document.activeElement === event.currentTarget)
        ) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss?.();
      }}
      onClose={(event) => {
        // The browser can close the dialog by itself: Chrome skips the cancel event on repeated
        // Escape presses. A dialog without onDismiss has to stay until the player chooses.
        if (!event.currentTarget.isConnected) {
          return;
        }

        if (onDismiss) {
          onDismiss();
        } else {
          event.currentTarget.showModal();
        }
      }}
    >
      {children}
    </dialog>
  );
}
