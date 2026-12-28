import { useLayoutEffect, useRef } from "react";

/** Mantenha a leitura no início do resultado ao mudar a orientação. */
export function usePreviewFocus(value: object) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = ref.current;
    const dialog = panel?.closest("dialog");
    if (!panel || !dialog) return;
    function reveal() {
      if (!panel || !dialog || document.activeElement !== panel) return;
      const top = dialog.querySelector(".modal-heading")?.getBoundingClientRect().bottom;
      const limit = dialog.querySelector(".modal-actions")?.getBoundingClientRect().top;
      if (top === undefined || limit === undefined) return;
      const box = panel.getBoundingClientRect();
      if (box.top < top + 8 || box.bottom > limit - 8) {
        dialog.scrollTop += box.top - (top + 16);
      }
    }
    panel.focus({ preventScroll: true });
    reveal();
    window.addEventListener("resize", reveal);
    return () => window.removeEventListener("resize", reveal);
  }, [value]);
  return ref;
}
