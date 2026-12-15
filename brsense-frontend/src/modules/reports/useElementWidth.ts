import { useEffect, useRef, useState } from "react";

export function useElementWidth(fixedWidth?: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fixedWidth ?? 720);

  useEffect(() => {
    if (fixedWidth !== undefined) return;
    const element = ref.current;
    if (!element) return;

    const update = (next?: number) => {
      const measured = next ?? element.clientWidth;
      if (measured && measured > 0) setWidth(Math.round(measured));
    };

    update();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver((entries) => {
        update(entries[0]?.contentRect.width);
      });
      observer.observe(element);
      return () => observer.disconnect();
    }

    const onResize = () => update();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [fixedWidth]);

  return { ref, width: fixedWidth ?? width };
}
