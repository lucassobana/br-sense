import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Isola o relatório da estrutura da plataforma (sidebar/dark shell) durante a impressão. */
export function PrintPortal({ children }: { children: ReactNode }) {
  const [container] = useState<HTMLElement | null>(() => {
    if (typeof document === "undefined") return null;
    const node = document.createElement("div");
    node.className = "brs-print-only";
    node.dataset.brsPrintPortal = "true";
    return node;
  });

  useEffect(() => {
    if (!container) return;
    document.body.append(container);

    const before = () => document.body.setAttribute("data-brs-printing", "true");
    const after = () => document.body.removeAttribute("data-brs-printing");

    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);

    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
      after();
      container.remove();
    };
  }, [container]);

  return container ? createPortal(children, container) : null;
}
