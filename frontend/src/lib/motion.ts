import { useLayoutEffect, useRef } from "react";

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Rows slide to their new place when the list gains or loses one. */
export function useRowMotion() {
  const list = useRef<HTMLUListElement>(null);
  const places = useRef(new Map<Element, { x: number; y: number }>());

  useLayoutEffect(() => {
    const before = places.current;
    places.current = new Map();
    for (const row of list.current?.children ?? []) {
      const { offsetLeft: x, offsetTop: y } = row as HTMLElement;
      places.current.set(row, { x, y });
      const old = before.get(row);
      if (!old || (old.x === x && old.y === y) || reducedMotion()) continue;
      row.animate([{ transform: `translate(${old.x - x}px, ${old.y - y}px)` }, { transform: "none" }], {
        duration: 220,
        easing: "ease-out",
      });
    }
  });

  return list;
}
