"use client";

import { useEffect, useRef } from "react";

/**
 * Shared accessible modal behavior (WCAG 2.1.2 / 2.4.3):
 * - Closes on Escape unless disabled (e.g. while an async mutation is in flight)
 * - Prevents background document body scrolling while open
 * - Restores keyboard focus to the previously focused trigger element when closed
 */
export function useModalBehavior(
  open: boolean,
  onClose: () => void,
  disabled = false
): void {
  const onCloseRef = useRef(onClose);
  const disabledRef = useRef(disabled);

  useEffect(() => {
    onCloseRef.current = onClose;
    disabledRef.current = disabled;
  }, [onClose, disabled]);

  useEffect(() => {
    if (!open || typeof document === "undefined") return;

    const previousActiveElement =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !disabledRef.current) {
        event.stopPropagation();
        onCloseRef.current();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (
        previousActiveElement &&
        typeof previousActiveElement.focus === "function" &&
        document.contains(previousActiveElement)
      ) {
        previousActiveElement.focus();
      }
    };
  }, [open]);
}
