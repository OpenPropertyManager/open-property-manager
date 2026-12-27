import { useRef } from "react";

type Handlers = { onOpenAutoFocus?: (e: Event) => void; onCloseAutoFocus?: (e: Event) => void };

/**
 * Most windows open from a button that is not a Radix trigger, and Radix then
 * forgets where the keyboard was. This puts it back on that button, so someone
 * who works without a mouse does not have to start at the top of the page again.
 */
export function useReturnFocus({ onOpenAutoFocus, onCloseAutoFocus }: Handlers): Handlers {
  const from = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: (e) => {
      const now = document.activeElement;
      // Something chosen in a menu is gone by the time the window closes; the button of that menu is still there.
      const menu = now?.closest('[role="menu"]')?.getAttribute("aria-labelledby");
      from.current = (menu && document.getElementById(menu)) || (now instanceof HTMLElement && now !== document.body ? now : null);
      onOpenAutoFocus?.(e);
    },
    onCloseAutoFocus: (e) => {
      onCloseAutoFocus?.(e);
      if (e.defaultPrevented || !from.current) return;
      e.preventDefault();
      // The row it was in may have been removed.
      const back = from.current.isConnected ? from.current : document.getElementById("content");
      back?.focus({ preventScroll: true });
    },
  };
}
